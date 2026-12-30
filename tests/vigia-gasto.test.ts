import { describe, expect, it } from "vitest";
import { desdeQuandoLerGastos, montarVigia, saldoPrePago } from "@/lib/vigia-gasto";

// Exemplo ilustrativo: 30/12/2026, dados até 29/12.
const AGORA = new Date("2026-12-30T15:00:00Z");
const HOJE = "2026-12-30";
const fmt = (d: Date) => d.toISOString().slice(0, 16);
const dias = (conta: string, de: number, ate: number, valor: (d: number) => number) => Array.from({ length: ate - de + 1 }, (_, i) => ({ account_id: conta, date: `2026-12-${String(de + i).padStart(2, "0")}`, spend: valor(de + i) }));
const montar = (contas: Record<string, unknown>[], gastos: Record<string, unknown>[], tetos: [string, number][] = [], sinc: string | null = "2026-12-30T10:00:00Z") =>
  montarVigia({ contas, gastos, sincronizadoEm: sinc, nomesDeClientes: new Map([["cli-1", "Cliente Exemplo"]]), tetos: new Map(tetos), hojeIso: HOJE, agora: AGORA, formatarDataHora: fmt });

describe("Vigia de Gasto", () => {
  it("lê o saldo pré-pago do texto da Meta; cartão não é pré-pago", () => {
    expect(saldoPrePago("Saldo disponível (R$1.753,48 BRL)")).toBe(1753.48);
    expect(saldoPrePago("VISA *1234")).toBeNull();
    expect(desdeQuandoLerGastos("2026-12-30")).toBe("2026-12-01");
    expect(desdeQuandoLerGastos("2026-12-05")).toBe("2026-11-26");
  });

  it("verde dentro do teto; projeção = gasto do mês + ritmo de 7 dias até o fim do mês", () => {
    const v = montar([{ id: "a", meta_account_id: "111", nome: "Conta A", cliente_id: "cli-1", card_label: "VISA *1" }], dias("a", 1, 29, () => 100), [["111", 4000]]);
    const c = v.contas[0]!;
    expect([c.nome, c.cor, c.gastoMes, c.projecao, c.saldo]).toEqual(["Cliente Exemplo", "verde", 2900, 3100, null]);
    expect(v.porCor).toEqual({ vermelho: 0, amarelo: 0, cinza: 0, verde: 1 });
    expect(v.desatualizado).toBe(false);
  });

  it("vermelho: projeção passa do teto, ou ontem > 1,5x a média dos 7 dias anteriores (mesmo sem teto)", () => {
    const v = montar(
      [
        { id: "a", meta_account_id: "111", nome: "Conta A", card_label: "VISA *1" },
        { id: "b", meta_account_id: "222", nome: "Conta B", card_label: "VISA *2" },
      ],
      [...dias("a", 1, 29, () => 100), ...dias("b", 1, 29, (d) => (d === 29 ? 160 : 100))],
      [["111", 3000]],
    );
    expect(v.contas.map((c) => [c.conta, c.cor]).sort()).toEqual([["111", "vermelho"], ["222", "vermelho"]]);
    expect(v.contas.find((c) => c.conta === "222")!.motivos.join()).toMatch(/1,6x a média/);
  });

  it("amarelo: saldo pré-pago para menos de 3 dias; cinza sem teto; desatualizado após 24 h", () => {
    const v = montar(
      [
        { id: "a", meta_account_id: "111", nome: "Conta A", card_label: "Saldo disponível (R$250,00 BRL)" },
        { id: "b", meta_account_id: "222", nome: "Conta B", card_label: "Saldo disponível (R$900,00 BRL)" },
      ],
      [...dias("a", 1, 29, () => 100), ...dias("b", 1, 29, () => 100)],
      [["111", 9000]],
      "2026-12-29T09:00:00Z",
    );
    expect(v.contas.map((c) => [c.conta, c.cor, c.diasDeSaldo])).toEqual([["111", "amarelo", 2.5], ["222", "cinza", 9]]);
    expect(v.desatualizado).toBe(true);
    expect(v.dadosAte).toBe("29/12");
  });
});
