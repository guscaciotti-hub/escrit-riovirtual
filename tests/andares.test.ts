import { describe, expect, it } from "vitest";
import { ANDARES, andarDaSala, FILEIRAS, LARGURA_DA_DIRECAO, LARGURA_DO_CEO, larguraDaRetencao, montarPlanta, T } from "@/lib/planta";
import { dinheiroCurto, SALAS_DO_ESCRITORIO } from "@/lib/escritorio";

describe("dois andares", () => {
  it("Negócio e Projetos dividem as salas, sem faltar nem repetir", () => {
    expect(ANDARES.map((a) => a.salas.join(","))).toEqual(["CEO,Direção,Financeiro,Aquisição,Retenção,Clientes", "Conteúdo,Incubadora,Tecnologia,Reunião"]);
    expect([...ANDARES[0]!.salas, ...ANDARES[1]!.salas].sort()).toEqual([...SALAS_DO_ESCRITORIO, "Reunião"].sort());
    for (const a of ANDARES) for (const jeito of ["deitada", "emPe"] as const) expect(FILEIRAS[a.id][jeito].flat()).toEqual(a.salas);
    expect([andarDaSala("Retenção"), andarDaSala("Reunião")]).toEqual(["negocio", "projetos"]);
  });

  it("CEO, Direção e Retenção pela metade; o andar 1 cabe em 1920x1080", () => {
    expect([LARGURA_DO_CEO, LARGURA_DA_DIRECAO, larguraDaRetencao(0), larguraDaRetencao(2)]).toEqual([6, 7, 8, 8]);
    const p = montarPlanta({ CEO: 1, Direção: 1, Financeiro: 1, Aquisição: 3, Retenção: 2, Clientes: 25 }, FILEIRAS.negocio.deitada);
    expect(p.salas.map((s) => s.sala)).toEqual(["CEO", "Direção", "Financeiro", "Aquisição", "Retenção", "Clientes"]);
    // dois na Retenção, lado a lado, na mesma fileira e dentro da sala
    const ret = p.lugares.filter((l) => l.sala === "Retenção");
    const sala = p.salas.find((s) => s.sala === "Retenção")!;
    expect(ret).toHaveLength(2);
    expect(ret[0]!.y).toBe(ret[1]!.y);
    for (const l of ret) expect(l.x >= sala.x && l.x + T <= sala.x + sala.largura).toBe(true);
    // 1920x1080 a 100%: tirando o topo (56), a barra dos andares (~50) e as margens, sobra ~1890x960; a escala fica acima de 1
    const escala = Math.min(1890 / (p.colunas * T), 960 / (p.linhas * T));
    expect(escala).toBeGreaterThan(1);
    expect(p.reuniao).toBeNull();
  });

  it("selo curto do dinheiro", () => {
    expect([dinheiroCurto(18700), dinheiroCurto(3700), dinheiroCurto(900)]).toEqual(["R$ 18,7 mil", "R$ 3,7 mil", "R$ 900"]);
  });
});
