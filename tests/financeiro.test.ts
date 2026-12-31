import { describe, expect, it } from "vitest";
import { despesaNoMes, montarFinanceiro } from "@/lib/financeiro";

const HOJE = "2026-12-31";
const fatura = (o: Record<string, unknown>) => ({ cliente_nome: "Cliente Exemplo", valor: 100, emitida: true, ...o });
const despesa = (o: Record<string, unknown>) => ({ nome: "Despesa Exemplo", valor: 100, ativo: true, dia_vencimento: 10, pago_meses: [], parcela_inicio: null, parcelas_total: null, ...o });

describe("placa de saúde financeira (pelo mês de referência)", () => {
  it("mês aberto = o mes_referencia mais recente; recebido, enviadas e a enviar só dele; o anterior fechado à parte", () => {
    const f = montarFinanceiro({
      faturas: [
        fatura({ mes_referencia: "2026-12", status: "recebido", valor: 1000 }),
        fatura({ mes_referencia: "2026-12", status: "recebido", valor: 72.8 }),
        fatura({ mes_referencia: "2026-11", status: "recebido", valor: 999 }),
        fatura({ mes_referencia: "2027-01", status: "pendente", emitida: true, emitida_em: "2026-12-20", vencimento: "2027-01-05", valor: 400 }),
        fatura({ mes_referencia: "2027-01", status: "pendente", emitida: false, vencimento: "2027-01-10", valor: 300 }),
        fatura({ mes_referencia: "2027-01", status: "recebido", valor: 50 }),
      ],
      despesas: [],
      hojeIso: HOJE,
    });
    expect([f.mes, f.recebido, f.aReceber, f.aEnviar, f.total, f.vencidas.length]).toEqual(["2027-01", 50, 400, 300, 750, 0]);
    expect(f.fechadoAnterior).toEqual({ mes: "2026-12", total: 1072.8 });
  });

  it("vencida: pendente com vencimento antes de hoje deixa a bolinha amarela", () => {
    const f = montarFinanceiro({ faturas: [fatura({ mes_referencia: "2026-12", status: "pendente", vencimento: "2026-12-20", valor: 5000 })], despesas: [despesa({ valor: 100 })], hojeIso: HOJE });
    expect([f.vencidas.length, f.cor]).toEqual([1, "amarelo"]);
  });

  it("despesas do mês aberto: parceladas só nos meses das parcelas, inativas fora, paga por pago_meses do mês aberto", () => {
    expect(despesaNoMes(despesa({ parcela_inicio: "2026-10", parcelas_total: 3 }), "2026-12")).toBe(true);
    expect(despesaNoMes(despesa({ parcela_inicio: "2026-10", parcelas_total: 2 }), "2026-12")).toBe(false);
    expect(despesaNoMes(despesa({ ativo: false }), "2026-12")).toBe(false);
    const f = montarFinanceiro({ faturas: [fatura({ mes_referencia: "2027-02", status: "pendente", valor: 1 })], despesas: [despesa({ valor: 300, pago_meses: ["2027-02"] }), despesa({ valor: 200, dia_vencimento: 31, pago_meses: ["2027-01"] })], hojeIso: HOJE });
    expect([f.despesasPagas, f.despesasPrevistas, f.despesas.find((d) => d.valor === 200)!.vencimento]).toEqual([300, 500, "2027-02-28"]);
  });

  it("saúde: verde com folga de 20%, amarela entre 1,0 e 1,2, vermelha sem cobrir; resultado nunca mistura meses", () => {
    const com = (aEnviar: number, previstas: number) => montarFinanceiro({ faturas: [fatura({ mes_referencia: "2027-01", status: "pendente", emitida: false, vencimento: "2027-01-10", valor: aEnviar }), fatura({ mes_referencia: "2026-12", status: "recebido", valor: 99999 })], despesas: [despesa({ valor: previstas })], hojeIso: HOJE });
    expect([com(1200, 1000).cor, com(1100, 1000).cor, com(900, 1000).cor]).toEqual(["verde", "amarelo", "vermelho"]);
    expect(com(900, 1000).resultado).toBe(-100);
    expect(montarFinanceiro({ faturas: null, despesas: [], hojeIso: HOJE }).avisos).toHaveLength(1);
  });
});
