import { describe, expect, it } from "vitest";
import { despesaNoMes, montarFinanceiro } from "@/lib/financeiro";

const HOJE = "2026-12-31";
const fatura = (o: Record<string, unknown>) => ({ cliente_nome: "Cliente Exemplo", valor: 100, ...o });
const despesa = (o: Record<string, unknown>) => ({ nome: "Despesa Exemplo", valor: 100, ativo: true, dia_vencimento: 10, pago_meses: [], parcela_inicio: null, parcelas_total: null, ...o });

describe("placa de saúde financeira", () => {
  it("recebido pelo status e recebido_em do mês; a receber só pendente enviada; vencida pelo vencimento", () => {
    const f = montarFinanceiro({
      recebidas: [fatura({ status: "recebido", recebido_em: "2026-12-05", valor: 1000 }), fatura({ status: "recebido", recebido_em: "2026-11-30", valor: 999 })],
      pendentes: [fatura({ status: "pendente", emitida: true, emitida_em: "2026-12-01", vencimento: "2027-01-05", valor: 400 }), fatura({ status: "pendente", emitida: false, vencimento: "2026-12-20", valor: 300 }), fatura({ status: "pendente", emitida: true, vencimento: "2026-12-31", valor: 200 })],
      despesas: [],
      hojeIso: HOJE,
    });
    expect([f.recebido, f.aReceber, f.faturasAReceber.length, f.vencidas.length]).toEqual([1000, 600, 2, 1]);
    expect(f.vencidas[0]!.valor).toBe(300);
    expect(f.cor).toBe("amarelo");
  });

  it("despesas: parceladas só nos meses das parcelas, inativas fora, paga por pago_meses; dia além do mês vai para o último dia", () => {
    expect(despesaNoMes(despesa({ parcela_inicio: "2026-10", parcelas_total: 3 }), "2026-12")).toBe(true);
    expect(despesaNoMes(despesa({ parcela_inicio: "2026-10", parcelas_total: 2 }), "2026-12")).toBe(false);
    expect(despesaNoMes(despesa({ ativo: false }), "2026-12")).toBe(false);
    const f = montarFinanceiro({ recebidas: [], pendentes: [], despesas: [despesa({ valor: 300, pago_meses: ["2026-12"] }), despesa({ valor: 200, dia_vencimento: 31 })], hojeIso: "2026-11-15" });
    expect([f.despesasPagas, f.despesasPrevistas, f.despesas.find((d) => d.valor === 200)!.vencimento]).toEqual([0, 500, "2026-11-30"]);
  });

  it("saúde: verde com folga de 20%, amarela entre 1,0 e 1,2, vermelha sem cobrir; resultado previsto", () => {
    const com = (recebido: number, previstas: number) => montarFinanceiro({ recebidas: [fatura({ status: "recebido", recebido_em: HOJE, valor: recebido })], pendentes: [], despesas: [despesa({ valor: previstas })], hojeIso: HOJE });
    expect([com(1200, 1000).cor, com(1100, 1000).cor, com(900, 1000).cor]).toEqual(["verde", "amarelo", "vermelho"]);
    expect(com(900, 1000).resultado).toBe(-100);
    expect(montarFinanceiro({ recebidas: null, pendentes: [], despesas: [], hojeIso: HOJE }).avisos).toHaveLength(1);
  });
});
