import { describe, expect, it } from "vitest";
import { faixaDoValor, lerEscritorio, posicaoNaSala, sentarPorFaixa } from "@/lib/escritorio";
import { montarPlanta } from "@/lib/planta";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo: nomes genéricos, nenhum cliente real
const AGORA = new Date("2026-12-28T15:00:00Z");
const id = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;

describe("sala Clientes: curva ABC", () => {
  it("as faixas pelo valor mensal; 0 é pré-pago na B", () => {
    expect([1400, 5500, 1399, 500, 499, 150].map((v) => faixaDoValor(v).faixa)).toEqual(["A", "A", "B", "B", "C", "C"]);
    expect(faixaDoValor(0)).toEqual({ faixa: "B", prePago: true });
    expect(faixaDoValor(null)).toEqual({ faixa: "B", prePago: true });
    expect(faixaDoValor(900).prePago).toBe(false);
  });

  it("lugares por faixa: as vagas da carteira ficam na A; B e C sem buraco", () => {
    const cl = [
      { id: "a1", faixa: "A" as const },
      { id: "a2", faixa: "A" as const },
      { id: "b1", faixa: "B" as const },
      { id: "c1", faixa: "C" as const },
      { id: "c2", faixa: "C" as const },
    ];
    const r = sentarPorFaixa(cl, new Map([["a2", 1], ["c2", 7]]));
    // na A, só 3 cadeiras livres além dos clientes
    expect(r.lugares).toEqual({ A: 2 + 3, B: 1, C: 2 });
    expect(["a1", "a2", "b1", "c1", "c2"].map((k) => r.naFaixa.get(k))).toEqual([2, 1, 1, 1, 2]);
    expect(posicaoNaSala("A", 3, r.lugares)).toBe(3);
    expect(posicaoNaSala("B", 1, r.lugares)).toBe(6);
    expect(posicaoNaSala("C", 2, r.lugares)).toBe(8);
  });

  it("leitura: faixas com a parte da receita, selo da placa e alerta de concentração", async () => {
    const valores = [5500, 2350, 1800, 1750, 1500, 1400, 1400, 900, 850, 0, 350, 300, 300, 150, 150];
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 0, registros: [] },
      cerebro_registros: { linhas: 0, registros: [] },
      clientes: { linhas: valores.length, registros: valores.map((v, i) => ({ id: id(i + 1), nome: `Cliente Exemplo ${i + 1}`, status: "ativo", valor_mensal: v, data_entrada: null, origem: null, churn_data: null, churn_motivo: null, created_at: AGORA.toISOString() })) },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    expect(l.faixasDeClientes.map((f) => [f.faixa, f.clientes, f.lugares, Math.round(f.parte * 100)])).toEqual([
      ["A", 7, 10, 84],
      ["B", 3, 3, 9],
      ["C", 5, 5, 7],
    ]);
    const pre = l.clientes.find((c) => c.mensalidade === 0)!;
    expect([pre.faixa, pre.prePago]).toEqual(["B", true]);
    // a A vem primeiro na sala, depois a B, depois a C
    expect(l.clientes.filter((c) => c.faixa === "C").every((c) => c.posicao > 13)).toBe(true);
    const placa = l.placas.find((p) => p.sala === "Clientes")!;
    expect(placa.selo).toBe("15 ativos · A 84% · B 9% · C 7% · concentração");
    expect(placa.saude).toBe("amarelo");
    expect(placa.motivos.join(" ")).toMatch(/Concentração: Cliente Exemplo 1 tem 29% da receita/);
  });

  it("planta: três faixas lado a lado, a A à esquerda e maior, cadeiras na ordem A, B, C", () => {
    const p = montarPlanta({ Clientes: 25, "Clientes:A": 17, "Clientes:B": 3, "Clientes:C": 5 }, [["Clientes"]], { aspecto: 2 });
    expect(p.faixas.map((f) => f.faixa)).toEqual(["A", "B", "C"]);
    const [a, b, c] = p.faixas;
    expect(a!.x < b!.x && b!.x < c!.x).toBe(true);
    expect(a!.largura > b!.largura && a!.largura > c!.largura).toBe(true);
    expect(p.cadeiras).toHaveLength(25);
    const dentro = (k: number, f: typeof a) => p.cadeiras[k]!.x >= f!.x && p.cadeiras[k]!.x < f!.x + f!.largura;
    expect([dentro(0, a), dentro(16, a), dentro(17, b), dentro(19, b), dentro(20, c), dentro(24, c)]).toEqual([true, true, true, true, true, true]);
    // sem as faixas na contagem, a sala segue como era
    expect(montarPlanta({ Clientes: 25 }, [["Clientes"]], { aspecto: 2 }).faixas).toEqual([]);
  });
});
