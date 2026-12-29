/**
 * Leitura do Reator: os seis blocos da vida de trabalho, cada um com um
 * número-resumo, a data do último registro e os registros dele. Só leitura.
 *
 * Um registro entra num bloco pela sala (cerebro_salas.bloco_id) ou pela
 * origem de um participante (cerebro_participantes.origem, que aceita vários
 * nomes separados por vírgula). Registro de origem "Direção" sem sala vai para
 * o bloco Direção. O resto não entra em bloco nenhum.
 *
 * Privacidade: o bloco Pessoal só recebe registros ligados a ele; nada de
 * clientes, faturas ou leads entra lá. Os números de clientes, faturas e leads
 * só aparecem no bloco Evoluze.
 */
import { formatarDataCurta, formatarDataHora, formatarDinheiro, formatarHora, formatarInteiro, hojeEmSaoPaulo, lerDataDoBanco } from "./formato.ts";
import { normalizarOrigem, origensEscritas, separarOrigens } from "./origem.ts";
import { lerMeta, valorNoMes, type Meta } from "./metas.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";
import { TIPOS_REGISTRO } from "./salas.ts";
import type { FalhaGeral, TipoRegistro } from "./tipos.ts";

export const STATUS = ["ideia", "em_teste", "validado", "pausado", "abandonado"] as const;
export type Status = (typeof STATUS)[number];

export interface NumeroDoBloco {
  rotulo: string;
  valor: string;
}

export interface RegistroDoBloco {
  id: number;
  tipo: TipoRegistro;
  texto: string;
  origem: string;
  quando: string;
}

export interface FrenteDaIncubadora {
  nome: string;
  status: Status | null;
  chats: string[];
}

/** Um chat (ou agente) que trabalha neste bloco, com o que ele já gravou. */
export interface ParticipanteDoBloco {
  nome: string;
  sala: string;
  mesa: string | null;
  status: Status | null;
  /** Link do chat, só se for um endereço http(s). */
  link: string | null;
  /** As origens que ligam os registros a ele. */
  origens: string[];
  registros: number;
  pendencias: number;
  ultimoRegistro: string | null;
}

/** Uma sala do Cérebro (cerebro_salas) ligada a este bloco. */
export interface SalaDoBloco {
  id: number;
  nome: string;
  registros: number;
}

export interface Bloco {
  id: number;
  nome: string;
  /** O número grande do bloco e o que ele conta. */
  principal: NumeroDoBloco;
  /** Outros números (só no bloco Evoluze). */
  numeros: NumeroDoBloco[];
  /** "25 dez 2026", ou null se o bloco não tem registro. */
  ultimoRegistro: string | null;
  registros: RegistroDoBloco[];
  participantes: ParticipanteDoBloco[];
  /** Salas do Cérebro ligadas ao bloco. */
  salas: SalaDoBloco[];
  /** O que entra neste bloco, em frases curtas: de onde vêm os registros e cada número. */
  fontes: string[];
  /** Só na Incubadora: as frentes e o status de cada uma. */
  frentes: FrenteDaIncubadora[];
  /** Salas do escritório deste bloco, para o botão "Abrir no escritório". */
  salasDoEscritorio: string[];
  /** Avisos de leitura (uma tabela que não respondeu), para o painel dizer o que falta. */
  avisos: string[];
  /** Só no Evoluze, com meta de mensalidade: se a mensalidade está no caminho do teto. */
  caminho?: { noCaminho: boolean; texto: string };
}

/** Duas salas do escritório que conversam (um registro de uma cita a outra), pelo nome. */
export interface ConexaoEntreSalas {
  de: string;
  para: string;
}

export type LeituraReator = { ok: true; blocos: Bloco[]; conexoes: ConexaoEntreSalas[] } | { ok: false; falha: FalhaGeral };

const REGISTROS_NO_PAINEL = 20;

/** Que bloco cada sala do escritório (cerebro_participantes.sala) abre. */
const SALAS_POR_BLOCO: Record<string, string[]> = {
  Evoluze: ["Financeiro", "Aquisição", "Retenção", "Clientes"],
  Incubadora: ["Incubadora"],
};

function numero(valor: unknown): number {
  const n = typeof valor === "number" ? valor : typeof valor === "string" ? Number(valor) : NaN;
  return Number.isFinite(n) ? n : 0;
}


export function statusValido(valor: unknown): Status | null {
  return (STATUS as readonly unknown[]).includes(valor) ? (valor as Status) : null;
}

/** Início do mês corrente em São Paulo, no formato que o banco entende. */
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** " O caminho chega a R$ 35.000,00 em out/2027." (vazio sem subida ou teto). */
function quandoChega(meta: Meta): string {
  if (!meta.subidaMensal || !meta.inicio || meta.teto === null || meta.subidaMensal <= 0) return "";
  const [a, m] = meta.inicio.split("-").map(Number) as [number, number];
  const passos = Math.max(0, Math.ceil((meta.teto - meta.valorMeta) / meta.subidaMensal));
  const total = (m - 1) + passos;
  return ` O caminho chega a ${formatarDinheiro(meta.teto)} em ${MESES[total % 12]}/${a + Math.floor(total / 12)}.`;
}

export function inicioDoMes(agora: Date): { dia: string; instante: string } {
  const { ano, mes } = hojeEmSaoPaulo(agora);
  const dia = `${ano}-${String(mes).padStart(2, "0")}-01`;
  return { dia, instante: `${dia}T00:00:00-03:00` };
}

export async function lerReator(acesso: AcessoBanco, agora: Date): Promise<LeituraReator> {
  const mes = inicioDoMes(agora);
  const [blocosLidos, salas, participantes, registros, clientes, faturas, leads, conexoesLidas, metasLidas] = await Promise.all([
    lerLinhas(acesso, "cerebro_blocos", { select: "id,nome,ordem", order: "ordem.asc,id.asc", limit: 50 }),
    lerLinhas(acesso, "cerebro_salas", { select: "id,nome,bloco_id", filtros: { arquivada: "is.false" }, order: "id.asc", limit: 200 }),
    lerLinhas(acesso, "cerebro_participantes", { select: "nome,sala,mesa,bloco_id,origem,status,url_chat,arquivado", order: "ordem.asc,id.asc", limit: 500 }),
    lerLinhas(acesso, "cerebro_registros", { select: "id,sala_id,origem,bloco,tipo,texto,created_at", order: "created_at.desc,id.desc", limit: 5000 }),
    lerLinhas(acesso, "clientes", { select: "valor_mensal", filtros: { status: "eq.ativo" }, order: "nome.asc", limit: 2000 }),
    lerLinhas(acesso, "faturas", { select: "valor", filtros: { status: "eq.recebido", recebido_em: `gte.${mes.dia}` }, order: "recebido_em.asc", limit: 5000 }),
    lerLinhas(acesso, "leads", { select: "id", filtros: { created_at: `gte.${mes.instante}` }, order: "created_at.asc", limit: 10000 }),
    lerLinhas(acesso, "cerebro_conexoes", { select: "sala_origem,sala_destino", order: "id.asc", limit: 2000 }),
    lerLinhas(acesso, "cerebro_metas", { select: "id,sala,indicador,valor_meta,sentido,periodo,ativa,subida_mensal,inicio,teto", filtros: { indicador: "eq.mensalidade_ativa" }, order: "id.asc", limit: 10 }),
  ]);

  if (!blocosLidos.ok) {
    const chave = blocosLidos.erro.tipo === "chave-recusada";
    return {
      ok: false,
      falha: { tipo: chave ? "chave-recusada" : "sem-conexao", titulo: chave ? "O banco recusou a chave" : "Não deu para ler o Reator agora", detalhes: [blocosLidos.erro.mensagem], tentadoEmHora: formatarHora(agora) },
    };
  }

  const blocos = new Map<number, Bloco>();
  const porNome = new Map<string, Bloco>();
  for (const { id, nome } of blocosLidos.valor) {
    if (typeof id !== "number" || typeof nome !== "string") continue;
    const bloco: Bloco = {
      id,
      nome,
      principal: { rotulo: "registros", valor: "0" },
      numeros: [],
      ultimoRegistro: null,
      registros: [],
      participantes: [],
      salas: [],
      fontes: [],
      frentes: [],
      salasDoEscritorio: SALAS_POR_BLOCO[nome] ?? [],
      avisos: [],
    };
    blocos.set(id, bloco);
    porNome.set(nome, bloco);
  }

  // Sala → bloco e origem → bloco.
  const blocoDaSala = new Map<number, number>();
  const salaPorId = new Map<number, SalaDoBloco>();
  if (salas.ok)
    for (const { id, nome, bloco_id } of salas.valor) {
      if (typeof id !== "number" || typeof bloco_id !== "number") continue;
      blocoDaSala.set(id, bloco_id);
      const sala: SalaDoBloco = { id, nome: typeof nome === "string" ? nome : `Sala ${id}`, registros: 0 };
      salaPorId.set(id, sala);
      blocos.get(bloco_id)?.salas.push(sala);
    }
  else for (const bloco of blocos.values()) bloco.avisos.push("Não deu para ler as salas.");
  // origem (minúsculas) → participantes que respondem por ela
  const donosDaOrigem = new Map<string, ParticipanteDoBloco[]>();
  const blocoDaOrigem = new Map<string, number>();
  const frentes = new Map<string, FrenteDaIncubadora>();
  if (participantes.ok)
    for (const { nome, sala, mesa, bloco_id, origem, status, url_chat, arquivado } of participantes.valor) {
      // arquivado não aparece no reator (os registros dele continuam contando pela origem, como os sem dono)
      if (arquivado === true) continue;
      if (typeof nome !== "string" || typeof bloco_id !== "number") continue;
      const bloco = blocos.get(bloco_id);
      if (!bloco) continue;
      const origens = separarOrigens(origem);
      const participante: ParticipanteDoBloco = {
        nome,
        sala: typeof sala === "string" ? sala : "",
        mesa: typeof mesa === "string" && mesa ? mesa : null,
        status: statusValido(status),
        link: typeof url_chat === "string" && /^https?:\/\//i.test(url_chat) ? url_chat : null,
        origens: origensEscritas(origem),
        registros: 0,
        pendencias: 0,
        ultimoRegistro: null,
      };
      bloco.participantes.push(participante);
      for (const o of origens) {
        if (!blocoDaOrigem.has(o)) blocoDaOrigem.set(o, bloco_id);
        donosDaOrigem.set(o, [...(donosDaOrigem.get(o) ?? []), participante]);
      }
      if (sala === "Incubadora") {
        const chave = typeof mesa === "string" && mesa ? mesa : nome;
        const frente = frentes.get(chave) ?? { nome: chave, status: null, chats: [] };
        frente.chats.push(nome);
        // A frente fica com o status mais adiantado entre os chats dela.
        const s = statusValido(status);
        if (s && (frente.status === null || STATUS.indexOf(s) > STATUS.indexOf(frente.status))) frente.status = s;
        frentes.set(chave, frente);
      }
    }
  else for (const bloco of blocos.values()) bloco.avisos.push("Não deu para ler os participantes.");
  const direcao = porNome.get("Direção");

  // Registros: cada um no seu bloco, do mais novo para o mais velho.
  const contagem = new Map<number, number>();
  if (registros.ok) {
    for (const { id, sala_id, origem, bloco: blocoMarcado, tipo, texto, created_at } of registros.valor) {
      const quando = lerDataDoBanco(created_at);
      if (typeof id !== "number" || typeof texto !== "string" || !quando || !(TIPOS_REGISTRO as readonly unknown[]).includes(tipo)) continue;
      const origemTexto = typeof origem === "string" ? origem : "";
      const origemNormal = normalizarOrigem(origemTexto);
      // ordem: 1) a coluna bloco do registro; 2) o bloco do participante achado pela origem; 3) o bloco da sala
      let blocoId: number | undefined = typeof blocoMarcado === "string" ? porNome.get(blocoMarcado.trim())?.id : undefined;
      blocoId ??= blocoDaOrigem.get(origemNormal);
      if (blocoId === undefined && typeof sala_id === "number") blocoId = blocoDaSala.get(sala_id);
      if (blocoId === undefined && sala_id == null && origemTexto.trim() === "Direção") blocoId = direcao?.id;
      const bloco = blocoId === undefined ? undefined : blocos.get(blocoId);
      if (!bloco) continue;
      contagem.set(bloco.id, (contagem.get(bloco.id) ?? 0) + 1);
      if (typeof sala_id === "number") {
        const sala = salaPorId.get(sala_id);
        if (sala) sala.registros++;
      }
      for (const p of donosDaOrigem.get(origemNormal) ?? []) {
        p.registros++;
        if (tipo === "pendencia") p.pendencias++;
        p.ultimoRegistro ??= formatarDataCurta(quando);
      }
      bloco.ultimoRegistro ??= formatarDataCurta(quando);
      if (bloco.registros.length < REGISTROS_NO_PAINEL)
        bloco.registros.push({ id, tipo: tipo as TipoRegistro, texto, origem: origemTexto, quando: formatarDataHora(quando) });
    }
  } else for (const bloco of blocos.values()) bloco.avisos.push("Não deu para ler os registros.");

  for (const bloco of blocos.values()) {
    const n = contagem.get(bloco.id) ?? 0;
    bloco.principal = { rotulo: n === 1 ? "registro" : "registros", valor: formatarInteiro(n) };
  }

  // Incubadora: frentes em teste e o status de cada uma.
  const incubadora = porNome.get("Incubadora");
  if (incubadora) {
    incubadora.frentes = [...frentes.values()];
    const emTeste = incubadora.frentes.filter((f) => f.status === "em_teste").length;
    incubadora.principal = { rotulo: emTeste === 1 ? "frente em teste" : "frentes em teste", valor: formatarInteiro(emTeste) };
  }

  // Evoluze: os números da empresa. Só este bloco lê clientes, faturas e leads.
  const evoluze = porNome.get("Evoluze");
  if (evoluze) {
    const ativos = clientes.ok ? clientes.valor.length : null;
    const mensalidade = clientes.ok ? clientes.valor.reduce((s, c) => s + numero(c.valor_mensal), 0) : null;
    const recebido = faturas.ok ? faturas.valor.reduce((s, f) => s + numero(f.valor), 0) : null;
    const doMes = leads.ok ? leads.valor.length : null;
    if (ativos !== null) evoluze.principal = { rotulo: ativos === 1 ? "cliente ativo" : "clientes ativos", valor: formatarInteiro(ativos) };
    evoluze.numeros = [
      { rotulo: "clientes ativos", valor: ativos === null ? "—" : formatarInteiro(ativos) },
      { rotulo: "mensalidade total", valor: mensalidade === null ? "—" : formatarDinheiro(mensalidade) },
      { rotulo: "recebido no mês", valor: recebido === null ? "—" : formatarDinheiro(recebido) },
      { rotulo: "leads do mês", valor: doMes === null ? "—" : formatarInteiro(doMes) },
    ];
    const meta = metasLidas.ok ? metasLidas.valor.map(lerMeta).find((m) => m?.ativa && m.indicador === "mensalidade_ativa") : undefined;
    if (meta && mensalidade !== null) {
      const { ano, mes: m } = hojeEmSaoPaulo(agora);
      const alvo = valorNoMes(meta, ano, m);
      evoluze.numeros.splice(2, 0, { rotulo: "meta da mensalidade no mês", valor: formatarDinheiro(alvo) });
      const noCaminho = mensalidade >= alvo;
      const destino = meta.teto ?? alvo;
      const falta = Math.max(0, alvo - mensalidade);
      evoluze.caminho = {
        noCaminho,
        texto: `${noCaminho ? "No caminho" : "Abaixo do caminho"} para ${formatarDinheiro(destino)}: mensalidade de ${formatarDinheiro(mensalidade)} contra a meta de ${formatarDinheiro(alvo)} neste mês${noCaminho ? "." : ` (faltam ${formatarDinheiro(falta)}).`}${quandoChega(meta)}`,
      };
    }
    if (!clientes.ok) evoluze.avisos.push("Não deu para ler os clientes.");
    if (!faturas.ok) evoluze.avisos.push("Não deu para ler as faturas.");
    if (!leads.ok) evoluze.avisos.push("Não deu para ler os leads.");
  }

  // O que entra em cada bloco, dito em português, para o painel mostrar.
  for (const bloco of blocos.values()) {
    if (bloco.salas.length) bloco.fontes.push(`Registros das salas ${bloco.salas.map((s) => s.nome).join(", ")}.`);
    if (bloco.participantes.length) bloco.fontes.push(`Registros dos ${bloco.participantes.length} chats deste bloco, pela origem de cada um.`);
    if (bloco === direcao) bloco.fontes.push("Registros com origem Direção que não são de nenhuma sala.");
    if (bloco === incubadora) bloco.fontes.push("Frentes: os chats da sala Incubadora, juntos por mesa; a frente fica com o status mais adiantado.");
    if (bloco === evoluze)
      bloco.fontes.push(
        "Clientes ativos e mensalidade: clientes com status ativo.",
        "Recebido no mês: faturas recebidas desde o dia 1.",
        "Leads do mês: leads que entraram desde o dia 1.",
      );
    if (!bloco.fontes.length) bloco.fontes.push("Nada ligado ainda: nenhum chat nem sala aponta para este bloco.");
    bloco.fontes.unshift(`Registros que os chats gravam marcados com o bloco ${bloco.nome}.`);
  }

  // Ligações entre salas, para o mapa do centro. Se a tabela não responder, o mapa fica sem elas.
  const conexoes: ConexaoEntreSalas[] = [];
  if (conexoesLidas.ok)
    for (const { sala_origem, sala_destino } of conexoesLidas.valor)
      if (typeof sala_origem === "string" && typeof sala_destino === "string" && sala_origem.trim() && sala_destino.trim() && sala_origem.trim() !== sala_destino.trim())
        conexoes.push({ de: sala_origem.trim(), para: sala_destino.trim() });

  return { ok: true, blocos: [...blocos.values()], conexoes };
}
