/**
 * A bolinha de status da conexão do Leitor de WhatsApp, pela tabela whatsapp_status
 * (uma linha, gravada pelo serviço que mantém o WhatsApp conectado). Só leitura.
 *
 * - vermelho: conectado = false, ou o último sinal tem mais de 10 minutos (ou nunca veio);
 * - amarelo: conectado, mas a última mensagem tem mais de 3 horas, entre 8h e 20h (São Paulo);
 *   também quando o sinal tem entre 5 e 10 minutos (nem verde, nem caiu);
 * - verde: conectado e o último sinal tem menos de 5 minutos.
 */
import { formatarHora } from "./formato.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";

export type CorDaConexao = "verde" | "amarelo" | "vermelho";
export interface StatusDaConexao {
  cor: CorDaConexao;
  /** Só no vermelho: a hora em que caiu ("09:29"). */
  caiuAs: string | null;
  /** O texto de uma linha ao passar o mouse. */
  titulo: string;
}
/** O que a tela recebe: o status, ou null se a tabela não pôde ser lida ou está vazia. */
export type LeituraDoStatus = StatusDaConexao | null;

export const MINUTOS_DO_SINAL_VERDE = 5;
export const MINUTOS_ATE_CAIR = 10;
export const HORAS_SEM_MENSAGEM = 3;

const data = (v: unknown): Date | null => {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const horaEmSaoPaulo = (d: Date) => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(d));

export function statusDaConexao(linha: Record<string, unknown>, agora: Date): StatusDaConexao {
  const conectado = linha.conectado === true;
  const sinal = data(linha.ultimo_sinal);
  const desde = data(linha.conectado_desde);
  const ultimaMsg = data(linha.ultima_mensagem_em);
  const atualizado = data(linha.atualizado_em);
  const motivo = typeof linha.motivo_desconexao === "string" ? linha.motivo_desconexao.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  const minutosDoSinal = sinal ? (agora.getTime() - sinal.getTime()) / 60_000 : Infinity;

  if (!conectado || minutosDoSinal > MINUTOS_ATE_CAIR) {
    // desconectado: a hora em que a linha mudou; sinal parado: a hora do último sinal
    const quando = !conectado ? (atualizado ?? sinal) : sinal;
    const caiuAs = quando ? formatarHora(quando) : null;
    const titulo = [caiuAs ? `caiu às ${caiuAs}` : "desconectado", motivo || null].filter(Boolean).join(" · ");
    return { cor: "vermelho", caiuAs: caiuAs ?? "—", titulo };
  }
  const titulo = `conectado desde ${desde ? formatarHora(desde) : "—"} · última msg ${ultimaMsg ? formatarHora(ultimaMsg) : "—"}`;
  const hora = horaEmSaoPaulo(agora);
  const semMensagem = !ultimaMsg || agora.getTime() - ultimaMsg.getTime() > HORAS_SEM_MENSAGEM * 3_600_000;
  if ((semMensagem && hora >= 8 && hora < 20) || minutosDoSinal >= MINUTOS_DO_SINAL_VERDE) return { cor: "amarelo", caiuAs: null, titulo };
  return { cor: "verde", caiuAs: null, titulo };
}

/** Lê a linha de whatsapp_status (só as colunas da bolinha) e monta o status; null se não deu ou não há linha. */
export async function lerStatusDaConexao(acesso: AcessoBanco, agora: Date): Promise<LeituraDoStatus> {
  const r = await lerLinhas(acesso, "whatsapp_status", { select: "conectado,conectado_desde,ultimo_sinal,ultima_mensagem_em,motivo_desconexao,atualizado_em", order: "atualizado_em.desc", limit: 1 });
  if (!r.ok || !r.valor[0]) return null;
  return statusDaConexao(r.valor[0], agora);
}
