/**
 * Vigia de Gasto (sala Retenção): calculado ao vivo com o que o painel de
 * tráfego já sincroniza no banco. Só mostra; não trava nada.
 *
 * - Contas Meta ativas e o gasto diário de cada uma (uma linha por conta e dia).
 * - Saldo pré-pago: o texto "Saldo disponível (R$ 753,48 BRL)" que a Meta
 *   devolve no lugar do cartão. Conta com cartão não é pré-paga.
 * - Teto mensal: uma meta da sala Retenção com o indicador "teto_gasto:<id da conta Meta>",
 *   editável na aba Metas.
 *
 * Por conta: vermelho "Estourando teto" (projeção do mês passa do teto, ou o
 * gasto de ontem passou de 1,5x a média dos 7 dias anteriores); amarelo
 * "Saldo acabando" (saldo pré-pago para menos de 3 dias no ritmo dos últimos
 * 7 dias); cinza "Sem teto definido"; verde: tudo dentro.
 */

import { normalizarOrigem } from "./origem.ts";

export const VIGIA_DE_GASTO = "Vigia de Gasto";
export const PREFIXO_TETO = "teto_gasto:";
export const PICO_SOBRE_A_MEDIA = 1.5;
export const DIAS_DE_SALDO_MINIMOS = 3;
export const HORAS_ATE_DESATUALIZAR = 24;

export type CorDoVigia = "vermelho" | "amarelo" | "cinza" | "verde";
export const NOME_DA_COR_DO_VIGIA: Record<CorDoVigia, string> = { vermelho: "Estourando teto", amarelo: "Saldo acabando", cinza: "Sem teto definido", verde: "Dentro" };

export interface ContaNoVigia {
  /** id da conta Meta (o mesmo do indicador do teto). */
  conta: string;
  /** id da conta no painel de tráfego (accounts.id). */
  contaId: string;
  nome: string;
  cor: CorDoVigia;
  /** Por que está na cor (vazio no verde). */
  motivos: string[];
  gastoMes: number;
  projecao: number;
  teto: number | null;
  /** Gasto de ontem e a média diária dos 7 dias antes de ontem. */
  ontem: number;
  mediaAnterior: number;
  /** Média diária dos últimos 7 dias (até ontem). */
  ritmo7: number;
  /** null: conta com cartão (não pré-paga) ou saldo não informado. */
  saldo: number | null;
  /** Dias que o saldo dura no ritmo de 7 dias; null sem saldo pré-pago ou sem gasto. */
  diasDeSaldo: number | null;
}

export interface VigiaDeGasto {
  contas: ContaNoVigia[];
  porCor: Record<CorDoVigia, number>;
  /** "30/12 07:00" (São Paulo), ou null se nunca sincronizou. */
  ultimaSincronizacao: string | null;
  desatualizado: boolean;
  /** Até que dia há gasto sincronizado ("29/12"), ou null. */
  dadosAte: string | null;
}

export const ehVigiaDeGasto = (b: { sala: string; nome: string }) => b.sala === "Retenção" && normalizarOrigem(b.nome) === normalizarOrigem(VIGIA_DE_GASTO);

const numero = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** "Saldo disponível (R$753,48 BRL)" → 753.48; null em conta com cartão. */
export function saldoPrePago(rotulo: unknown): number | null {
  if (typeof rotulo !== "string") return null;
  const m = /saldo dispon[ií]vel\s*\(\s*R\$\s*([\d.]+(?:,\d+)?)/i.exec(rotulo);
  if (!m) return null;
  const n = Number(m[1]!.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export interface EntradaDoVigia {
  contas: Record<string, unknown>[];
  /** Linhas de gasto diário: account_id, date, spend. */
  gastos: Record<string, unknown>[];
  /** Fim da última sincronização do painel, se houver. */
  sincronizadoEm: unknown;
  nomesDeClientes: Map<string, string>;
  /** Teto por id da conta Meta. */
  tetos: Map<string, number>;
  /** "2026-12-30" em São Paulo. */
  hojeIso: string;
  agora: Date;
  formatarDataHora: (d: Date) => string;
}

/** A data inicial para ler o gasto: o dia 1 do mês ou 9 dias atrás, o que vier antes. */
export function desdeQuandoLerGastos(hojeIso: string): string {
  const inicioDoMes = `${hojeIso.slice(0, 8)}01`;
  const noveAtras = somarDias(hojeIso, -9);
  return noveAtras < inicioDoMes ? noveAtras : inicioDoMes;
}

export function montarVigia(e: EntradaDoVigia): VigiaDeGasto {
  const ontemIso = somarDias(e.hojeIso, -1);
  const inicioDoMes = `${e.hojeIso.slice(0, 8)}01`;
  const [ano, mes] = e.hojeIso.split("-").map(Number) as [number, number];
  const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  // dias que ainda vão gastar: de hoje até o último dia do mês
  const diasRestantes = diasNoMes - Number(e.hojeIso.slice(8, 10)) + 1;
  const porConta = new Map<string, Map<string, number>>();
  let dadosAte: string | null = null;
  for (const g of e.gastos) {
    const id = typeof g.account_id === "string" ? g.account_id : null;
    const dia = typeof g.date === "string" ? g.date.slice(0, 10) : null;
    const v = numero(g.spend) ?? 0;
    if (!id || !dia || dia >= e.hojeIso) continue;
    const m = porConta.get(id) ?? new Map<string, number>();
    m.set(dia, (m.get(dia) ?? 0) + v);
    porConta.set(id, m);
    if (!dadosAte || dia > dadosAte) dadosAte = dia;
  }
  const soma = (m: Map<string, number> | undefined, de: string, ate: string) => {
    let s = 0;
    for (const [d, v] of m ?? []) if (d >= de && d <= ate) s += v;
    return s;
  };
  let ultimoSync: Date | null = null;
  const lerData = (v: unknown) => {
    const d = typeof v === "string" ? new Date(v) : null;
    return d && Number.isFinite(d.getTime()) ? d : null;
  };
  const doRun = lerData(e.sincronizadoEm);
  if (doRun) ultimoSync = doRun;
  const contas: ContaNoVigia[] = [];
  for (const c of e.contas) {
    if (typeof c.id !== "string") continue;
    const dasContas = lerData(c.last_sync);
    if (!doRun && dasContas && (!ultimoSync || dasContas > ultimoSync)) ultimoSync = dasContas;
    const conta = typeof c.meta_account_id === "string" ? c.meta_account_id : c.id;
    const nomeCliente = typeof c.cliente_id === "string" ? e.nomesDeClientes.get(c.cliente_id) : undefined;
    const nome = nomeCliente ?? (typeof c.nome === "string" && c.nome.trim() ? c.nome.trim() : `Conta ${conta}`);
    const dias = porConta.get(c.id);
    const gastoMes = soma(dias, inicioDoMes, ontemIso);
    const ritmo7 = soma(dias, somarDias(e.hojeIso, -7), ontemIso) / 7;
    const ontem = soma(dias, ontemIso, ontemIso);
    const mediaAnterior = soma(dias, somarDias(e.hojeIso, -8), somarDias(e.hojeIso, -2)) / 7;
    const projecao = gastoMes + ritmo7 * diasRestantes;
    const teto = e.tetos.get(conta) ?? null;
    const saldo = saldoPrePago(c.card_label);
    const diasDeSaldo = saldo !== null && ritmo7 > 0 ? saldo / ritmo7 : null;
    const motivos: string[] = [];
    let cor: CorDoVigia = "verde";
    if (teto !== null && projecao > teto) motivos.push(`projeção do mês passa do teto`);
    if (mediaAnterior > 0 && ontem > PICO_SOBRE_A_MEDIA * mediaAnterior) motivos.push(`ontem gastou ${(ontem / mediaAnterior).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x a média dos 7 dias anteriores`);
    if (motivos.length) cor = "vermelho";
    if (diasDeSaldo !== null && diasDeSaldo < DIAS_DE_SALDO_MINIMOS) {
      motivos.push(`saldo pré-pago para ${diasDeSaldo < 1 ? "menos de 1 dia" : `${diasDeSaldo.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`}`);
      if (cor === "verde") cor = "amarelo";
    }
    if (teto === null) {
      motivos.push("sem teto definido");
      if (cor === "verde") cor = "cinza";
    }
    contas.push({ conta, contaId: c.id, nome, cor, motivos, gastoMes, projecao, teto, ontem, mediaAnterior, ritmo7, saldo, diasDeSaldo });
  }
  const ordem: CorDoVigia[] = ["vermelho", "amarelo", "cinza", "verde"];
  contas.sort((a, b) => ordem.indexOf(a.cor) - ordem.indexOf(b.cor) || b.projecao - a.projecao);
  const porCor = { vermelho: 0, amarelo: 0, cinza: 0, verde: 0 };
  for (const c of contas) porCor[c.cor]++;
  return {
    contas,
    porCor,
    ultimaSincronizacao: ultimoSync ? e.formatarDataHora(ultimoSync) : null,
    desatualizado: !ultimoSync || e.agora.getTime() - ultimoSync.getTime() > HORAS_ATE_DESATUALIZAR * 3_600_000,
    dadosAte: dadosAte ? diaCurto(dadosAte) : null,
  };
}
