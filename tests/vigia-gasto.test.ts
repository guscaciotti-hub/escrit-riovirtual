import { describe, expect, it } from "vitest";
import { desdeQuandoLerGastos, montarVigia, plataformaDoTeto, saldoPrePago } from "@/lib/vigia-gasto";

// Exemplo ilustrativo: 30/12/2026, dados até 29/12.
const AGORA = new Date("2026-12-30T15:00:00Z");
const HOJE = "2026-12-30";
const fmt = (d: Date) => d.toISOString().slice(0, 16);
const dias = (conta: string, de: number, ate: number, valor: (d: number) => number) => Array.from({ length: ate - de + 1 }, (_, i) => ({ account_id: conta, date: `2026-12-${String(de + i).padStart(2, "0")}`, spend: valor(de + i) }));
// tetos: [cliente, plataforma, teto] como o painel grava em cliente_tetos_midia
const montar = (contas: Record<string, unknown>[], gastos: Record<string, unknown>[], tetos: [string, string, number][] = [], sinc: string | null = "2026-12-30T10:00:00Z") =>
  montarVigia({
    contas,
    gastos,
    sincronizadoEm: sinc,
    nomesDeClientes: new Map([["cli-1", "Cliente Exemplo"], ["cli-2", "Loja Exemplo"], ["cli-3", "Escola Exemplo"]]),
    tetos: tetos.map(([cliente_id, plataforma, teto_mensal]) => ({ cliente_id, plataforma, teto_mensal })),
    hojeIso: HOJE,
    agora: AGORA,
    formatarDataHora: fmt,
  });

describe("Vigia de Gasto", () => {
  it("lê o saldo pré-pago do texto da Meta; cartão não é pré-pago", () => {
    expect(saldoPrePago("Saldo disponível (R$1.753,48 BRL)")).toBe(1753.48);
    expect(saldoPrePago("VISA *1234")).toBeNull();
    expect(desdeQuandoLerGastos("2026-12-30")).toBe("2026-12-01");
    expect(desdeQuandoLerGastos("2026-12-05")).toBe("2026-11-26");
  });

  it("reconhece a plataforma do cadastro: Meta, Google e o total geral", () => {
    expect(["meta", "Meta Ads", "facebook", "Instagram", "google", "Google Ads", "total", "Total geral", "geral", "tiktok", ""].map(plataformaDoTeto)).toEqual(["Meta", "Meta", "Meta", "Meta", "Google", "Google", "total", "total", "total", null, null]);
  });

  it("verde dentro do teto; projeção = gasto do mês + ritmo de 7 dias até o fim do mês", () => {
    const v = montar([{ id: "a", meta_account_id: "111", nome: "Conta A", cliente_id: "cli-1", card_label: "VISA *1" }], dias("a", 1, 29, () => 100), [["cli-1", "meta", 4000], ["cli-1", "total", 5000]]);
    const c = v.contas[0]!;
    expect([c.nome, c.cor, c.gastoMes, c.projecao, c.teto, c.saldo]).toEqual(["Cliente Exemplo", "verde", 2900, 3100, 5000, null]);
    expect(c.plataformas).toEqual([{ plataforma: "Meta", gastoMes: 2900, projecao: 3100, teto: 4000, estourou: false }]);
    expect(v.porCor).toEqual({ vermelho: 0, amarelo: 0, cinza: 0, verde: 1 });
    expect(v.desatualizado).toBe(false);
  });

  it("vermelho: projeção da plataforma passa do teto dela, ou o total passa do teto geral", () => {
    const v = montar(
      [
        { id: "a", meta_account_id: "111", nome: "Conta A", cliente_id: "cli-1", card_label: "VISA *1" },
        { id: "b", meta_account_id: "222", nome: "Conta B", cliente_id: "cli-2", card_label: "VISA *2" },
        { id: "c", meta_account_id: "333", nome: "Conta C", cliente_id: "cli-3", card_label: "VISA *3" },
      ],
      [...dias("a", 1, 29, () => 100), ...dias("b", 1, 29, () => 100), ...dias("c", 1, 29, () => 100)],
      // cli-1: teto Meta baixo; cli-2: Meta folgado mas o total geral baixo; cli-3: tudo folgado (Google só aparece)
      [["cli-1", "Meta", 3000], ["cli-2", "Meta", 9000], ["cli-2", "Total", 3000], ["cli-3", "Meta", 9000], ["cli-3", "Google", 2000], ["cli-3", "total", 9500]],
    );
    const por = Object.fromEntries(v.contas.map((c) => [c.clienteId, c]));
    expect(por["cli-1"]!.cor).toBe("vermelho");
    expect(por["cli-1"]!.motivos.join()).toMatch(/projeção Meta .* passa do teto Meta/);
    expect(por["cli-1"]!.plataformas[0]!.estourou).toBe(true);
    expect(por["cli-2"]!.cor).toBe("vermelho");
    expect(por["cli-2"]!.motivos.join()).toMatch(/projeção do total .* passa do teto geral/);
    expect(por["cli-2"]!.plataformas[0]!.estourou).toBe(false);
    expect(por["cli-3"]!.cor).toBe("verde");
    expect(por["cli-3"]!.plataformas.map((p: { plataforma: string; gastoMes: number | null; teto: number | null }) => [p.plataforma, p.gastoMes, p.teto])).toEqual([["Meta", 2900, 9000], ["Google", null, 2000]]);
  });

  it("contas Meta do mesmo cliente somam; o teto do cadastro soma várias linhas da mesma plataforma", () => {
    const v = montar(
      [
        { id: "a", meta_account_id: "111", nome: "Conta A", cliente_id: "cli-1", card_label: "VISA *1" },
        { id: "b", meta_account_id: "222", nome: "Conta B", cliente_id: "cli-1", card_label: "VISA *2" },
      ],
      [...dias("a", 1, 29, () => 100), ...dias("b", 1, 29, () => 50)],
      [["cli-1", "meta", 2000], ["cli-1", "meta", 3000]],
    );
    expect(v.contas).toHaveLength(1);
    const c = v.contas[0]!;
    expect([c.gastoMes, c.projecao, c.plataformas[0]!.teto, c.cor]).toEqual([4350, 4650, 5000, "verde"]);
    expect(c.contasIds).toEqual(["a", "b"]);
  });

  it("pico: ontem > 1,5x a média dos 7 dias anteriores fica vermelho mesmo sem teto", () => {
    const v = montar([{ id: "b", meta_account_id: "222", nome: "Conta B", card_label: "VISA *2" }], dias("b", 1, 29, (d) => (d === 29 ? 160 : 100)));
    expect(v.contas[0]!.cor).toBe("vermelho");
    expect(v.contas[0]!.motivos.join()).toMatch(/1,6x a média/);
    expect(v.contas[0]!.motivos).toContain("sem teto definido");
  });

  it("o teto da aba Metas não vale mais: sem linha no cadastro, fica sem teto", () => {
    const v = montar([{ id: "a", meta_account_id: "111", nome: "Conta A", cliente_id: "cli-1", card_label: "VISA *1" }], dias("a", 1, 29, () => 100));
    expect(v.contas[0]!.cor).toBe("cinza");
    expect([v.contas[0]!.teto, v.contas[0]!.plataformas[0]!.teto]).toEqual([null, null]);
  });

  it("cliente com teto e sem conta Meta entra na lista de gasto não sincronizado", () => {
    const v = montar([], [], [["cli-3", "google", 1500]]);
    expect(v.contas).toHaveLength(0);
    expect(v.semGastoSincronizado).toEqual(["Escola Exemplo"]);
  });

  it("amarelo: saldo pré-pago para menos de 3 dias; cinza sem teto; desatualizado após 24 h", () => {
    const v = montar(
      [
        { id: "a", meta_account_id: "111", nome: "Conta A", cliente_id: "cli-1", card_label: "Saldo disponível (R$250,00 BRL)" },
        { id: "b", meta_account_id: "222", nome: "Conta B", card_label: "Saldo disponível (R$900,00 BRL)" },
      ],
      [...dias("a", 1, 29, () => 100), ...dias("b", 1, 29, () => 100)],
      [["cli-1", "total", 9000]],
      "2026-12-29T09:00:00Z",
    );
    expect(v.contas.map((c) => [c.conta, c.cor, c.diasDeSaldo])).toEqual([["cli-1", "amarelo", 2.5], ["conta:222", "cinza", 9]]);
    expect(v.desatualizado).toBe(true);
    expect(v.dadosAte).toBe("29/12");
  });
});
