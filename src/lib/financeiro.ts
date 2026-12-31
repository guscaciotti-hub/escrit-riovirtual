/**
 * Placa de saúde financeira da sala Financeiro: o mês atual (São Paulo), lido
 * das tabelas do painel (faturas e despesas). Só leitura; nada é gravado.
 *
 * - Recebido: faturas com status "recebido" e recebido_em dentro do mês.
 * - A receber (enviadas): status "pendente" e emitida = true.
 * - Vencidas: status "pendente" e vencimento antes de hoje.
 * - Despesas do mês: as ativas (as parceladas só nos meses das parcelas);
 *   paga quando pago_meses traz o mês ("2026-12").
 * - Saúde: verde se recebido + a receber ≥ despesas previstas × 1,2; amarela se
 *   houver vencida ou se cobrir entre 1,0 e 1,2; vermelha se não cobrir.
 */
import { dataIsoEmSaoPaulo } from "./formato.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";

export type CorFinanceira = "verde" | "amarelo" | "vermelho";
export interface FaturaAReceber {
  cliente: string;
  valor: number;
  /** "2026-12-20" ou null */
  vencimento: string | null;
  /** emitida_em: "2026-12-05" ou null */
  enviadaEm: string | null;
  vencida: boolean;
}
export interface DespesaDoMes {
  nome: string;
  valor: number;
  /** "2026-12-04" */
  vencimento: string | null;
  paga: boolean;
}
export interface FinanceiroDoMes {
  /** "2026-12" */
  mes: string;
  recebido: number;
  aReceber: number;
  faturasAReceber: FaturaAReceber[];
  /** Pendentes com vencimento antes de hoje (emitidas ou não). */
  vencidas: FaturaAReceber[];
  despesasPagas: number;
  despesasPrevistas: number;
  despesas: DespesaDoMes[];
  /** recebido + a receber − despesas previstas */
  resultado: number;
  /** (recebido + a receber) / despesas previstas; null sem despesas. */
  cobertura: number | null;
  cor: CorFinanceira;
  motivo: string;
  /** Leituras que falharam (o número delas fica de fora). */
  avisos: string[];
}

const numero = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : 0);
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const dia = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const somarMeses = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

/** A despesa vale neste mês? Ativa e, se parcelada, dentro das parcelas. */
export function despesaNoMes(d: Record<string, unknown>, mes: string): boolean {
  if (d.ativo === false) return false;
  const inicio = texto(d.parcela_inicio).slice(0, 7);
  const total = numero(d.parcelas_total);
  if (/^\d{4}-\d{2}$/.test(inicio) && total > 0) return mes >= inicio && mes <= somarMeses(inicio, total - 1);
  return true;
}

export function montarFinanceiro(e: { recebidas: Record<string, unknown>[] | null; pendentes: Record<string, unknown>[] | null; despesas: Record<string, unknown>[] | null; hojeIso: string }): FinanceiroDoMes {
  const mes = e.hojeIso.slice(0, 7);
  const avisos: string[] = [];
  if (!e.recebidas) avisos.push("Não deu para ler as faturas recebidas.");
  if (!e.pendentes) avisos.push("Não deu para ler as faturas pendentes.");
  if (!e.despesas) avisos.push("Não deu para ler as despesas.");

  const recebido = (e.recebidas ?? []).filter((f) => texto(f.status).toLowerCase() === "recebido" && (dia(f.recebido_em) ?? "").slice(0, 7) === mes).reduce((s, f) => s + numero(f.valor), 0);
  const pendentes = (e.pendentes ?? []).filter((f) => texto(f.status).toLowerCase() === "pendente");
  const paraTela = (f: Record<string, unknown>): FaturaAReceber => {
    const vencimento = dia(f.vencimento);
    return { cliente: texto(f.cliente_nome) || "cliente sem nome", valor: numero(f.valor), vencimento, enviadaEm: dia(f.emitida_em), vencida: vencimento !== null && vencimento < e.hojeIso };
  };
  const porVencimento = (a: FaturaAReceber, b: FaturaAReceber) => (a.vencimento ?? "9999").localeCompare(b.vencimento ?? "9999");
  const faturasAReceber = pendentes.filter((f) => f.emitida === true).map(paraTela).sort(porVencimento);
  const vencidas = pendentes.map(paraTela).filter((f) => f.vencida).sort(porVencimento);
  const aReceber = faturasAReceber.reduce((s, f) => s + f.valor, 0);

  const [ano, m] = mes.split("-").map(Number) as [number, number];
  const ultimoDia = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  const despesas: DespesaDoMes[] = (e.despesas ?? [])
    .filter((d) => despesaNoMes(d, mes))
    .map((d) => {
      const dv = Math.round(numero(d.dia_vencimento));
      const pagos = Array.isArray(d.pago_meses) ? d.pago_meses.map((x) => String(x).slice(0, 7)) : [];
      return { nome: texto(d.nome) || "despesa sem nome", valor: numero(d.valor), vencimento: dv >= 1 ? `${mes}-${String(Math.min(dv, ultimoDia)).padStart(2, "0")}` : null, paga: pagos.includes(mes) };
    })
    .sort((a, b) => Number(a.paga) - Number(b.paga) || (a.vencimento ?? "99").localeCompare(b.vencimento ?? "99"));
  const despesasPrevistas = despesas.reduce((s, d) => s + d.valor, 0);
  const despesasPagas = despesas.filter((d) => d.paga).reduce((s, d) => s + d.valor, 0);

  const entra = recebido + aReceber;
  const cobertura = despesasPrevistas > 0 ? entra / despesasPrevistas : null;
  let cor: CorFinanceira;
  let motivo: string;
  if (cobertura !== null && cobertura < 1) {
    cor = "vermelho";
    motivo = "recebido + a receber não cobre as despesas previstas do mês";
  } else if (vencidas.length) {
    cor = "amarelo";
    motivo = `${vencidas.length} ${vencidas.length === 1 ? "fatura vencida" : "faturas vencidas"}`;
  } else if (cobertura !== null && cobertura < 1.2) {
    cor = "amarelo";
    motivo = "recebido + a receber cobre as despesas previstas com menos de 20% de folga";
  } else {
    cor = "verde";
    motivo = cobertura === null ? "sem despesas previstas no mês" : "recebido + a receber cobre as despesas previstas com folga";
  }
  return { mes, recebido, aReceber, faturasAReceber, vencidas, despesasPagas, despesasPrevistas, despesas, resultado: entra - despesasPrevistas, cobertura, cor, motivo, avisos };
}

/** Lê faturas (recebidas no mês e pendentes) e despesas, só as colunas da placa. */
export async function lerFinanceiroDoMes(acesso: AcessoBanco, agora: Date): Promise<FinanceiroDoMes> {
  const hojeIso = dataIsoEmSaoPaulo(agora);
  const inicio = `${hojeIso.slice(0, 7)}-01`;
  const [recebidas, pendentes, despesas] = await Promise.all([
    lerLinhas(acesso, "faturas", { select: "valor,status,recebido_em", filtros: { status: "eq.recebido", recebido_em: `gte.${inicio}` }, order: "recebido_em.asc", limit: 2000 }),
    lerLinhas(acesso, "faturas", { select: "cliente_nome,valor,status,vencimento,emitida,emitida_em", filtros: { status: "eq.pendente" }, order: "vencimento.asc", limit: 2000 }),
    lerLinhas(acesso, "despesas", { select: "nome,valor,ativo,dia_vencimento,pago_meses,parcela_inicio,parcelas_total", order: "dia_vencimento.asc", limit: 500 }),
  ]);
  return montarFinanceiro({ recebidas: recebidas.ok ? recebidas.valor : null, pendentes: pendentes.ok ? pendentes.valor : null, despesas: despesas.ok ? despesas.valor : null, hojeIso });
}
