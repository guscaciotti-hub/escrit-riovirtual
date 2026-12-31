/**
 * Semáforo de saúde de cada cliente ativo (sala Retenção), calculado ao vivo
 * com o que o banco já tem. Só mostra; não muda nada nas tabelas do painel.
 *
 * Vermelho se qualquer um: fatura pendente vencida há mais de 7 dias;
 * resultados dos últimos 14 dias caíram mais de 40% contra os 14 anteriores;
 * alerta vermelho no Vigia de Gasto. Amarelo se qualquer um: fatura vencida
 * de 1 a 7 dias; queda de resultados entre 20% e 40%; conta ativa sem gasto
 * nos 3 últimos dias sincronizados; sem relatório na última semana; saldo
 * pré-pago acabando (Vigia). Verde: nenhum sinal.
 *
 * A marcação manual (verde, amarelo ou vermelho, com motivo) vale acima do
 * automático até ser tirada.
 *
 * Resultados por dia e conta: o maior entre "results" e "conversas" (hoje o
 * painel grava as conversas). A queda só conta com pelo menos 10 resultados
 * nos 14 dias anteriores, para poucos números não acenderem o semáforo.
 */

import type { VigiaDeGasto } from "./vigia-gasto.ts";

export type CorDaSaude = "verde" | "amarelo" | "vermelho";
export const CORES_DA_SAUDE: readonly CorDaSaude[] = ["vermelho", "amarelo", "verde"];
export const NOME_DA_COR_DA_SAUDE: Record<CorDaSaude, string> = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho" };

export const QUEDA_VERMELHA = 0.4;
export const QUEDA_AMARELA = 0.2;
export const MINIMO_PARA_QUEDA = 10;
export const DIAS_DE_FATURA_VERMELHA = 7;
export const DIAS_SEM_GASTO = 3;
export const DIAS_SEM_RELATORIO = 7;

export interface SinalDeSaude {
  cor: Exclude<CorDaSaude, "verde">;
  /** Até ~16 letras, para o selo do boneco. */
  curto: string;
  /** A frase inteira, para o painel. */
  texto: string;
}

export interface MarcacaoManual {
  cor: CorDaSaude;
  motivo: string;
  /** "30/12" (São Paulo), ou null. */
  quando: string | null;
}

export interface SaudeDoCliente {
  /** A cor que vale: a marcação manual, se houver; senão a automática. */
  cor: CorDaSaude;
  automatica: CorDaSaude;
  /** O motivo principal, curto (o do selo). */
  motivo: string;
  /** Todos os sinais automáticos, os vermelhos primeiro. */
  sinais: SinalDeSaude[];
  marcacao: MarcacaoManual | null;
  /** Contas de anúncio ligadas ao cliente (accounts.cliente_id). */
  contas: number;
  /** O que não deu para conferir neste cliente. */
  avisos: string[];
}

export interface ResumoDaSaude {
  verdes: number;
  amarelos: number;
  vermelhos: number;
  /** Soma do valor mensal dos clientes vermelhos. */
  mrrEmRisco: number;
  /** false: a tabela de marcações não foi lida (ainda não existe ou falhou). */
  marcacoesLidas: boolean;
  /** Clientes que saíram no mês (o indicador da antiga sala Retenção); null se não deu para ler. */
  saidasNoMes?: number | null;
}

export interface EntradaDaSaude {
  clientes: { id: string; mensalidade: number | null }[];
  /** accounts ativas: id, nome, cliente_id. */
  contas: Record<string, unknown>[] | null;
  /** metrics_daily: account_id, date, spend, results, conversas. */
  metricas: Record<string, unknown>[] | null;
  /** faturas pendentes: cliente_id, vencimento. */
  faturas: Record<string, unknown>[] | null;
  /** reports: account_id, created_at (os mais novos primeiro). */
  relatorios: Record<string, unknown>[] | null;
  vigia: VigiaDeGasto | null;
  /** O sinal do Leitor de WhatsApp de cada cliente na última leitura (cor e motivo); ausente sem o Leitor. */
  whatsapp?: Map<string, { cor: "verde" | "amarelo" | "vermelho"; motivo: string; quando: string }>;
  /** cerebro_marcacoes_clientes: cliente_id, cor, motivo, atualizado_em; null se não deu para ler. */
  marcacoes: Record<string, unknown>[] | null;
  /** "2026-12-30" em São Paulo. */
  hojeIso: string;
  agora: Date;
  /** Data de um instante, em São Paulo ("2026-12-30"). */
  dataIso: (d: Date) => string;
}

const numero = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
};
const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const ehCor = (v: unknown): v is CorDaSaude => v === "verde" || v === "amarelo" || v === "vermelho";
const pct = (x: number) => `${Math.round(x * 100)}%`;
const inteiro = (x: number) => Math.round(x).toLocaleString("pt-BR");

export function montarSaude(e: EntradaDaSaude): { porCliente: Map<string, SaudeDoCliente>; resumo: ResumoDaSaude } {
  // contas de cada cliente
  const contasDoCliente = new Map<string, { id: string; nome: string }[]>();
  for (const c of e.contas ?? []) {
    if (typeof c.id !== "string" || typeof c.cliente_id !== "string") continue;
    const nome = typeof c.nome === "string" && c.nome.trim() ? c.nome.trim() : "conta sem nome";
    contasDoCliente.set(c.cliente_id, [...(contasDoCliente.get(c.cliente_id) ?? []), { id: c.id, nome }]);
  }
  // resultados e gasto por conta e dia (só dias antes de hoje: hoje ainda não sincronizou inteiro)
  const porConta = new Map<string, Map<string, { resultados: number; gasto: number }>>();
  let fim: string | null = null;
  for (const m of e.metricas ?? []) {
    const id = typeof m.account_id === "string" ? m.account_id : null;
    const dia = typeof m.date === "string" ? m.date.slice(0, 10) : null;
    if (!id || !dia || dia >= e.hojeIso) continue;
    const dias = porConta.get(id) ?? new Map<string, { resultados: number; gasto: number }>();
    const d = dias.get(dia) ?? { resultados: 0, gasto: 0 };
    d.resultados += Math.max(numero(m.results), numero(m.conversas));
    d.gasto += numero(m.spend);
    dias.set(dia, d);
    porConta.set(id, dias);
    if (!fim || dia > fim) fim = dia;
  }
  const somar = (ids: string[], de: string, ate: string, campo: "resultados" | "gasto") => {
    let s = 0;
    for (const id of ids) for (const [dia, v] of porConta.get(id) ?? []) if (dia >= de && dia <= ate) s += v[campo];
    return s;
  };
  // faturas pendentes vencidas: a mais antiga de cada cliente
  const faturaMaisAntiga = new Map<string, string>();
  for (const f of e.faturas ?? []) {
    if (typeof f.cliente_id !== "string" || typeof f.vencimento !== "string") continue;
    const venc = f.vencimento.slice(0, 10);
    if (venc >= e.hojeIso) continue;
    const atual = faturaMaisAntiga.get(f.cliente_id);
    if (!atual || venc < atual) faturaMaisAntiga.set(f.cliente_id, venc);
  }
  // relatório mais novo de cada conta
  const ultimoRelatorio = new Map<string, string>();
  for (const r of e.relatorios ?? []) {
    if (typeof r.account_id !== "string" || typeof r.created_at !== "string") continue;
    const d = new Date(r.created_at);
    if (!Number.isFinite(d.getTime())) continue;
    const dia = e.dataIso(d);
    const atual = ultimoRelatorio.get(r.account_id);
    if (!atual || dia > atual) ultimoRelatorio.set(r.account_id, dia);
  }
  // marcações manuais
  const marcacoes = new Map<string, MarcacaoManual>();
  for (const m of e.marcacoes ?? []) {
    if (typeof m.cliente_id !== "string" || !ehCor(m.cor)) continue;
    const d = typeof m.atualizado_em === "string" ? new Date(m.atualizado_em) : null;
    marcacoes.set(m.cliente_id, { cor: m.cor, motivo: typeof m.motivo === "string" ? m.motivo.trim() : "", quando: d && Number.isFinite(d.getTime()) ? diaCurto(e.dataIso(d)) : null });
  }

  const porCliente = new Map<string, SaudeDoCliente>();
  const resumo: ResumoDaSaude = { verdes: 0, amarelos: 0, vermelhos: 0, mrrEmRisco: 0, marcacoesLidas: e.marcacoes !== null };
  for (const cliente of e.clientes) {
    const sinais: SinalDeSaude[] = [];
    const avisos: string[] = [];
    const contas = contasDoCliente.get(cliente.id) ?? [];
    const ids = contas.map((c) => c.id);

    // humor nas conversas de WhatsApp (Leitor de WhatsApp): vermelho e amarelo entram como sinal
    const doWhatsApp = e.whatsapp?.get(cliente.id);
    if (doWhatsApp && doWhatsApp.cor !== "verde") sinais.push({ cor: doWhatsApp.cor, curto: doWhatsApp.motivo ? `WhatsApp: ${doWhatsApp.motivo}` : "WhatsApp", texto: `WhatsApp (${doWhatsApp.quando}): ${doWhatsApp.motivo || (doWhatsApp.cor === "vermelho" ? "vermelho" : "amarelo")}` });

    // faturas
    if (e.faturas === null) avisos.push("Faturas: não deu para ler.");
    const venc = faturaMaisAntiga.get(cliente.id);
    if (venc) {
      const dias = diasEntre(venc, e.hojeIso);
      const texto = `fatura vencida há ${dias} ${dias === 1 ? "dia" : "dias"} sem pagamento (venceu em ${diaCurto(venc)})`;
      if (dias > DIAS_DE_FATURA_VERMELHA) sinais.push({ cor: "vermelho", curto: `fatura ${dias}d`, texto });
      else if (dias >= 1) sinais.push({ cor: "amarelo", curto: `fatura ${dias}d`, texto });
    }

    if (!contas.length) {
      avisos.push("Sem conta de anúncio ligada a este cliente no painel de tráfego: resultados, gasto, relatório e Vigia de Gasto não foram conferidos.");
    } else {
      // queda de resultados: 14 dias até o último dia sincronizado contra os 14 anteriores
      if (e.metricas === null || !fim) avisos.push("Resultados: sem dados sincronizados.");
      else {
        const recentes = somar(ids, somarDias(fim, -13), fim, "resultados");
        const anteriores = somar(ids, somarDias(fim, -27), somarDias(fim, -14), "resultados");
        if (anteriores >= MINIMO_PARA_QUEDA) {
          const queda = 1 - recentes / anteriores;
          const texto = `resultados dos últimos 14 dias caíram ${pct(queda)} (${inteiro(anteriores)} → ${inteiro(recentes)}, até ${diaCurto(fim)})`;
          if (queda > QUEDA_VERMELHA) sinais.push({ cor: "vermelho", curto: `resultados −${pct(queda)}`, texto });
          else if (queda >= QUEDA_AMARELA) sinais.push({ cor: "amarelo", curto: `resultados −${pct(queda)}`, texto });
        } else avisos.push(`Resultados: menos de ${MINIMO_PARA_QUEDA} nos 14 dias anteriores, a queda não é medida.`);
        // gasto zero nos 3 últimos dias sincronizados, conta a conta
        const de = somarDias(fim, -(DIAS_SEM_GASTO - 1));
        for (const c of contas)
          if (somar([c.id], de, fim, "gasto") === 0) sinais.push({ cor: "amarelo", curto: "gasto zero 3d", texto: `conta ${c.nome} ativa e sem gasto nos 3 últimos dias (até ${diaCurto(fim)})` });
      }
      // relatório na última semana
      if (e.relatorios === null) avisos.push("Relatórios: não deu para ler.");
      else {
        const ultimo = ids.map((id) => ultimoRelatorio.get(id)).filter((d): d is string => !!d).sort().pop();
        if (!ultimo || diasEntre(ultimo, e.hojeIso) > DIAS_SEM_RELATORIO) sinais.push({ cor: "amarelo", curto: "sem relatório", texto: ultimo ? `sem relatório na última semana (o último foi em ${diaCurto(ultimo)})` : "nenhum relatório gerado para as contas dele" });
      }
      // Vigia de Gasto
      if (!e.vigia) avisos.push("Vigia de Gasto: não deu para ler.");
      else
        for (const v of e.vigia.contas) {
          if (v.clienteId !== cliente.id && !v.contasIds.some((id) => ids.includes(id))) continue;
          const deGasto = v.motivos.filter((m) => !/^(sem saldo|saldo baixo)/i.test(m) && m !== "sem teto definido");
          if (v.cor === "vermelho" && deGasto.length) sinais.push({ cor: "vermelho", curto: "Vigia: gasto", texto: `Vigia de Gasto: ${deGasto.join("; ")}` });
          const doSaldo = v.motivos.filter((m) => /^(sem saldo|saldo baixo)/i.test(m)).join("; ");
          if (v.saldoStatus === "esgotado") sinais.push({ cor: "vermelho", curto: "sem saldo", texto: `Vigia de Gasto: ${doSaldo}` });
          else if (v.saldoStatus === "baixo") sinais.push({ cor: "amarelo", curto: "saldo baixo", texto: `Vigia de Gasto: ${doSaldo}` });
        }
    }

    sinais.sort((a, b) => CORES_DA_SAUDE.indexOf(a.cor) - CORES_DA_SAUDE.indexOf(b.cor));
    const automatica: CorDaSaude = sinais[0]?.cor ?? "verde";
    const marcacao = marcacoes.get(cliente.id) ?? null;
    const cor = marcacao?.cor ?? automatica;
    const motivo = marcacao ? marcacao.motivo || "marcação manual" : (sinais[0]?.curto ?? "sem sinais");
    porCliente.set(cliente.id, { cor, automatica, motivo, sinais, marcacao, contas: contas.length, avisos });
    if (cor === "verde") resumo.verdes++;
    else if (cor === "amarelo") resumo.amarelos++;
    else {
      resumo.vermelhos++;
      resumo.mrrEmRisco += cliente.mensalidade ?? 0;
    }
  }
  return { porCliente, resumo };
}
