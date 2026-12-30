/**
 * Banco de mentira que responde como a API do Supabase (PostgREST), só o
 * bastante para os testes: GET e HEAD em /rest/v1/<tabela>, com contagem
 * exata ou estimada, e as respostas de erro que o escritório trata.
 *
 * Ele anota todo pedido recebido. Os testes usam isso para provar que o
 * escritório só lê, e o que exatamente ele pede.
 */
import { createServer, type Server } from "node:http";

export interface TabelaFalsa {
  /** Quantidade real de linhas. */
  linhas: number;
  /** Colunas de data e o valor mais recente de cada uma (null = coluna vazia). */
  datas?: Record<string, string | null>;
  /** O que o banco devolve como estimativa. Se faltar, usa `linhas`. */
  estimativa?: number;
  /** Atraso da resposta, em milissegundos, para pedidos sem contagem (leitura lenta de data). */
  atrasoDataMs?: number;
  /** Atraso de qualquer resposta desta tabela. */
  atrasoMs?: number;
  /** Força uma resposta de erro com este status. */
  erroStatus?: number;
  /** Linhas completas, para leituras que pedem mais de uma coluna. Aceitam filtros e ordem como a API. */
  registros?: Record<string, unknown>[];
  /** Aceita inserir, alterar e apagar em `registros` (só as tabelas do escritório). */
  gravavel?: boolean;
}

export interface PedidoRegistrado {
  metodo: string;
  tabela: string;
  consulta: Record<string, string>;
  prefer: string | null;
  apikey: string | null;
  authorization: string | null;
  corpo: unknown;
}

export interface BancoFalso {
  buscar: typeof fetch;
  pedidos: PedidoRegistrado[];
  tabelas: Record<string, TabelaFalsa>;
  /** Pedidos que não são GET nem HEAD. */
  escritas(): PedidoRegistrado[];
  /** Sobe o banco falso numa porta local e devolve o endereço. */
  servir(porta?: number): Promise<{ url: string; fechar: () => Promise<void> }>;
}

function json(status: number, corpo: unknown, cabecalhos: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", ...cabecalhos } });
}

const dormir = (ms: number) => new Promise<void>((pronto) => setTimeout(pronto, ms));

const PARAMETROS = new Set(["select", "order", "limit", "offset", "on_conflict"]);

/** Confere uma linha contra os filtros da consulta (eq, neq, is, gt, gte, lt, lte, ilike), como a API faz. */
function passa(linha: Record<string, unknown>, consulta: Record<string, string>): boolean {
  for (const [coluna, expressao] of Object.entries(consulta)) {
    if (PARAMETROS.has(coluna)) continue;
    const ponto = expressao.indexOf(".");
    const op = expressao.slice(0, ponto);
    const alvo = expressao.slice(ponto + 1);
    const valor = linha[coluna];
    const texto = valor === null || valor === undefined ? null : String(valor);
    switch (op) {
      case "eq":
        if (texto !== alvo) return false;
        break;
      case "neq":
        if (texto === alvo) return false;
        break;
      case "is":
        if (alvo === "null" ? valor !== null && valor !== undefined : valor !== (alvo === "true")) return false;
        break;
      case "gt":
      case "gte":
      case "lt":
      case "lte": {
        if (texto === null) return false;
        const a = typeof valor === "number" ? valor : Date.parse(texto) || texto;
        const b = typeof valor === "number" ? Number(alvo) : Date.parse(alvo) || alvo;
        if (op === "gt" ? !(a > b) : op === "gte" ? !(a >= b) : op === "lt" ? !(a < b) : !(a <= b)) return false;
        break;
      }
      case "in": {
        const lista = alvo.replace(/^\(|\)$/g, "").split(",");
        if (texto === null || !lista.includes(texto)) return false;
        break;
      }
      case "not":
        if (alvo === "is.true" || alvo === "is.false") {
          if (valor === (alvo === "is.true")) return false;
        } else if (alvo === "is.null" ? valor === null || valor === undefined : true) return false;
        break;
      case "ilike": {
        const padrao = new RegExp(`^${alvo.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`, "is");
        if (texto === null || !padrao.test(texto)) return false;
        break;
      }
      default:
        throw new Error(`filtro que o banco falso não conhece: ${coluna}=${expressao}`);
    }
  }
  return true;
}

/** Ordena como a API: "ordem.asc,id.desc", "data.desc.nullslast". */
function ordenar(linhas: Record<string, unknown>[], ordem: string | undefined): Record<string, unknown>[] {
  if (!ordem) return linhas;
  const regras = ordem.split(",").map((r) => {
    const [coluna = "", direcao = "asc", nulos] = r.split(".");
    return { coluna, desc: direcao === "desc", nulosPrimeiro: nulos ? nulos === "nullsfirst" : direcao === "desc" };
  });
  return [...linhas].sort((x, y) => {
    for (const { coluna, desc, nulosPrimeiro } of regras) {
      const a = x[coluna];
      const b = y[coluna];
      const an = a === null || a === undefined;
      const bn = b === null || b === undefined;
      if (an || bn) {
        if (an && bn) continue;
        return an === nulosPrimeiro ? -1 : 1;
      }
      if (a === b) continue;
      const menor = (a as number | string) < (b as number | string);
      return (menor ? -1 : 1) * (desc ? -1 : 1);
    }
    return 0;
  });
}

/**
 * @param arte arquivos da pasta de arte (Storage), por caminho: "escritorio-arte/x.png"
 */
export function criarBancoFalso(chaveAceita: string, tabelas: Record<string, TabelaFalsa>, arte: Record<string, Uint8Array> = {}): BancoFalso {
  const pedidos: PedidoRegistrado[] = [];

  async function responder(pedido: Request): Promise<Response> {
    const endereco = new URL(pedido.url);
    const partes = endereco.pathname.split("/").filter(Boolean);
    const tabela = partes[2] ?? "";
    const consulta = Object.fromEntries(endereco.searchParams.entries());
    const registro: PedidoRegistrado = {
      metodo: pedido.method,
      tabela,
      consulta,
      prefer: pedido.headers.get("prefer"),
      apikey: pedido.headers.get("apikey"),
      authorization: pedido.headers.get("authorization"),
      corpo: null,
    };
    pedidos.push(registro);
    if (pedido.method === "POST" || pedido.method === "PATCH") {
      try {
        registro.corpo = await pedido.json();
      } catch {
        registro.corpo = null;
      }
    }

    const doStorage = partes[0] === "storage" && partes[1] === "v1" && partes[2] === "object";
    if (!doStorage && (partes[0] !== "rest" || partes[1] !== "v1" || partes.length !== 3)) return json(404, { message: "rota desconhecida" });

    // Autenticação, com a regra de cada tipo de chave.
    if (registro.apikey !== chaveAceita) return json(401, { message: "Invalid API key" });
    if (chaveAceita.startsWith("sb_")) {
      if (registro.authorization !== null) return json(401, { message: "chave nova não vai em Authorization" });
    } else if (registro.authorization !== `Bearer ${chaveAceita}`) {
      return json(401, { message: "falta Authorization" });
    }

    if (doStorage) {
      if (pedido.method !== "GET") return json(405, { message: "o teste só lê a arte" });
      const arquivo = arte[partes.slice(3).join("/")];
      return arquivo ? new Response(new Blob([new Uint8Array(arquivo)]), { headers: { "content-type": "image/png" } }) : json(400, { statusCode: "404", error: "not_found", message: "Object not found" });
    }

    const dados = tabelas[tabela];
    if (pedido.method !== "GET" && pedido.method !== "HEAD") {
      if (!dados?.gravavel || !dados.registros) return json(405, { message: "o teste não aceita escrita nesta tabela" });
      if (dados.erroStatus) return json(dados.erroStatus, { code: "XX000", message: "erro forçado pelo teste" });
      if (pedido.method === "POST" && Array.isArray(registro.corpo)) {
        // várias linhas; com on_conflict, a linha de mesma chave é substituída
        const chave = consulta.on_conflict;
        for (const linha of registro.corpo as Record<string, unknown>[]) {
          const existente = chave ? dados.registros.find((r) => r[chave] === linha[chave]) : undefined;
          if (existente) Object.assign(existente, linha);
          else dados.registros.push({ ...linha });
        }
        dados.linhas = dados.registros.length;
        return new Response(null, { status: 201 });
      }
      if (pedido.method === "POST") {
        const corpo = registro.corpo as Record<string, unknown>;
        const id = Math.max(0, ...dados.registros.map((r) => Number(r.id) || 0)) + 1;
        const nova = { id, created_at: new Date().toISOString(), ...corpo };
        dados.registros.push(nova);
        dados.linhas = dados.registros.length;
        if ((registro.prefer ?? "").includes("return=representation")) return json(201, [{ id }]);
        return new Response(null, { status: 201 });
      }
      const alvos = dados.registros.filter((r) => passa(r, consulta));
      if (pedido.method === "PATCH") for (const r of alvos) Object.assign(r, registro.corpo);
      else if (pedido.method === "DELETE") {
        dados.registros = dados.registros.filter((r) => !alvos.includes(r));
        dados.linhas = dados.registros.length;
      } else return json(405, { message: "método desconhecido" });
      return new Response(null, { status: 204 });
    }

    if (!dados) return json(404, { code: "PGRST205", message: `Could not find the table 'public.${tabela}' in the schema cache` });
    if (dados.atrasoMs) await dormir(dados.atrasoMs);
    if (dados.erroStatus) return json(dados.erroStatus, { code: "XX000", message: "erro forçado pelo teste" });

    const modoContagem = /count=(exact|planned|estimated)/.exec(registro.prefer ?? "")?.[1] ?? null;
    const limite = consulta.limit === undefined ? 1000 : Number(consulta.limit);
    const select = consulta.select ?? "*";

    let corpo: Record<string, unknown>[];
    if (dados.registros && select !== "*" && (select.includes(",") || !dados.datas || !(select in dados.datas))) {
      const colunas = select.split(",");
      corpo = ordenar(dados.registros.filter((linha) => passa(linha, consulta)), consulta.order).slice(0, limite).map((linha) => Object.fromEntries(colunas.map((c) => [c, linha[c] ?? null])));
    } else if (select === "*") {
      corpo = Array.from({ length: Math.min(dados.linhas, limite) }, (_, i) => ({ id: i + 1 }));
    } else {
      if (!dados.datas || !(select in dados.datas)) {
        return json(400, { code: "42703", message: `column ${tabela}.${select} does not exist` });
      }
      const ordem = consulta.order ?? "";
      if (ordem && !ordem.startsWith(`${select}.`)) return json(400, { code: "PGRST100", message: "ordem inesperada no teste" });
      corpo = dados.linhas === 0 || limite === 0 ? [] : [{ [select]: dados.datas[select] ?? null }];
      if (!modoContagem && dados.atrasoDataMs) await dormir(dados.atrasoDataMs);
    }

    const cabecalhos: Record<string, string> = {};
    let status = 200;
    const total = modoContagem === "exact" ? dados.linhas : modoContagem ? (dados.estimativa ?? dados.linhas) : null;
    const faixa = corpo.length === 0 ? "*" : `0-${corpo.length - 1}`;
    cabecalhos["content-range"] = `${faixa}/${total ?? "*"}`;
    if (total !== null && corpo.length < total && corpo.length > 0) status = 206;

    if (pedido.method === "HEAD") return new Response(null, { status, headers: cabecalhos });
    return json(status, corpo, cabecalhos);
  }

  const buscar = (async (entrada: Parameters<typeof fetch>[0], opcoes?: Parameters<typeof fetch>[1]) => {
    const pedido = new Request(entrada, opcoes);
    const sinal = opcoes?.signal;
    if (!sinal) return responder(pedido);
    return await new Promise<Response>((resolver, rejeitar) => {
      const abortar = () => rejeitar(sinal.reason ?? new DOMException("abortado", "AbortError"));
      if (sinal.aborted) return abortar();
      sinal.addEventListener("abort", abortar, { once: true });
      responder(pedido).then(resolver, rejeitar);
    });
  }) as typeof fetch;

  async function servir(porta = 0) {
    const servidor: Server = createServer(async (req, res) => {
      const cabecalhos = new Headers();
      for (const [nome, valor] of Object.entries(req.headers)) if (typeof valor === "string") cabecalhos.set(nome, valor);
      const partes: Buffer[] = [];
      for await (const parte of req) partes.push(parte as Buffer);
      const corpo = partes.length ? Buffer.concat(partes) : undefined;
      const resposta = await responder(new Request(`http://127.0.0.1${req.url ?? "/"}`, { method: req.method, headers: cabecalhos, body: corpo }));
      res.statusCode = resposta.status;
      if (res.destroyed) return; // quem pediu já desistiu
      resposta.headers.forEach((valor, nome) => res.setHeader(nome, valor));
      res.end(req.method === "HEAD" ? undefined : Buffer.from(await resposta.arrayBuffer()));
    });
    await new Promise<void>((pronto) => servidor.listen(porta, "127.0.0.1", pronto));
    const endereco = servidor.address();
    const portaReal = typeof endereco === "object" && endereco ? endereco.port : porta;
    return {
      url: `http://127.0.0.1:${portaReal}`,
      fechar: () =>
        new Promise<void>((pronto) => {
          servidor.close(() => pronto());
          servidor.closeAllConnections(); // respostas atrasadas de propósito não seguram o fim do teste
        }),
    };
  }

  return { buscar, pedidos, tabelas, escritas: () => pedidos.filter((p) => p.metodo !== "GET" && p.metodo !== "HEAD"), servir };
}
