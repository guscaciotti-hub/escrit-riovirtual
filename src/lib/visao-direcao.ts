/**
 * A "Visão da Direção": a linha mais recente de cerebro_registros com origem
 * "Direção" que começa com "Visão da Direção". Só leitura (vem da leitura de
 * registros que o escritório já faz).
 *
 * Formato: "Visão da Direção dd/mm: HUMOR VERDE|AMARELO|VERMELHO — frase |
 * Aquisição: V/A/R motivo | Retenção: V/A/R motivo | Financeiro: V/A/R motivo |
 * Operação: V/A/R motivo | Insight: ... | Alerta: ..."
 */
import { normalizarOrigem } from "./origem.ts";

export type CorDaVisao = "verde" | "amarelo" | "vermelho";
export const AREAS_DA_VISAO = ["Aquisição", "Retenção", "Financeiro", "Operação"] as const;
export type AreaDaVisao = (typeof AREAS_DA_VISAO)[number];
export interface VisaoDaDirecao {
  /** "31/12" (do texto; senão, do dia em que foi gravada) */
  data: string;
  humor: CorDaVisao | null;
  frase: string;
  areas: { area: AreaDaVisao; cor: CorDaVisao | null; motivo: string }[];
  insight: string | null;
  alerta: string | null;
  /** A visão é de antes de ontem. */
  desatualizada: boolean;
}

const PREFIXO = /^vis[aã]o da dire[cç][aã]o\b/i;
const SEPARADOR = /\s+[—–-]\s+/;

/** "VERDE", "V", "amarela"… → cor; senão null. */
export function corDaVisao(t: string): CorDaVisao | null {
  const n = normalizarOrigem(t).replace(/[^a-z]/g, "");
  if (/^(v|verde)$/.test(n)) return "verde";
  if (/^(a|amarel[oa])$/.test(n)) return "amarelo";
  if (/^(r|vermelh[oa])$/.test(n)) return "vermelho";
  return null;
}

/** Uma área "A — motivo" ou "A motivo": a cor e o resto. */
function lerArea(resto: string): { cor: CorDaVisao | null; motivo: string } {
  const m = /^\s*(verde|amarel[oa]|vermelh[oa]|[VAR])\b\s*(?:[—–:-]\s*)?(.*)$/i.exec(resto);
  if (!m) return { cor: null, motivo: resto.trim() };
  return { cor: corDaVisao(m[1]!), motivo: m[2]!.trim() };
}

export function lerVisaoDaDirecao(texto: string, gravadaEm: Date, hojeIso: string, diaIso: (d: Date) => string): VisaoDaDirecao | null {
  if (!PREFIXO.test(texto.trim())) return null;
  const doisPontos = texto.indexOf(":");
  const cabeca = doisPontos >= 0 ? texto.slice(0, doisPontos) : texto;
  const corpo = doisPontos >= 0 ? texto.slice(doisPontos + 1) : "";
  const partes = corpo.split(/\s*\|\s*/).map((p) => p.trim());
  const primeira = partes.shift() ?? "";
  // "HUMOR AMARELO — frase"
  const h = /^humor\s+(\S+)\s*(?:[—–-]\s*)?(.*)$/i.exec(primeira);
  const humor = h ? corDaVisao(h[1]!) : null;
  const frase = (h ? h[2]! : primeira).trim();
  const areas = AREAS_DA_VISAO.map((area) => {
    const p = partes.find((x) => normalizarOrigem(x).startsWith(`${normalizarOrigem(area)}:`) || (area === "Operação" && /^opera[cç][aã]o\b/i.test(x)));
    return { area, ...(p ? lerArea(p.slice(p.indexOf(":") + 1)) : { cor: null, motivo: "" }) };
  });
  const campo = (nome: string) => {
    const p = partes.find((x) => normalizarOrigem(x).startsWith(`${nome}:`));
    return p ? p.slice(p.indexOf(":") + 1).trim() || null : null;
  };
  // a data: "dd/mm" do cabeçalho, no ano em que foi gravada (virada de ano: dezembro gravado em janeiro)
  const gravadaIso = diaIso(gravadaEm);
  const dm = /(\d{1,2})\/(\d{1,2})/.exec(cabeca);
  let dataIso = gravadaIso;
  if (dm) {
    const ano = Number(gravadaIso.slice(0, 4));
    const mes = Number(dm[2]);
    const dia = Number(dm[1]);
    const a = mes > Number(gravadaIso.slice(5, 7)) + 1 ? ano - 1 : ano;
    dataIso = `${a}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  const ontem = (() => {
    const d = new Date(`${hojeIso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  })();
  return {
    data: `${dataIso.slice(8, 10)}/${dataIso.slice(5, 7)}`,
    humor,
    frase,
    areas,
    insight: campo("insight"),
    alerta: campo("alerta"),
    desatualizada: dataIso < ontem,
  };
}

/** A mais recente entre os registros (origem "Direção", texto "Visão da Direção…"); null se nenhuma. */
export function visaoMaisRecente(registros: readonly { origem: string; texto: string; created_at: string }[], hojeIso: string, diaIso: (d: Date) => string): VisaoDaDirecao | null {
  const alvo = normalizarOrigem("Direção");
  const linhas = registros.filter((r) => normalizarOrigem(r.origem) === alvo && PREFIXO.test(r.texto.trim())).sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const r of linhas) {
    const v = lerVisaoDaDirecao(r.texto, new Date(r.created_at), hojeIso, diaIso);
    if (v) return v;
  }
  return null;
}
