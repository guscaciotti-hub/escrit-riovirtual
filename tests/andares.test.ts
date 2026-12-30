import { describe, expect, it } from "vitest";
import { ANDARES, andarDaSala, FILEIRAS, LARGURA_DA_DIRECAO, LARGURA_DO_CEO, larguraDaRetencao, montarPlanta, T } from "@/lib/planta";
import { dinheiroCurto, SALAS_DO_ESCRITORIO } from "@/lib/escritorio";

describe("dois andares", () => {
  it("Negócio e Projetos dividem as salas, sem faltar nem repetir", () => {
    expect(ANDARES.map((a) => a.salas.join(","))).toEqual(["CEO,Direção,Financeiro,Aquisição,Retenção,Clientes", "Conteúdo,Incubadora,Tecnologia,Reunião"]);
    expect([...ANDARES[0]!.salas, ...ANDARES[1]!.salas].sort()).toEqual([...SALAS_DO_ESCRITORIO, "Reunião"].sort());
    // a Retenção não tem sala própria: os líderes dela sentam na zona dos líderes da sala Clientes
    for (const a of ANDARES) for (const jeito of ["deitada", "emPe"] as const) expect(FILEIRAS[a.id][jeito].flat()).toEqual(a.salas.filter((x) => x !== "Retenção"));
    expect([andarDaSala("Retenção"), andarDaSala("Reunião")]).toEqual(["negocio", "projetos"]);
  });

  it("CEO e Direção pela metade, líderes da Retenção na sala Clientes; o andar 1 cabe em 1920x1080", () => {
    expect([LARGURA_DO_CEO, LARGURA_DA_DIRECAO, larguraDaRetencao(0), larguraDaRetencao(2)]).toEqual([6, 7, 8, 8]);
    const p = montarPlanta({ CEO: 1, Direção: 1, Financeiro: 1, Aquisição: 3, Retenção: 1, "Clientes:lideres": 2, Clientes: 25 }, FILEIRAS.negocio.deitada);
    expect(p.salas.map((s) => s.sala)).toEqual(["CEO", "Direção", "Financeiro", "Aquisição", "Clientes"]);
    // dois lugares de líder, lado a lado, dentro da zona dos líderes, à esquerda de todas as cadeiras
    const ret = p.lugares.filter((l) => l.sala === "Retenção");
    const sala = p.salas.find((s) => s.sala === "Clientes")!;
    const zona = p.zonaDosLideres!;
    expect(ret).toHaveLength(2);
    expect(ret[0]!.y).toBe(ret[1]!.y);
    for (const l of ret) expect(l.x >= zona.x && l.x + T <= zona.x + zona.largura && l.x >= sala.x).toBe(true);
    for (const c of p.cadeiras) expect(c.x).toBeGreaterThan(zona.x + zona.largura);
    expect(p.cadeiras).toHaveLength(25);
    // 1920x1080 a 100%: tirando o topo (56), a barra dos andares (~50) e as margens, sobra ~1890x960; a escala fica acima de 1
    const escala = Math.min(1890 / (p.colunas * T), 960 / (p.linhas * T));
    expect(escala).toBeGreaterThan(1);
    expect(p.reuniao).toBeNull();
  });

  it("selo curto do dinheiro", () => {
    expect([dinheiroCurto(18700), dinheiroCurto(3700), dinheiroCurto(900)]).toEqual(["R$ 18,7 mil", "R$ 3,7 mil", "R$ 900"]);
  });
});

describe("encaixe do andar Negócio", () => {
  const quantos = { CEO: 1, Direção: 1, Financeiro: 1, Aquisição: 4, Retenção: 1, "Clientes:lideres": 2, Clientes: 15 };
  const p = montarPlanta(quantos, FILEIRAS.negocio.deitada, { aspecto: 1888 / 955 });
  const sala = (n: string) => p.salas.find((s) => s.sala === n)!;

  it("vai de ponta a ponta, na forma da área", () => {
    const cima = FILEIRAS.negocio.deitada[0]!.map(sala);
    expect(cima[0]!.x).toBe(0);
    expect(cima.at(-1)!.x + cima.at(-1)!.largura).toBe(p.colunas * 32);
    expect(sala("Clientes").largura).toBe(p.colunas * 32);
    expect(Math.abs(p.colunas / p.linhas - 1888 / 955)).toBeLessThan(0.15);
  });

  it("fileira de cima com a mesma altura e larguras pelos bonecos", () => {
    const alturas = new Set(FILEIRAS.negocio.deitada[0]!.map((n) => sala(n).altura));
    expect(alturas.size).toBe(1);
    expect(sala("Aquisição").largura).toBeGreaterThan(sala("Financeiro").largura);
    expect(sala("Financeiro").largura).toBeGreaterThan(sala("CEO").largura);
  });

  it("corredor de 1 peça e Clientes com mais colunas que linhas", () => {
    expect(sala("Clientes").y - (sala("CEO").y + sala("CEO").altura)).toBe(32);
    const linhas = new Set(p.cadeiras.map((c) => c.y)).size;
    const colunas = new Set(p.cadeiras.map((c) => c.x)).size;
    expect(colunas).toBeGreaterThan(linhas);
  });

  it("todo boneco tem lugar", () => {
    expect(p.lugares.length).toBe(1 + 1 + 1 + 4 + 2);
    expect(p.cadeiras.length).toBe(15);
  });
});
