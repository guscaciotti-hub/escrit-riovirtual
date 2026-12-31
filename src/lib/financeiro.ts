/**
 * Placa de saúde financeira da sala Financeiro, lida das tabelas do painel
 * (faturas e despesas), organizada como o painel: pelo mês de referência.
 * Só leitura; nada é gravado.
 *
 * - Mês aberto: o mes_referencia mais recente que existe em faturas.
 * - Recebido: status "recebido" no mês aberto.
 * - Enviadas a receber: "pendente" e emitida = true; a enviar: "pendente" e
 *   emitida = false (do mês aberto).
 * - Fechado: a soma das recebidas do mes_referencia anterior.
 * - Vencidas: status "pendente" e vencimento antes de hoje.
 * - Despesas do mês: as ativas (as parceladas só nos meses das parcelas);
 *   paga quando pago_meses traz o mês ("2026-12").
 * - Saúde: verde se o total do mês (recebido + enviadas + a enviar) ≥ despesas previstas × 1,2; amarela se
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
  /** O mês aberto: o mes_referencia mais recente das faturas ("2027-01"). */
  mes: string;
  /** status recebido no mês aberto */
  recebido: number;
  /** pendentes enviadas (emitida = true) do mês aberto */
  aReceber: number;
  /** pendentes ainda não enviadas (emitida = false) do mês aberto */
  aEnviar: number;
  /** recebido + a receber + a enviar */
  total: number;
  faturasAReceber: FaturaAReceber[];
  faturasAEnviar: FaturaAReceber[];
  /** O mês de referência anterior, fechado: a soma das recebidas dele. */
  fechadoAnterior: { mes: string; total: number } | null;
  /** Pendentes com vencimento antes de hoje (emitidas ou não). */
  vencidas: FaturaAReceber[];
  despesasPagas: number;
  despesasPrevistas: number;
  despesas: DespesaDoMes[];
  /** recebido + a receber + a enviar − despesas previstas (do mesmo mês) */
  resultado: number;
  /** total / despesas previstas; null sem despesas. */
  cobertura: number | null;
  cor: CorFinanceira;
  motivo: string;
  /** Leituras que falharam (o número delas fica de fora). */
  avisos: string[];
  /** A fatura do mês aberto de cada cliente (cliente_id), para os grupos da sala Clientes. Não vai para a tela. */
  porCliente?: Map<string, { valor: number; vencimento: string | null; estado: "recebida" | "enviada" | "a enviar"; vencida: boolean }>;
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

export function montarFinanceiro(e: { faturas: Record<string, unknown>[] | null; despesas: Record<string, unknown>[] | null; hojeIso: string }): FinanceiroDoMes {
  const avisos: string[] = [];
  if (!e.faturas) avisos.push("Não deu para ler as faturas.");
  if (!e.despesas) avisos.push("Não deu para ler as despesas.");
  const faturas = (e.faturas ?? []).map((f) => ({ f, ref: texto(f.mes_referencia).slice(0, 7), status: texto(f.status).toLowerCase() })).filter((x) => /^\d{4}-\d{2}$/.test(x.ref));
  // o mês aberto é o mes_referencia mais recente; o anterior, o mais recente antes dele
  const meses = [...new Set(faturas.map((x) => x.ref))].sort();
  const mes = meses.at(-1) ?? e.hojeIso.slice(0, 7);
  const mesAnterior = meses.filter((m) => m < mes).at(-1) ?? null;
  const doMes = faturas.filter((x) => x.ref === mes);

  const recebido = doMes.filter((x) => x.status === "recebido").reduce((s, x) => s + numero(x.f.valor), 0);
  const paraTela = (f: Record<string, unknown>): FaturaAReceber => {
    const vencimento = dia(f.vencimento);
    return { cliente: texto(f.cliente_nome) || "cliente sem nome", valor: numero(f.valor), vencimento, enviadaEm: dia(f.emitida_em), vencida: vencimento !== null && vencimento < e.hojeIso };
  };
  const porVencimento = (a: FaturaAReceber, b: FaturaAReceber) => (a.vencimento ?? "9999").localeCompare(b.vencimento ?? "9999");
  const pendentesDoMes = doMes.filter((x) => x.status === "pendente");
  const faturasAReceber = pendentesDoMes.filter((x) => x.f.emitida === true).map((x) => paraTela(x.f)).sort(porVencimento);
  const faturasAEnviar = pendentesDoMes.filter((x) => x.f.emitida !== true).map((x) => paraTela(x.f)).sort(porVencimento);
  // vencidas: qualquer pendente com vencimento antes de hoje (de qualquer mês)
  const vencidas = faturas.filter((x) => x.status === "pendente").map((x) => paraTela(x.f)).filter((f) => f.vencida).sort(porVencimento);
  const aReceber = faturasAReceber.reduce((s, f) => s + f.valor, 0);
  const aEnviar = faturasAEnviar.reduce((s, f) => s + f.valor, 0);
  const fechadoAnterior = mesAnterior ? { mes: mesAnterior, total: faturas.filter((x) => x.ref === mesAnterior && x.status === "recebido").reduce((s, x) => s + numero(x.f.valor), 0) } : null;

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

  const entra = recebido + aReceber + aEnviar;
  const cobertura = despesasPrevistas > 0 ? entra / despesasPrevistas : null;
  let cor: CorFinanceira;
  let motivo: string;
  if (cobertura !== null && cobertura < 1) {
    cor = "vermelho";
    motivo = "o total do mês não cobre as despesas previstas";
  } else if (vencidas.length) {
    cor = "amarelo";
    motivo = `${vencidas.length} ${vencidas.length === 1 ? "fatura vencida" : "faturas vencidas"}`;
  } else if (cobertura !== null && cobertura < 1.2) {
    cor = "amarelo";
    motivo = "o total do mês cobre as despesas previstas com menos de 20% de folga";
  } else {
    cor = "verde";
    motivo = cobertura === null ? "sem despesas previstas no mês" : "o total do mês cobre as despesas previstas com folga";
  }
  const porCliente: NonNullable<FinanceiroDoMes["porCliente"]> = new Map();
  for (const x of doMes) {
    const id = texto(x.f.cliente_id);
    if (!id || !["recebido", "pendente"].includes(x.status)) continue;
    const t = paraTela(x.f);
    const atual = porCliente.get(id);
    const estado = x.status === "recebido" ? ("recebida" as const) : x.f.emitida === true ? ("enviada" as const) : ("a enviar" as const);
    porCliente.set(id, atual ? { ...atual, valor: atual.valor + t.valor, vencida: atual.vencida || (estado !== "recebida" && t.vencida) } : { valor: t.valor, vencimento: t.vencimento, estado, vencida: estado !== "recebida" && t.vencida });
  }
  return { porCliente, mes, recebido, aReceber, aEnviar, total: entra, faturasAReceber, faturasAEnviar, vencidas, fechadoAnterior, despesasPagas, despesasPrevistas, despesas, resultado: entra - despesasPrevistas, cobertura, cor, motivo, avisos };
}

/** Lê faturas (dos últimos meses de referência) e despesas, só as colunas da placa. */
export async function lerFinanceiroDoMes(acesso: AcessoBanco, agora: Date): Promise<FinanceiroDoMes> {
  const hojeIso = dataIsoEmSaoPaulo(agora);
  const desde = somarMeses(hojeIso.slice(0, 7), -3);
  const [faturas, despesas] = await Promise.all([
    lerLinhas(acesso, "faturas", { select: "cliente_id,cliente_nome,valor,status,vencimento,emitida,emitida_em,mes_referencia", filtros: { mes_referencia: `gte.${desde}` }, order: "mes_referencia.desc", limit: 2000 }),
    lerLinhas(acesso, "despesas", { select: "nome,valor,ativo,dia_vencimento,pago_meses,parcela_inicio,parcelas_total", order: "dia_vencimento.asc", limit: 500 }),
  ]);
  return montarFinanceiro({ faturas: faturas.ok ? faturas.valor : null, despesas: despesas.ok ? despesas.valor : null, hojeIso });
}
