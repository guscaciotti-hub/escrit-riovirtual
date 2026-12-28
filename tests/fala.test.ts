import { describe, expect, it } from "vitest";
import { blocosDeFala, paraFala } from "../src/lib/fala";

describe("texto para a voz", () => {
  it("escreve dinheiro, porcentagem e números como uma pessoa fala", () => {
    expect(paraFala("Mensalidade de R$ 18.700 em 15 clientes, com um valendo 29%.")).toBe("Mensalidade de 18 mil e 700 reais em 15 clientes, com um valendo 29 por cento.");
    expect(paraFala("saíram 2 clientes (R$ 1.500) em 30 dias")).toBe("saíram 2 clientes, mil e 500 reais, em 30 dias");
    expect(paraFala("R$ 35 mil levaria 5 anos; uns R$ 260 por mês")).toBe("35 mil reais levaria 5 anos, uns 260 reais por mês");
    expect(paraFala("R$ 10.750 e R$ 1.234,50")).toBe("10 mil 750 reais e mil 234 reais e 50 centavos");
    expect(paraFala("Nota 41/100: bom")).toBe("Nota 41 de 100. bom");
  });
  it("junta frases curtas em blocos de até ~220 letras", () => {
    const b = blocosDeFala("Uma. Duas. " + "x".repeat(230) + ". Três.");
    expect(b[0]).toBe("Uma. Duas.");
    expect(b).toHaveLength(3);
  });
});
