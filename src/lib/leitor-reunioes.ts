/**
 * Leitor de Reuniões (zona dos líderes da sala Clientes e Retenção). Só mostra; não grava nada.
 * Lê as linhas de origem "Leitor de Reuniões" no Cérebro:
 *
 * - "Rodada automática: Leitor de Reuniões …": a mais recente dá o status do boneco. Verde se rodou
 *   hoje (São Paulo); vermelho se a linha disser "Tactiq sem acesso"; senão, cinza "aguardando".
 * - "Saúde Reunião: [cliente] — VERDE|AMARELO|VERMELHO — [motivo]": cada uma é uma reunião lida
 *   (e entra na barrinha de humor do cliente, junto com o WhatsApp).
 * - "Pendência de reunião: [cliente] — [o que fazer] — prazo …": as pendências abertas.
 * - Linhas que dizem "não identificada": reuniões que o Leitor não ligou a nenhum cliente.
 */
import { lerLinhaDeSaude, type CorDoWhatsApp } from "./leitor-whatsapp.ts";
import { normalizarOrigem } from "./origem.ts";

export const LEITOR_DE_REUNIOES = "Leitor de Reuniões";
export const PREFIXO_SAUDE_REUNIAO = "Saúde Reunião:";
export const PREFIXO_RODADA_DE_REUNIOES = "Rodada automática: Leitor de Reuniões";
export const PREFIXO_PENDENCIA_DE_REUNIAO = "Pendência de reunião:";
/** Até quantos dias para trás a ficha mostra reuniões, pendências e não identificadas. */
export const DIAS_NA_FICHA = 30;

export type EstadoDoLeitorDeReunioes = "verde" | "aguardando" | "vermelho";
export interface LeitorDeReunioes {
  estado: EstadoDoLeitorDeReunioes;
  /** "31/12 09:48" da última rodada, ou null se nunca rodou. */
  rodadaEm: string | null;
  /** O resumo da última rodada (o texto depois do nome), ou null. */
  rodadaResumo: string | null;
  reunioes: { cliente: string; cor: CorDoWhatsApp; motivo: string; quando: string }[];
  pendencias: { cliente: string; tarefa: string; prazo: string | null; quando: string }[];
  naoIdentificadas: { texto: string; quando: string }[];
}

const comeca = (texto: string, prefixo: string) => normalizarOrigem(texto.trim()).startsWith(normalizarOrigem(prefixo));
const data = (v: string) => {
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
};

/** "Saúde Reunião: Cliente — VERMELHO — motivo" → { cliente, cor, motivo }; null fora do formato. */
export function lerLinhaDeReuniao(texto: string) {
  if (!comeca(texto, PREFIXO_SAUDE_REUNIAO)) return null;
  return lerLinhaDeSaude(`Saúde WhatsApp:${texto.slice(texto.indexOf(":") + 1)}`);
}

/** "Pendência de reunião: Cliente — tarefa — prazo X" → partes; null fora do formato. */
export function lerPendencia(texto: string): { cliente: string; tarefa: string; prazo: string | null } | null {
  if (!comeca(texto, PREFIXO_PENDENCIA_DE_REUNIAO)) return null;
  const partes = texto.slice(texto.indexOf(":") + 1).split(/\s+[—–]\s+/).map((p) => p.trim()).filter(Boolean);
  if (partes.length < 2) return null;
  const ultima = partes.at(-1)!;
  const temPrazo = partes.length >= 3 && /^prazo\b/i.test(ultima);
  return { cliente: partes[0]!, tarefa: (temPrazo ? partes.slice(1, -1) : partes.slice(1)).join(" — "), prazo: temPrazo ? ultima.replace(/^prazo\s*:?\s*/i, "") || null : null };
}

export function montarLeitorDeReunioes(e: {
  registros: readonly { origem: string; texto: string; created_at: string }[];
  agora: Date;
  diaIso: (d: Date) => string;
  formatarCurto: (d: Date) => string;
}): LeitorDeReunioes {
  const alvo = normalizarOrigem(LEITOR_DE_REUNIOES);
  const corte = e.agora.getTime() - DIAS_NA_FICHA * 86_400_000;
  const linhas = e.registros
    .filter((r) => normalizarOrigem(r.origem) === alvo)
    .flatMap((r) => {
      const d = data(r.created_at);
      return d ? [{ d, texto: r.texto.trim() }] : [];
    })
    .sort((a, b) => b.d.getTime() - a.d.getTime());
  const rodada = linhas.find((l) => comeca(l.texto, PREFIXO_RODADA_DE_REUNIOES)) ?? null;
  const estado: EstadoDoLeitorDeReunioes = !rodada ? "aguardando" : /tactiq\s+sem\s+acesso/.test(normalizarOrigem(rodada.texto)) ? "vermelho" : e.diaIso(rodada.d) === e.diaIso(e.agora) ? "verde" : "aguardando";
  const recentes = linhas.filter((l) => l.d.getTime() >= corte);
  const vistas = new Set<string>();
  const unica = (k: string) => (vistas.has(k) ? false : (vistas.add(k), true));
  const reunioes: LeitorDeReunioes["reunioes"] = [];
  const pendencias: LeitorDeReunioes["pendencias"] = [];
  const naoIdentificadas: LeitorDeReunioes["naoIdentificadas"] = [];
  for (const l of recentes) {
    if (comeca(l.texto, PREFIXO_RODADA_DE_REUNIOES)) continue;
    const quando = e.formatarCurto(l.d);
    const s = lerLinhaDeReuniao(l.texto);
    if (s) {
      if (unica(`s:${normalizarOrigem(l.texto)}`)) reunioes.push({ ...s, quando });
      continue;
    }
    const p = lerPendencia(l.texto);
    if (p) {
      if (unica(`p:${normalizarOrigem(p.cliente)}|${normalizarOrigem(p.tarefa)}`)) pendencias.push({ ...p, quando });
      continue;
    }
    if (/n[aã]o identificad/i.test(l.texto) && unica(`n:${normalizarOrigem(l.texto)}`)) naoIdentificadas.push({ texto: l.texto, quando });
  }
  const resumo = rodada ? rodada.texto.slice(PREFIXO_RODADA_DE_REUNIOES.length).replace(/^[\s:—–-]+/, "").trim() || null : null;
  return { estado, rodadaEm: rodada ? e.formatarCurto(rodada.d) : null, rodadaResumo: resumo, reunioes, pendencias, naoIdentificadas };
}
