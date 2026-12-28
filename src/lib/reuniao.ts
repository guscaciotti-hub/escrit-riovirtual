/**
 * A sala de Reunião: o andamento, as falas, o custo e os textos que vão ao
 * Claude. Tudo aqui é puro (sem banco e sem rede), para dar para testar.
 *
 * Ritmo: rodada 1 (pareceres, um de cada vez) → pausa (suas considerações,
 * "Seguir") → rodada 2 (réplica) → pausa ("Mais uma rodada" ou "Fechar") →
 * fechamento pela Direção → seu parecer final (aprovar, editar ou descartar).
 * Nada passa de uma etapa para outra sem você tocar num botão.
 */

export const MODELO_DA_REUNIAO = "claude-sonnet-5-6";
/** Preço do modelo, em dólares por milhão de tokens. */
export const PRECO = { entrada: 2, saida: 10, cacheLido: 0.2, cacheEscrito: 2.5 } as const;
/** Teto por reunião: passar disso pede a sua confirmação. */
export const TETO_USD = 1;

export const ETAPAS_DA_REUNIAO = ["rodada", "pausa", "fechamento", "parecer", "aprovada", "descartada"] as const;
export type EtapaDaReuniao = (typeof ETAPAS_DA_REUNIAO)[number];

export interface Participante {
  id: number;
  nome: string;
  sala: string;
  /** O nome principal com que o chat grava no cérebro. */
  origem: string;
  /** A Direção é a moderadora: não fala nas rodadas, só no fechamento. */
  moderadora: boolean;
}

export interface Fala {
  rodada: number;
  quem: number;
  nome: string;
  texto: string;
  custo: number;
}

export interface Acao {
  /** Nome de um participante. */
  responsavel: string;
  texto: string;
}

export interface Fechamento {
  resumo: string;
  conclusao: string;
  acoes: Acao[];
  custo: number;
}

export interface Consideracao {
  /** Depois de qual rodada você escreveu (0 = no fim, junto do parecer). */
  depoisDaRodada: number;
  texto: string;
}

export interface Transcricao {
  etapa: EtapaDaReuniao;
  rodada: number;
  falas: Fala[];
  consideracoes: Consideracao[];
  fechamento: Fechamento | null;
  parecer: string | null;
  /** O que cada participante sabe (registros e itens), montado uma vez no começo. */
  contextos: Record<string, string>;
  /** Rodada (ou 99 no fechamento) em que você aceitou passar do teto. */
  tetoAceito: number | null;
}

export interface Reuniao {
  id: number;
  pauta: string;
  participantes: Participante[];
  transcricao: Transcricao;
  conclusao: string | null;
  status: EtapaDaReuniao;
  custo: number;
  criadaEm: string;
}

export function transcricaoNova(): Transcricao {
  return { etapa: "rodada", rodada: 1, falas: [], consideracoes: [], fechamento: null, parecer: null, contextos: {}, tetoAceito: null };
}

/** Quem fala nas rodadas: todos, menos a moderadora. */
export const falantes = (ps: Participante[]) => ps.filter((p) => !p.moderadora);

/** O próximo a falar na rodada de agora, ou null quando a rodada acabou. */
export function proximoAFalar(r: Pick<Reuniao, "participantes" | "transcricao">): Participante | null {
  const t = r.transcricao;
  if (t.etapa !== "rodada") return null;
  const jaFalaram = new Set(t.falas.filter((f) => f.rodada === t.rodada).map((f) => f.quem));
  return falantes(r.participantes).find((p) => !jaFalaram.has(p.id)) ?? null;
}

/** Depois de uma fala: se todos já falaram nesta rodada, a reunião para na pausa. */
export function depoisDaFala(r: Pick<Reuniao, "participantes" | "transcricao">): Transcricao {
  return proximoAFalar(r) === null ? { ...r.transcricao, etapa: "pausa" } : r.transcricao;
}

/** Na pausa, depois da rodada 1 só dá para seguir; da rodada 2 em diante, mais uma rodada ou fechar. */
export function podeFechar(t: Transcricao): boolean {
  return t.etapa === "pausa" && t.rodada >= 2;
}

export function custoDoUso(u: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): number {
  const m = 1_000_000;
  return ((u.input_tokens ?? 0) * PRECO.entrada + (u.output_tokens ?? 0) * PRECO.saida + (u.cache_read_input_tokens ?? 0) * PRECO.cacheLido + (u.cache_creation_input_tokens ?? 0) * PRECO.cacheEscrito) / m;
}

/** Tokens de um texto, por alto (português: cerca de 3,5 caracteres por token). */
export const tokensDe = (texto: string) => Math.ceil(texto.length / 3.5);

/** Saída que cada fala costuma gastar, já contando o raciocínio do modelo. */
const SAIDA_POR_FALA = 1500;
const SAIDA_DO_FECHAMENTO = 2500;

/** Quanto deve custar uma fala, dado o tamanho do que vai junto (contexto + transcrição). */
export function custoDeUmaFala(caracteresDeEntrada: number, saida = SAIDA_POR_FALA): number {
  return (Math.ceil(caracteresDeEntrada / 3.5) * PRECO.entrada + saida * PRECO.saida) / 1_000_000;
}

/** Estimativa de uma rodada inteira: cada falante com o contexto dele e a transcrição até ali. */
export function custoDaRodada(contextos: number[], transcricaoCaracteres: number): number {
  return contextos.reduce((s, c, i) => s + custoDeUmaFala(c + transcricaoCaracteres + i * 900), 0);
}

/** A reunião inteira que você vê antes de começar: duas rodadas e o fechamento. */
export function custoEstimadoDaReuniao(contextos: number[], pauta: string): number {
  const p = pauta.length + 1500;
  const r1 = custoDaRodada(contextos, p);
  const r2 = custoDaRodada(contextos, p + contextos.length * 900);
  const fech = custoDeUmaFala(p + contextos.length * 1800 + 2000, SAIDA_DO_FECHAMENTO);
  return r1 + r2 + fech;
}

/** Passa do teto? Sempre com folga: na dúvida, pergunta. */
export const passaDoTeto = (gasto: number, proximo: number) => gasto + proximo > TETO_USD;

export const dolar = (v: number) => `US$ ${v.toFixed(v < 0.1 ? 3 : 2).replace(".", ",")}`;

// ---------- textos para o Claude ----------

export interface ContextoDoChat {
  participante: Participante;
  /** Os últimos registros dele, do mais novo para o mais velho (até 20). */
  registros: { tipo: string; texto: string; quando: string }[];
  /** Itens do Quadro 2027 da sala dele (cerebro_itens), se houver. */
  itens: string[];
}

export function textoDoContexto(c: ContextoDoChat): string {
  const linhas = [`Chat: ${c.participante.nome} (sala ${c.participante.sala}).`];
  if (c.registros.length === 0) linhas.push("Ele ainda não gravou nada no cérebro.");
  else {
    linhas.push(`Os últimos ${c.registros.length} registros que ele gravou no cérebro (do mais novo ao mais velho):`);
    for (const r of c.registros) linhas.push(`- [${r.quando}, ${r.tipo}] ${r.texto}`);
  }
  if (c.itens.length > 0) {
    linhas.push("Itens do quadro da sala dele:");
    for (const i of c.itens) linhas.push(`- ${i}`);
  }
  return linhas.join("\n");
}

export const SISTEMA_DO_REPRESENTANTE = [
  "Você está numa reunião no escritório virtual do Gustavo Scaciotti (dono da Evoluze, assessoria de marketing).",
  "Você representa um chat dele, e só sabe o que esse chat gravou no cérebro (vem abaixo, como contexto).",
  "Fale pela sua área, em português, direto, como quem opera. Use números quando tiver. Quando não tiver dado para afirmar algo, diga que não tem.",
  "Nada de bajular, nada de exclamação. Até 140 palavras, em texto corrido (no máximo uma lista curta). Não invente cliente, número ou resultado.",
].join(" ");

export const SISTEMA_DA_DIRECAO = [
  "Você é a Direção, moderadora da reunião no escritório virtual do Gustavo Scaciotti.",
  "Leia a pauta, as falas e as considerações do Gustavo. Resuma em poucas frases, proponha uma conclusão clara e as próximas ações.",
  "Cada ação tem um responsável, que é um dos participantes, escrito exatamente como aparece na lista. Português, direto, sem bajular, sem inventar dado.",
].join(" ");

export function textoDaTranscricao(r: Pick<Reuniao, "pauta" | "participantes" | "transcricao">): string {
  const linhas = [`Pauta: ${r.pauta}`, `Participantes: ${r.participantes.map((p) => (p.moderadora ? `${p.nome} (moderadora)` : p.nome)).join(", ")}.`];
  const rodadas = Math.max(r.transcricao.rodada, ...r.transcricao.falas.map((f) => f.rodada));
  for (let n = 1; n <= rodadas; n++) {
    const falas = r.transcricao.falas.filter((f) => f.rodada === n);
    if (falas.length) {
      linhas.push(`\nRodada ${n}:`);
      for (const f of falas) linhas.push(`${f.nome}: ${f.texto}`);
    }
    for (const c of r.transcricao.consideracoes.filter((c) => c.depoisDaRodada === n)) linhas.push(`\nConsiderações do Gustavo depois da rodada ${n}: ${c.texto}`);
  }
  return linhas.join("\n");
}

export function pedidoDaFala(r: Pick<Reuniao, "pauta" | "participantes" | "transcricao">, quem: Participante): string {
  const n = r.transcricao.rodada;
  const tarefa =
    n === 1
      ? `É a rodada 1. Dê o seu parecer sobre a pauta, pela sua área.`
      : `É a rodada ${n}, de réplica. Responda ao que os outros disseram e ao que o Gustavo escreveu: concorde, discorde ou complete, com dado.`;
  return `${textoDaTranscricao(r)}\n\n${tarefa} Você é ${quem.nome}.`;
}

export function pedidoDoFechamento(r: Pick<Reuniao, "pauta" | "participantes" | "transcricao">): string {
  const nomes = falantes(r.participantes).map((p) => p.nome);
  return `${textoDaTranscricao(r)}\n\nFeche a reunião. Os responsáveis possíveis são: ${[...nomes, "Direção"].join(", ")}.`;
}

export const ESQUEMA_DO_FECHAMENTO = {
  type: "object",
  properties: {
    resumo: { type: "string", description: "O que se discutiu, em 2 a 4 frases." },
    conclusao: { type: "string", description: "A conclusão proposta, em 1 a 3 frases." },
    acoes: {
      type: "array",
      items: {
        type: "object",
        properties: { responsavel: { type: "string" }, texto: { type: "string" } },
        required: ["responsavel", "texto"],
        additionalProperties: false,
      },
    },
  },
  required: ["resumo", "conclusao", "acoes"],
  additionalProperties: false,
} as const;

// ---------- lendo o que vem do banco ----------

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function lerParticipantes(v: unknown): Participante[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((p) => {
    if (!p || typeof p !== "object") return [];
    const o = p as Record<string, unknown>;
    if (typeof o.id !== "number" || typeof o.nome !== "string") return [];
    return [{ id: o.id, nome: o.nome, sala: texto(o.sala), origem: texto(o.origem) || o.nome, moderadora: o.moderadora === true }];
  });
}

function lerTranscricao(v: unknown): Transcricao {
  const t = transcricaoNova();
  if (!v || typeof v !== "object") return t;
  const o = v as Record<string, unknown>;
  const etapa = (ETAPAS_DA_REUNIAO as readonly unknown[]).includes(o.etapa) ? (o.etapa as EtapaDaReuniao) : "rodada";
  const falas = Array.isArray(o.falas)
    ? o.falas.flatMap((f) => (f && typeof f === "object" && typeof (f as Fala).texto === "string" ? [{ rodada: numero((f as Fala).rodada) || 1, quem: numero((f as Fala).quem), nome: texto((f as Fala).nome), texto: (f as Fala).texto, custo: numero((f as Fala).custo) }] : []))
    : [];
  const consideracoes = Array.isArray(o.consideracoes)
    ? o.consideracoes.flatMap((c) => (c && typeof c === "object" && typeof (c as Consideracao).texto === "string" ? [{ depoisDaRodada: numero((c as Consideracao).depoisDaRodada), texto: (c as Consideracao).texto }] : []))
    : [];
  let fechamento: Fechamento | null = null;
  if (o.fechamento && typeof o.fechamento === "object") {
    const f = o.fechamento as Record<string, unknown>;
    fechamento = {
      resumo: texto(f.resumo),
      conclusao: texto(f.conclusao),
      acoes: Array.isArray(f.acoes) ? f.acoes.flatMap((a) => (a && typeof a === "object" ? [{ responsavel: texto((a as Acao).responsavel), texto: texto((a as Acao).texto) }] : [])).filter((a) => a.texto) : [],
      custo: numero(f.custo),
    };
  }
  const contextos: Record<string, string> = {};
  if (o.contextos && typeof o.contextos === "object") for (const [k, v] of Object.entries(o.contextos)) if (typeof v === "string") contextos[k] = v;
  return { etapa, rodada: Math.max(1, numero(o.rodada) || 1), falas, consideracoes, fechamento, parecer: typeof o.parecer === "string" ? o.parecer : null, contextos, tetoAceito: typeof o.tetoAceito === "number" ? o.tetoAceito : null };
}

export function lerReuniao(l: Record<string, unknown>): Reuniao | null {
  if (typeof l.id !== "number") return null;
  const transcricao = lerTranscricao(l.transcricao);
  return {
    id: l.id,
    pauta: texto(l.pauta),
    participantes: lerParticipantes(l.participantes),
    transcricao,
    conclusao: typeof l.conclusao === "string" ? l.conclusao : null,
    status: (ETAPAS_DA_REUNIAO as readonly unknown[]).includes(l.status) ? (l.status as EtapaDaReuniao) : transcricao.etapa,
    custo: numero(typeof l.custo_usd === "string" ? Number(l.custo_usd) : l.custo_usd),
    criadaEm: texto(l.criada_em),
  };
}

/** Texto do registro de decisão que vai para cerebro_registros quando você aprova. */
export function textoDaDecisao(r: Reuniao, conclusao: string): string {
  const nomes = r.participantes.map((p) => p.nome).join(", ");
  return `Reunião "${r.pauta.slice(0, 120)}": ${conclusao} Participantes: ${nomes}.`;
}

/** O participante responsável por uma ação, pelo nome (sem diferença de maiúscula e acento). */
export function responsavelDa(acao: Acao, ps: Participante[]): Participante | null {
  const n = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
  return ps.find((p) => n(p.nome) === n(acao.responsavel)) ?? ps.find((p) => p.moderadora) ?? null;
}
