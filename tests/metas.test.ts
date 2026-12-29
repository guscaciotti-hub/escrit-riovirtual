import { describe, expect, it } from "vitest";
import { montarPlacas, type Boneco, type DadosDasPlacas } from "@/lib/escritorio";
import { foraDaMeta, lerMeta, medirMeta, valorNoMes, type Meta } from "@/lib/metas";

const AGORA = new Date("2027-03-15T15:00:00Z");
const meta = (id: number, sala: string, indicador: string, valor: number, sentido: "minimo" | "maximo", extra: Record<string, unknown> = {}) =>
  lerMeta({ id, sala, indicador, valor_meta: valor, sentido, periodo: "mes", ativa: true, ...extra }) as Meta;

describe("metas", () => {
  it("a mensalidade sobe R$ 1.500 por mês a partir de jan/2027 até R$ 35.000", () => {
    const m = meta(5, "Financeiro", "mensalidade_ativa", 20000, "minimo", { subida_mensal: "1500", inicio: "2027-01-01", teto: 35000 });
    expect(valorNoMes(m, 2026, 12)).toBe(20000);
    expect(valorNoMes(m, 2027, 1)).toBe(20000);
    expect(valorNoMes(m, 2027, 3)).toBe(23000);
    expect(valorNoMes(m, 2027, 10)).toBe(33500);
    expect(valorNoMes(m, 2028, 6)).toBe(35000);
  });
  it("mede quanto está fora: mínimo e máximo", () => {
    expect(foraDaMeta(15, 15, "minimo")).toBe(0);
    expect(foraDaMeta(12, 15, "minimo")).toBeCloseTo(0.2);
    expect(foraDaMeta(1500, 1000, "maximo")).toBeCloseTo(0.5);
    expect(foraDaMeta(0, 1000, "maximo")).toBe(0);
    expect(lerMeta({ id: 1, sala: "X", indicador: "y", valor_meta: 1, sentido: "talvez" })).toBeNull();
  });
  it("recebido sem valor tem como meta a mensalidade ativa", () => {
    const m = medirMeta(meta(6, "Financeiro", "recebido_mes", 0, "minimo"), { recebido_mes: 9000, mensalidade_ativa: 10000 }, 2027, 3);
    expect([m.alvo, m.fora]).toEqual([10000, 0.1]);
  });
});

describe("cor da sala pelas metas", () => {
  const dados: DadosDasPlacas = { recebidoNoMes: 9000, mensalidadeAtiva: 23000, clientesAtivos: 12, faturasEmAberto: 0, maiorAtraso: 0, saidasNoMes: 1, leadsDoMes: 4, propostasDoMes: 2, fechadosNoMes: 2, perdaNoMes: 800, propostasDaSemana: 5 };
  const ok = (sala: string, extra: Partial<Boneco> = {}) => ({ id: 1, nome: "a", sala, saude: "verde", status: "ideia", totalPendencias: 0, ...extra }) as Boneco;
  const metas = [
    meta(1, "Clientes", "perda_saidas_mes", 1000, "maximo"),
    meta(2, "Clientes", "clientes_ativos", 15, "minimo"),
    meta(3, "Aquisição", "propostas_semana", 5, "minimo", { periodo: "semana" }),
    meta(4, "Aquisição", "fechados_mes", 2, "minimo"),
    meta(5, "Financeiro", "mensalidade_ativa", 20000, "minimo", { subida_mensal: 1500, inicio: "2027-01-01", teto: 35000 }),
    meta(7, "Incubadora", "frentes_em_teste", 2, "maximo"),
  ];
  const bonecos = [ok("Clientes"), ok("Aquisição"), ok("Financeiro"), ok("Incubadora", { status: "em_teste" }), ok("Incubadora", { id: 2, status: "em_teste" }), ok("Incubadora", { id: 3, status: "em_teste", saude: "vermelho" })];
  const placas = montarPlacas(bonecos, new Map(), dados, metas, AGORA);
  const placa = (s: string) => placas.find((p) => p.sala === s)!;

  it("verde com todas dentro, amarela até 20% fora, vermelha acima disso ou com chat parado", () => {
    expect(placa("Aquisição").saude).toBe("verde");
    // 12 clientes contra 15: 20% fora → amarela; saída no mês não pinta mais de vermelho
    expect(placa("Clientes").saude).toBe("amarelo");
    expect(placa("Financeiro").saude).toBe("verde");
    // 3 frentes contra máx. 2 (50%) e um chat parado
    expect(placa("Incubadora").saude).toBe("vermelho");
    expect(placa("Incubadora").motivos.join(" ")).toContain("50% fora");
    expect(placa("Incubadora").motivos.join(" ")).toContain("chat parado");
  });
  it("a placa mostra real / meta com o sinal; sala sem meta fica com a regra antiga", () => {
    const n = placa("Clientes").numeros;
    expect(n.find((x) => x.rotulo === "clientes ativos")).toMatchObject({ valor: "12", meta: "15", dentro: false });
    expect(n.find((x) => x.rotulo === "perda por saídas no mês")).toMatchObject({ meta: "máx. R$ 1.000,00", dentro: true });
    expect(placa("Financeiro").numeros.find((x) => x.rotulo === "mensalidade ativa")).toMatchObject({ meta: "R$ 23.000,00", dentro: true });
    expect(placa("Conteúdo").numeros.every((x) => x.meta === undefined)).toBe(true);
    expect(placa("Clientes").regra[0]).toBe("Meta de perda por saídas no mês: no máximo R$ 1.000,00.");
  });
});
