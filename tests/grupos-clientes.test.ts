import { describe, expect, it } from "vitest";
import type { ClienteNaSala } from "@/lib/escritorio";
import { agruparClientes, GRUPOS_DE_CLIENTES, saudeDoGrupo } from "@/lib/grupos-clientes";

const cliente = (id: string, nome: string, mensalidade: number | null, desde: string | null = null): ClienteNaSala => ({
  id, nome, iniciais: nome.slice(0, 2), mensalidade, desde, tempo: desde ? "há 1 ano" : null, origem: "indicação", logo: null, posicao: 0, faixa: "C", prePago: false, posicaoNaFaixa: 0, ultimos: [], totalRegistros: 0,
});
const GRUPO = [{ nome: "Grupo Exemplo", membros: ["m1", "m2", "m3"] }];

describe("grupos de clientes", () => {
  it("junta os membros num boneco: MRR somado, faixa pela soma, lugar do membro de maior valor; os outros não mudam", () => {
    const { sala, grupoDe } = agruparClientes([cliente("m1", "Um Exemplo", 300, "10/01/2025"), cliente("m2", "Dois Exemplo", 850, "05/03/2024"), cliente("x", "Fora Exemplo", 900), cliente("m3", "Três Exemplo", 300)], GRUPO);
    expect(sala.map((c) => c.nome)).toEqual(["Fora Exemplo", "Grupo Exemplo"]);
    const g = sala[1]!;
    expect([g.id, g.mensalidade, g.faixa, g.desde, g.iniciais]).toEqual(["m2", 1450, "A", "05/03/2024", "GE"]);
    expect(g.grupo!.membros.map((m) => [m.nome, m.mensalidade])).toEqual([["Um Exemplo", 300], ["Dois Exemplo", 850], ["Três Exemplo", 300]]);
    expect(grupoDe.get("m3")).toBe(g);
    expect(grupoDe.has("x")).toBe(false);
  });

  it("com menos de 2 membros na sala, não agrupa; a lista padrão tem o grupo da Alt Digital com ids (não nomes)", () => {
    expect(agruparClientes([cliente("m1", "Um Exemplo", 300)], GRUPO).sala[0]!.nome).toBe("Um Exemplo");
    const alt = GRUPOS_DE_CLIENTES.find((g) => g.nome === "Alt Digital")!;
    expect(alt.membros.length).toBe(3);
    expect(alt.membros.every((m) => /^[0-9a-f-]{36}$/.test(m))).toBe(true);
  });

  it("aceita o nome do cliente na lista, sem ligar para maiúsculas e acentos", () => {
    const { sala } = agruparClientes([cliente("a", "Café Exemplo", 100), cliente("b", "Outro Exemplo", 200)], [{ nome: "G", membros: ["cafe exemplo", "b"] }]);
    expect(sala.map((c) => [c.nome, c.mensalidade])).toEqual([["G", 300]]);
  });

  it("saúde do grupo: a do membro em pior situação, com o nome dele", () => {
    const s = (cor: "verde" | "amarelo" | "vermelho", motivo: string) => ({ cor, automatica: cor, motivo, sinais: [], marcacao: null, contas: 0, avisos: [] });
    const m = (nome: string, saude?: ReturnType<typeof s>) => ({ id: nome, nome, mensalidade: 1, fatura: null, status: "ativo", saude });
    expect(saudeDoGrupo([m("A", s("verde", "Tudo certo")), m("B", s("vermelho", "fatura 10d")), m("C")])).toMatchObject({ cor: "vermelho", motivo: "B: fatura 10d" });
    expect(saudeDoGrupo([m("C")])).toBeUndefined();
  });
});
