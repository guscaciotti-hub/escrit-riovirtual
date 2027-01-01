/**
 * Vigia de Gasto (sala Retenção): calculado ao vivo com o que o painel de
 * tráfego já sincroniza no banco. Só mostra; não trava nada.
 *
 * - Contas Meta ativas e o gasto diário de cada uma (uma linha por conta e dia).
 * - Saldo pré-pago: o texto "Saldo disponível (R$ 753,48 BRL)" que a Meta
 *   devolve no lugar do cartão. Conta com cartão não é pré-paga.
 * - Teto mensal: o cadastro do painel (tabela cliente_tetos_midia), por cliente e
 *   plataforma (Meta, Google) e o total geral (plataforma "total").
 *
 * Por cliente: vermelho "Estourando teto" (a projeção de uma plataforma passa do
 * teto dela, a projeção do total passa do teto geral, ou o gasto de ontem passou
 * de 1,5x a média dos 7 dias anteriores); amarelo
 * "Saldo baixo" pelo status que a sincronização do painel grava (contas_status_saldo: SALDO_BAIXO;
 * SEM_SALDO é vermelho "Sem saldo"), com o valor sugerido de recarga; cinza "Sem teto definido"; verde: tudo dentro.
 */

import { normalizarOrigem } from "./origem.ts";

export const VIGIA_DE_GASTO = "Vigia de Gasto";
export const PICO_SOBRE_A_MEDIA = 1.5;
export const HORAS_ATE_DESATUALIZAR = 24;

export type CorDoVigia = "vermelho" | "amarelo" | "cinza" | "verde";
export const NOME_DA_COR_DO_VIGIA: Record<CorDoVigia, string> = { vermelho: "Estourando teto", amarelo: "Saldo baixo", cinza: "Sem teto definido", verde: "Dentro" };

export type PlataformaDeMidia = "Meta" | "Google";

export interface PlataformaNoVigia {
  plataforma: PlataformaDeMidia;
  /** null: o painel ainda não grava o gasto desta plataforma (Google). */
  gastoMes: number | null;
  projecao: number | null;
  /** Teto da plataforma no cadastro do painel (cliente_tetos_midia); null sem teto. */
  teto: number | null;
  /** A projeção passa do teto. */
  estourou: boolean;
}

/** Uma linha do Vigia: um cliente (as contas dele somadas), ou uma conta Meta sem cliente. */
export interface ContaNoVigia {
  /** Chave da linha: o id do cliente, ou "conta:<id da conta Meta>" sem cliente. */
  conta: string;
  clienteId: string | null;
  /** ids das contas Meta no painel de tráfego (accounts.id). */
  contasIds: string[];
  nome: string;
  cor: CorDoVigia;
  /** Por que está na cor (vazio no verde). */
  motivos: string[];
  /** Por plataforma: Meta sempre que há conta; Google quando há teto cadastrado. */
  plataformas: PlataformaNoVigia[];
  /** Total do cliente (o gasto que o painel grava) contra o teto geral. */
  gastoMes: number;
  projecao: number;
  /** Nos 3 primeiros dias do mês, ainda sem gasto no mês: não projeta pelo ritmo do mês anterior. */
  aguardandoMes?: boolean;
  /** Teto geral do cliente (plataforma "total" no cadastro); null sem teto geral. */
  teto: number | null;
  /** Gasto de ontem e a média diária dos 7 dias antes de ontem (Meta, contas somadas). */
  ontem: number;
  mediaAnterior: number;
  /** Média diária dos últimos 7 dias (até ontem). */
  ritmo7: number;
  /** Soma do saldo pré-pago das contas; null se nenhuma é pré-paga. */
  saldo: number | null;
  /** Dias que o saldo dura no ritmo de 7 dias (a conta pré-paga que acaba primeiro); null sem saldo ou sem gasto. */
  /** O pior status de saldo das contas, como o painel grava (esgotado, baixo, ok); null se o painel não gravou. */
  saldoStatus: StatusDeSaldo | null;
  /** Soma da recarga sugerida pelo painel nas contas com alerta de saldo; null sem alerta. */
  recarga: number | null;
}

export interface VigiaDeGasto {
  contas: ContaNoVigia[];
  porCor: Record<CorDoVigia, number>;
  /** "30/12 07:00" (São Paulo), ou null se nunca sincronizou. */
  ultimaSincronizacao: string | null;
  desatualizado: boolean;
  /** Até que dia há gasto sincronizado ("29/12"), ou null. */
  dadosAte: string | null;
  /** Clientes com teto cadastrado e nenhuma conta Meta: o gasto deles (Google) ainda não chega ao banco. */
  semGastoSincronizado: string[];
  /** Quando o cadastro de tetos não pôde ser lido. */
  avisoDosTetos?: string;
  /** Quando o status de saldo do painel não pôde ser lido ou ainda não foi gravado. */
  avisoDoSaldo?: string;
  /** Quando a sincronização do painel verificou o saldo pela última vez ("01/01 07:00"). */
  saldoVerificadoEm?: string;
}

/** Até este dia do mês, sem gasto no mês, a projeção espera os dados do mês. */
export const DIAS_SEM_PROJECAO = 3;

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

/** O nome da plataforma no cadastro de tetos: Meta, Google ou o total geral; null se não reconhece. */
export function plataformaDoTeto(v: unknown): PlataformaDeMidia | "total" | null {
  const t = normalizarOrigem(typeof v === "string" ? v : "");
  if (!t) return null;
  if (/google|adwords/.test(t)) return "Google";
  if (/\b(meta|facebook|instagram|fb|ig)\b/.test(t)) return "Meta";
  if (/total|geral|todas|tudo|soma/.test(t)) return "total";
  return null;
}

/** Os tetos do cadastro somados por cliente e plataforma (várias contas da mesma plataforma somam). */
export function tetosPorCliente(linhas: Record<string, unknown>[]): Map<string, Partial<Record<PlataformaDeMidia | "total", number>>> {
  const r = new Map<string, Partial<Record<PlataformaDeMidia | "total", number>>>();
  for (const l of linhas) {
    const cliente = typeof l.cliente_id === "string" ? l.cliente_id : null;
    const plataforma = plataformaDoTeto(l.plataforma);
    const teto = numero(l.teto_mensal);
    if (!cliente || !plataforma || teto === null || teto <= 0) continue;
    const t = r.get(cliente) ?? {};
    t[plataforma] = (t[plataforma] ?? 0) + teto;
    r.set(cliente, t);
  }
  return r;
}

export type StatusDeSaldo = "esgotado" | "baixo" | "ok";
const PIOR_SALDO: StatusDeSaldo[] = ["esgotado", "baixo", "ok"];

/** Os status que a sincronização do painel grava em contas_status_saldo (Meta), nos nomes do Vigia. */
const STATUS_DO_PAINEL: Record<string, StatusDeSaldo> = { SEM_SALDO: "esgotado", SALDO_BAIXO: "baixo", OK: "ok" };

/** O status mais novo de cada conta Meta (accounts.id) em contas_status_saldo. */
export function statusDeSaldoPorConta(linhas: Record<string, unknown>[]): Map<string, { status: StatusDeSaldo; recarga: number; em: string }> {
  const r = new Map<string, { status: StatusDeSaldo; recarga: number; em: string }>();
  for (const l of linhas) {
    if (typeof l.plataforma === "string" && l.plataforma.trim().toLowerCase() !== "meta") continue;
    const id = typeof l.conta === "string" ? l.conta : null;
    const em = typeof l.verificado_em === "string" ? l.verificado_em : "";
    const status = typeof l.status === "string" ? STATUS_DO_PAINEL[l.status.trim().toUpperCase()] : undefined;
    if (!id || !status) continue;
    const atual = r.get(id);
    if (atual && atual.em >= em) continue;
    r.set(id, { status, recarga: Math.max(0, numero(l.recarga_sugerida) ?? 0), em });
  }
  return r;
}

export interface EntradaDoVigia {
  contas: Record<string, unknown>[];
  /** Linhas de gasto diário: account_id, date, spend. */
  gastos: Record<string, unknown>[];
  /** Fim da última sincronização do painel, se houver. */
  sincronizadoEm: unknown;
  nomesDeClientes: Map<string, string>;
  /** Linhas do cadastro de tetos do painel (cliente_tetos_midia): cliente_id, plataforma, teto_mensal. */
  tetos: Record<string, unknown>[];
  /** contas_status_saldo (o status de saldo que a sincronização do painel grava), ou null se não deu para ler. */
  statusDeSaldo?: Record<string, unknown>[] | null;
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
  // contas Meta agrupadas por cliente; conta sem cliente fica sozinha
  const grupos = new Map<string, { clienteId: string | null; nome: string; contas: Record<string, unknown>[] }>();
  for (const c of e.contas) {
    if (typeof c.id !== "string") continue;
    const dasContas = lerData(c.last_sync);
    if (!doRun && dasContas && (!ultimoSync || dasContas > ultimoSync)) ultimoSync = dasContas;
    const metaId = typeof c.meta_account_id === "string" ? c.meta_account_id : c.id;
    const clienteId = typeof c.cliente_id === "string" ? c.cliente_id : null;
    const chave = clienteId ?? `conta:${metaId}`;
    const nome = (clienteId ? e.nomesDeClientes.get(clienteId) : undefined) ?? (typeof c.nome === "string" && c.nome.trim() ? c.nome.trim() : `Conta ${metaId}`);
    const g = grupos.get(chave) ?? { clienteId, nome, contas: [] };
    g.contas.push(c);
    grupos.set(chave, g);
  }
  const tetos = tetosPorCliente(e.tetos);
  const statusPorConta = statusDeSaldoPorConta(e.statusDeSaldo ?? []);
  const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
  const contas: ContaNoVigia[] = [];
  for (const [chave, g] of grupos) {
    const ids = g.contas.map((c) => c.id as string);
    const somaDe = (de: string, ate: string) => ids.reduce((t, id) => t + soma(porConta.get(id), de, ate), 0);
    const gastoMes = somaDe(inicioDoMes, ontemIso);
    const ritmo7 = somaDe(somarDias(e.hojeIso, -7), ontemIso) / 7;
    const ontem = somaDe(ontemIso, ontemIso);
    const mediaAnterior = somaDe(somarDias(e.hojeIso, -8), somarDias(e.hojeIso, -2)) / 7;
    // começo do mês sem gasto ainda: não projeta pelo ritmo do mês anterior
    const aguardandoMes = Number(e.hojeIso.slice(8, 10)) <= DIAS_SEM_PROJECAO && gastoMes === 0;
    const projecao = aguardandoMes ? 0 : gastoMes + ritmo7 * diasRestantes;
    const doCliente = g.clienteId ? (tetos.get(g.clienteId) ?? {}) : {};
    const plataformas: PlataformaNoVigia[] = [{ plataforma: "Meta", gastoMes, projecao: aguardandoMes ? null : projecao, teto: doCliente.Meta ?? null, estourou: !aguardandoMes && doCliente.Meta !== undefined && projecao > doCliente.Meta }];
    if (doCliente.Google !== undefined) plataformas.push({ plataforma: "Google", gastoMes: null, projecao: null, teto: doCliente.Google, estourou: false });
    const teto = doCliente.total ?? null;
    // saldo: o status que o painel grava (o mesmo do alerta "Saldo baixo para o orçamento diário")
    let saldo: number | null = null;
    let saldoStatus: StatusDeSaldo | null = null;
    let recarga: number | null = null;
    const alertasDeSaldo: string[] = [];
    for (const c of g.contas) {
      const st = statusPorConta.get(c.id as string);
      // o mesmo saldo do painel: o pré-pago do texto do cartão; sem texto, o saldo gravado da conta
      const pre = saldoPrePago(c.card_label);
      const s = pre ?? (!c.card_label ? numero(c.saldo) : null);
      if (s !== null) saldo = (saldo ?? 0) + s;
      if (!st) continue;
      if (!saldoStatus || PIOR_SALDO.indexOf(st.status) < PIOR_SALDO.indexOf(saldoStatus)) saldoStatus = st.status;
      if (st.status === "ok") continue;
      recarga = (recarga ?? 0) + st.recarga;
      const daConta = g.contas.length > 1 ? ` (${typeof c.nome === "string" && c.nome.trim() ? c.nome.trim() : "conta"})` : "";
      alertasDeSaldo.push(`${st.status === "esgotado" ? "Sem saldo" : "Saldo baixo"} — recarregar ${reais(st.recarga)}${daConta}`);
    }
    const motivos: string[] = [];
    let cor: CorDoVigia = "verde";
    for (const p of plataformas) if (p.estourou) motivos.push(`projeção ${p.plataforma} (${reais(p.projecao!)}) passa do teto ${p.plataforma} (${reais(p.teto!)})`);
    if (!aguardandoMes && teto !== null && projecao > teto) motivos.push(`projeção do total (${reais(projecao)}) passa do teto geral (${reais(teto)})`);
    if (mediaAnterior > 0 && ontem > PICO_SOBRE_A_MEDIA * mediaAnterior) motivos.push(`ontem gastou ${(ontem / mediaAnterior).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x a média dos 7 dias anteriores`);
    // os alertas de saldo vêm primeiro: esgotado é vermelho, baixo é amarelo (se não houver nada pior)
    motivos.unshift(...alertasDeSaldo);
    if (motivos.length > alertasDeSaldo.length || saldoStatus === "esgotado") cor = "vermelho";
    else if (saldoStatus === "baixo") cor = "amarelo";
    if (teto === null && plataformas.every((p) => p.teto === null)) {
      motivos.push("sem teto definido");
      if (cor === "verde") cor = "cinza";
    }
    contas.push({ conta: chave, clienteId: g.clienteId, contasIds: ids, nome: g.nome, cor, motivos, plataformas, gastoMes, projecao, ...(aguardandoMes ? { aguardandoMes } : {}), teto, ontem, mediaAnterior, ritmo7, saldo, saldoStatus, recarga });
  }
  const comConta = new Set(contas.map((c) => c.clienteId).filter(Boolean));
  const semGastoSincronizado = [...tetos.keys()].filter((id) => !comConta.has(id) && e.nomesDeClientes.has(id)).map((id) => e.nomesDeClientes.get(id)!).sort((a, b) => a.localeCompare(b));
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
    semGastoSincronizado,
    ...(() => {
      const em = [...statusPorConta.values()].map((s) => lerData(s.em)).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
      return em ? { saldoVerificadoEm: e.formatarDataHora(em) } : {};
    })(),
    ...(e.statusDeSaldo === null ? { avisoDoSaldo: "Não deu para ler o status de saldo do painel: sem alerta de saldo." } : statusPorConta.size === 0 ? { avisoDoSaldo: "O painel ainda não gravou o status de saldo das contas (grava a cada sincronização): sem alerta de saldo por enquanto." } : {}),
  };
}
