/**
 * Leitura do banco pela API do Supabase (PostgREST).
 *
 * Este módulo só sabe LER: usa apenas GET e HEAD. Não existe aqui nenhuma
 * função que grave, altere ou apague.
 *
 * É puro: recebe o endereço e a chave por parâmetro. Quem lê as variáveis de
 * ambiente é a camada de servidor. Nenhuma mensagem de erro contém a chave,
 * o endereço completo ou o nome técnico de uma tabela.
 */
import { cabecalhosDaChave } from "./chave-supabase.ts";

export interface AcessoBanco {
  /** Origem do projeto, sem barra final: https://abc.supabase.co */
  url: string;
  /** Chave de servidor. */
  chave: string;
  /** Troca o fetch nos testes. */
  buscar?: typeof fetch;
  /** Corta todos os pedidos de uma mesma leitura quando o tempo total dela acaba. */
  prazo?: AbortSignal;
}

export type TipoErroLeitura =
  | "chave-recusada"
  | "tabela-nao-encontrada"
  | "coluna-nao-encontrada"
  | "tempo-esgotado"
  | "sem-conexao"
  | "resposta-inesperada";

export interface ErroLeitura {
  tipo: TipoErroLeitura;
  /** Explicação em português para a tela. */
  mensagem: string;
}

export type Leitura<T> = { ok: true; valor: T } | { ok: false; erro: ErroLeitura };

export interface ContagemEData {
  total: number;
  /** Valor da coluna de data no registro mais recente. null se a tabela está vazia ou a coluna está vazia. */
  ultimaData: string | null;
}

const NOME_TECNICO = /^[a-z_][a-z0-9_]{0,62}$/;
export const TEMPO_PADRAO_MS = 8_000;
export const TEMPO_TABELA_GRANDE_MS = 12_000;

const MENSAGENS: Record<TipoErroLeitura, string> = {
  "chave-recusada": "O banco recusou a chave configurada.",
  "tabela-nao-encontrada": "Tabela não encontrada no banco. Confira o nome no arquivo de áreas.",
  "coluna-nao-encontrada": "A coluna de data configurada não existe nesta tabela.",
  "tempo-esgotado": "O banco demorou demais para responder.",
  "sem-conexao": "Não foi possível falar com o banco.",
  "resposta-inesperada": "O banco deu uma resposta inesperada.",
};

function falha<T>(tipo: TipoErroLeitura): Leitura<T> {
  return { ok: false, erro: { tipo, mensagem: MENSAGENS[tipo] } };
}

function exigirNomeTecnico(nome: string): void {
  if (!NOME_TECNICO.test(nome)) throw new Error("Nome de tabela ou coluna fora do formato aceito.");
}

// Lê o total do cabeçalho Content-Range: "0-0/108", "*/0" ou "0-24/108".
export function lerTotalDoContentRange(valor: string | null): number | null {
  if (!valor) return null;
  const achado = /^(?:\d+-\d+|\*)\/(\d{1,15})$/.exec(valor.trim());
  if (!achado) return null;
  return Number(achado[1]);
}

/** true quando o pedido foi cortado por um dos limites de tempo. */
function foiPorTempo(erro: unknown): boolean {
  const nome = erro instanceof Error ? erro.name : "";
  return nome === "TimeoutError" || nome === "AbortError";
}

async function tipoDoErroHttp(resposta: Response): Promise<TipoErroLeitura> {
  if (resposta.status === 401 || resposta.status === 403) return "chave-recusada";
  let codigo = "";
  try {
    const corpo: unknown = await resposta.json();
    if (corpo && typeof corpo === "object" && "code" in corpo && typeof corpo.code === "string") codigo = corpo.code;
  } catch {
    // Resposta sem corpo ou sem JSON (é o caso do HEAD): decide só pelo status.
  }
  if (codigo === "PGRST301" || codigo === "PGRST302" || codigo === "42501") return "chave-recusada";
  if (codigo === "PGRST205" || codigo === "42P01" || resposta.status === 404) return "tabela-nao-encontrada";
  if (codigo === "42703" || codigo === "PGRST204") return "coluna-nao-encontrada";
  if (codigo === "57014" || resposta.status === 504 || resposta.status === 408) return "tempo-esgotado";
  return "resposta-inesperada";
}

interface Pedido {
  metodo: "GET" | "HEAD";
  tabela: string;
  parametros: Record<string, string>;
  /** "exact": contagem real. "planned": estimativa do banco. null: sem contagem. */
  contagem: "exact" | "planned" | null;
  tempoMs: number;
}

async function pedir(acesso: AcessoBanco, pedido: Pedido): Promise<Leitura<Response>> {
  exigirNomeTecnico(pedido.tabela);
  if (acesso.prazo?.aborted) return falha("tempo-esgotado"); // o tempo da leitura acabou: nem chega a pedir
  const endereco = new URL(`/rest/v1/${pedido.tabela}`, acesso.url);
  for (const [nome, valor] of Object.entries(pedido.parametros)) endereco.searchParams.set(nome, valor);

  const cabecalhos: Record<string, string> = { ...cabecalhosDaChave(acesso.chave), Accept: "application/json" };
  if (pedido.contagem) cabecalhos.Prefer = `count=${pedido.contagem}`;

  const buscar = acesso.buscar ?? fetch;
  const limiteDoPedido = AbortSignal.timeout(pedido.tempoMs);
  let resposta: Response;
  try {
    resposta = await buscar(endereco, {
      method: pedido.metodo,
      headers: cabecalhos,
      cache: "no-store",
      redirect: "error",
      signal: acesso.prazo ? AbortSignal.any([limiteDoPedido, acesso.prazo]) : limiteDoPedido,
    });
  } catch (erro) {
    // O Next interrompe um render lançando erros próprios, marcados com `digest`
    // (redirecionamento, fim do prerender). Esses seguem adiante; não são falha do banco.
    if (typeof erro === "object" && erro !== null && "digest" in erro) throw erro;
    return falha(foiPorTempo(erro) ? "tempo-esgotado" : "sem-conexao");
  }
  if (resposta.status === 200 || resposta.status === 206) return { ok: true, valor: resposta };
  const tipo = await tipoDoErroHttp(resposta);
  return falha(tipo);
}

async function lerPrimeiraLinha(resposta: Response, coluna: string): Promise<Leitura<string | null>> {
  let corpo: unknown;
  try {
    corpo = await resposta.json();
  } catch (erro) {
    return falha(foiPorTempo(erro) ? "tempo-esgotado" : "resposta-inesperada");
  }
  if (!Array.isArray(corpo)) return falha("resposta-inesperada");
  const linha: unknown = corpo[0];
  if (linha === undefined) return { ok: true, valor: null };
  if (!linha || typeof linha !== "object") return falha("resposta-inesperada");
  const valor: unknown = (linha as Record<string, unknown>)[coluna];
  if (valor === null || valor === undefined) return { ok: true, valor: null };
  if (typeof valor !== "string") return falha("resposta-inesperada");
  return { ok: true, valor };
}

/**
 * Total exato de registros e data do registro mais recente, numa consulta só:
 * o total vem no cabeçalho da resposta e a data no corpo (uma linha, uma coluna).
 */
export async function lerContagemEData(acesso: AcessoBanco, tabela: string, colunaData: string): Promise<Leitura<ContagemEData>> {
  exigirNomeTecnico(colunaData);
  const resposta = await pedir(acesso, {
    metodo: "GET",
    tabela,
    parametros: { select: colunaData, order: `${colunaData}.desc.nullslast`, limit: "1" },
    contagem: "exact",
    tempoMs: TEMPO_PADRAO_MS,
  });
  if (!resposta.ok) return resposta;
  const total = lerTotalDoContentRange(resposta.valor.headers.get("content-range"));
  if (total === null) return falha("resposta-inesperada");
  const data = await lerPrimeiraLinha(resposta.valor, colunaData);
  if (!data.ok) return data;
  return { ok: true, valor: { total, ultimaData: data.valor } };
}

/** Só o total de registros. `estimado` pede a estimativa do banco, que é imediata em tabela grande. */
export async function lerContagem(acesso: AcessoBanco, tabela: string, estimado: boolean): Promise<Leitura<number>> {
  const resposta = await pedir(acesso, {
    metodo: "HEAD",
    tabela,
    parametros: { select: "*", limit: "1" },
    contagem: estimado ? "planned" : "exact",
    tempoMs: TEMPO_PADRAO_MS,
  });
  if (!resposta.ok) return resposta;
  const total = lerTotalDoContentRange(resposta.valor.headers.get("content-range"));
  if (total === null) return falha("resposta-inesperada");
  return { ok: true, valor: total };
}

/** Só a data do registro mais recente, sem contar. Usada nas tabelas grandes, onde é lenta. */
export async function lerUltimaData(acesso: AcessoBanco, tabela: string, colunaData: string): Promise<Leitura<string | null>> {
  exigirNomeTecnico(colunaData);
  const resposta = await pedir(acesso, {
    metodo: "GET",
    tabela,
    parametros: { select: colunaData, order: `${colunaData}.desc.nullslast`, limit: "1" },
    contagem: null,
    tempoMs: TEMPO_TABELA_GRANDE_MS,
  });
  if (!resposta.ok) return resposta;
  return lerPrimeiraLinha(resposta.valor, colunaData);
}

/** Linhas de uma tabela, com colunas, filtros e ordem fixados por quem chama. Usada na lista de salas. */
export async function lerLinhas(
  acesso: AcessoBanco,
  tabela: string,
  parametros: { select: string; order: string; limit: number; filtros?: Record<string, string> },
): Promise<Leitura<Record<string, unknown>[]>> {
  const resposta = await pedir(acesso, {
    metodo: "GET",
    tabela,
    parametros: { ...(parametros.filtros ?? {}), select: parametros.select, order: parametros.order, limit: String(parametros.limit) },
    contagem: null,
    tempoMs: TEMPO_PADRAO_MS,
  });
  if (!resposta.ok) return resposta;
  let corpo: unknown;
  try {
    corpo = await resposta.valor.json();
  } catch (erro) {
    return falha(foiPorTempo(erro) ? "tempo-esgotado" : "resposta-inesperada");
  }
  if (!Array.isArray(corpo) || corpo.some((linha) => !linha || typeof linha !== "object" || Array.isArray(linha))) {
    return falha("resposta-inesperada");
  }
  return { ok: true, valor: corpo as Record<string, unknown>[] };
}

/** Roda as tarefas com no máximo `limite` ao mesmo tempo, mantendo a ordem dos resultados. */
export async function emParalelo<T, R>(itens: readonly T[], limite: number, tarefa: (item: T, indice: number) => Promise<R>): Promise<R[]> {
  const resultados = new Array<R>(itens.length);
  let proximo = 0;
  async function trabalhar(): Promise<void> {
    for (;;) {
      const indice = proximo++;
      if (indice >= itens.length) return;
      resultados[indice] = await tarefa(itens[indice] as T, indice);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limite, itens.length)) }, trabalhar));
  return resultados;
}
