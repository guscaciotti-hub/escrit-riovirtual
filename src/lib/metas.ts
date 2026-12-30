/**
 * Metas das salas (cerebro_metas): cada uma diz a sala, o indicador, o valor
 * e se é mínima ou máxima. A mensalidade ativa pode subir um tanto por mês a
 * partir de uma data, até um teto. O "recebido no mês" sem valor (0) tem como
 * meta a própria mensalidade ativa.
 */

import { formatarDinheiro, formatarInteiro } from "./formato.ts";

export type Sentido = "minimo" | "maximo";
export type Periodo = "dia" | "semana" | "mes";

export interface Meta {
  id: number;
  sala: string;
  indicador: string;
  valorMeta: number;
  sentido: Sentido;
  periodo: Periodo;
  ativa: boolean;
  subidaMensal: number | null;
  /** "2027-01-01" */
  inicio: string | null;
  teto: number | null;
}

/** Os indicadores que o site sabe medir, com o nome que aparece na placa. */
export const INDICADORES: Record<string, { nome: string; dinheiro: boolean }> = {
  perda_saidas_mes: { nome: "perda por saídas no mês", dinheiro: true },
  clientes_ativos: { nome: "clientes ativos", dinheiro: false },
  propostas_semana: { nome: "propostas na semana", dinheiro: false },
  fechados_mes: { nome: "fechados no mês", dinheiro: false },
  mensalidade_ativa: { nome: "mensalidade ativa", dinheiro: true },
  recebido_mes: { nome: "recebido no mês", dinheiro: true },
  frentes_em_teste: { nome: "frentes em teste", dinheiro: false },
  // metas do dia dos agentes da Aquisição (o real é o feito de hoje)
  meta_dia_workana: { nome: "propostas do Workana no dia", dinheiro: false },
  meta_dia_99freela: { nome: "propostas do Agente 99 Freela no dia", dinheiro: false },
  meta_dia_linkedin: { nome: "convites do Agente LinkedIn Parceiros no dia", dinheiro: false },
  meta_dia_instagram: { nome: "abordagens do Agente Muse Instagram no dia", dinheiro: false },
};

const numero = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Uma linha de cerebro_metas, conferida; null se não serve. */
export function lerMeta(l: Record<string, unknown>): Meta | null {
  const valor = numero(l.valor_meta);
  if (typeof l.id !== "number" || typeof l.sala !== "string" || typeof l.indicador !== "string" || valor === null) return null;
  if (l.sentido !== "minimo" && l.sentido !== "maximo") return null;
  return {
    id: l.id,
    sala: l.sala,
    indicador: l.indicador,
    valorMeta: valor,
    sentido: l.sentido,
    periodo: l.periodo === "dia" ? "dia" : l.periodo === "semana" ? "semana" : "mes",
    ativa: l.ativa !== false,
    subidaMensal: numero(l.subida_mensal),
    inicio: typeof l.inicio === "string" && /^\d{4}-\d{2}/.test(l.inicio) ? l.inicio.slice(0, 10) : null,
    teto: numero(l.teto),
  };
}

/** Meses inteiros de `inicio` até o mês de `ano/mes` (0 no próprio mês; negativo antes). */
function mesesDesde(inicio: string, ano: number, mes: number): number {
  const [a, m] = inicio.split("-").map(Number) as [number, number];
  return (ano - a) * 12 + (mes - m);
}

/** O valor da meta neste mês: com subida, começa em valorMeta no mês de início e sobe até o teto. */
export function valorNoMes(meta: Meta, ano: number, mes: number): number {
  if (!meta.subidaMensal || !meta.inicio) return meta.valorMeta;
  const n = Math.max(0, mesesDesde(meta.inicio, ano, mes));
  const valor = meta.valorMeta + n * meta.subidaMensal;
  return meta.teto !== null ? Math.min(valor, meta.teto) : valor;
}

/** Quanto o real está fora da meta, de 0 (dentro) a 1+ (0,25 = 25% fora). */
export function foraDaMeta(real: number, alvo: number, sentido: Sentido): number {
  if (sentido === "minimo") return real >= alvo ? 0 : alvo <= 0 ? 0 : (alvo - real) / alvo;
  if (real <= alvo) return 0;
  return alvo <= 0 ? 1 : (real - alvo) / alvo;
}

/** Os números de hoje que as metas medem. null: não deu para ler. */
export type ValoresDasMetas = Partial<Record<keyof typeof INDICADORES, number | null>>;

export interface MetaMedida {
  meta: Meta;
  nome: string;
  real: number | null;
  /** O alvo deste mês (com a subida aplicada, ou a mensalidade, no recebido). */
  alvo: number;
  /** 0 dentro; senão, a fração fora. null quando não deu para ler o real. */
  fora: number | null;
  textoReal: string;
  textoAlvo: string;
}

export function medirMeta(meta: Meta, valores: ValoresDasMetas, ano: number, mes: number): MetaMedida {
  const info = INDICADORES[meta.indicador] ?? (meta.indicador.startsWith("teto_gasto:") ? { nome: "teto de gasto no mês (projeção)", dinheiro: true } : { nome: meta.indicador, dinheiro: false });
  const real = valores[meta.indicador] ?? null;
  const alvo = meta.indicador === "recebido_mes" && meta.valorMeta <= 0 ? (valores.mensalidade_ativa ?? 0) : valorNoMes(meta, ano, mes);
  const f = (n: number) => (info.dinheiro ? formatarDinheiro(n) : formatarInteiro(n));
  return {
    meta,
    nome: info.nome,
    real,
    alvo,
    fora: real === null ? null : foraDaMeta(real, alvo, meta.sentido),
    textoReal: real === null ? "—" : f(real),
    textoAlvo: `${meta.sentido === "maximo" ? "máx. " : ""}${f(alvo)}`,
  };
}

/** "mensalidade ativa: mínimo R$ 20.000,00 por mês (sobe R$ 1.500,00 por mês até R$ 35.000,00)". */
export function textoDaMeta(m: MetaMedida): string {
  const { meta } = m;
  const dinheiro = INDICADORES[meta.indicador]?.dinheiro ?? meta.indicador.startsWith("teto_gasto:");
  const f = (n: number) => (dinheiro ? formatarDinheiro(n) : formatarInteiro(n));
  const alvo = meta.indicador === "recebido_mes" && meta.valorMeta <= 0 ? "a mensalidade ativa" : f(m.alvo);
  const subida = meta.subidaMensal && meta.inicio ? ` (sobe ${f(meta.subidaMensal)} por mês${meta.teto !== null ? ` até ${f(meta.teto)}` : ""})` : "";
  return `Meta de ${m.nome}: ${meta.sentido === "minimo" ? "no mínimo" : "no máximo"} ${alvo}${subida}.`;
}
