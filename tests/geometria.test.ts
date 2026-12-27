import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { acaso, calcular, disporRede, fatorDe, impulsoDe, type AreaDaRede, type Caixa, type Tamanho } from "../src/components/cerebro/geometria";

// A rede é montada com as áreas do arquivo de configuração de verdade; os números são exemplos ilustrativos.
const config = JSON.parse(readFileSync(path.join(import.meta.dirname, "../config/cerebro-areas.json"), "utf8")) as {
  areas: { id: string; nome: string; tabelas: unknown[] }[];
};

const areas: AreaDaRede[] = config.areas.map((a, i) => ({
  id: a.id,
  total: i === 2 ? 241_300 : i === 5 ? 0 : (i + 1) * 317,
  tabelas: a.tabelas.map((_, j) => ({
    chave: `${a.id}:${j}`,
    total: j === 0 && i === 7 ? null : i === 5 ? 0 : (j + 1) * 41 * (i + 1),
    estado: j === 0 && i === 7 ? ("erro" as const) : (i + j) % 3 === 0 ? ("vivo" as const) : ("parado" as const),
  })),
}));

/** Tamanho aproximado do rótulo de cada área: nome em cima, total embaixo. */
const rotulos = (larguraDaLetra: number, altura: number): Tamanho[] => config.areas.map((a) => ({ w: Math.ceil(Math.max(a.nome.length, 7) * larguraDaLetra), h: altura }));

const TELAS = [
  { nome: "celular em pé", W: 390, H: 600, caps: rotulos(7.4, 32) },
  { nome: "celular pequeno", W: 320, H: 440, caps: rotulos(7.4, 32) },
  { nome: "tablet", W: 768, H: 860, caps: rotulos(8.4, 38) },
  { nome: "computador", W: 1040, H: 844, caps: rotulos(8.4, 38) },
  { nome: "computador largo e baixo", W: 1500, H: 560, caps: rotulos(8.4, 38) },
];

const sobrepoe = (a: Caixa, b: Caixa) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const dentro = (c: Caixa, W: number, H: number) => c.x >= 0 && c.y >= 0 && c.x + c.w <= W && c.y + c.h <= H;
const finitos = (texto: string) => !/NaN|Infinity|undefined/.test(texto);

describe("acaso", () => {
  it("devolve sempre o mesmo número entre 0 e 1 para a mesma chave", () => {
    const a = acaso("financeiro", "ang");
    expect(a).toBe(acaso("financeiro", "ang"));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
    expect(acaso("financeiro", "outro")).not.toBe(a);
  });
});

describe("disporRede", () => {
  for (const tela of TELAS) {
    describe(tela.nome, () => {
      const geo = disporRede(areas, tela.W, tela.H, tela.caps);

      it("põe um nó por área, na ordem do arquivo", () => {
        expect(geo.nos.map((no) => no.id)).toEqual(areas.map((a) => a.id));
        expect(geo.W).toBe(tela.W);
        expect(geo.H).toBeGreaterThanOrEqual(tela.H);
        expect(geo.rola).toBe(geo.H > tela.H);
      });

      it("desenha uma ponta por tabela, sem número quebrado", () => {
        for (const [i, no] of geo.nos.entries()) {
          expect(no.pontas.map((p) => p.chave).sort()).toEqual(areas[i]!.tabelas.map((t) => t.chave).sort());
          expect(finitos(no.ax.linha) && finitos(no.ax.fita)).toBe(true);
          expect(no.pontas.every((p) => finitos(p.d) && Number.isFinite(p.x + p.y + p.rp))).toBe(true);
          expect(Number.isFinite(no.x + no.y + no.r + no.ax.comprimento)).toBe(true);
          expect(no.r).toBeGreaterThan(0);
          expect(no.ax.comprimento).toBeGreaterThan(0);
        }
      });

      it("mantém corpos e rótulos dentro do palco", () => {
        for (const no of geo.nos) {
          expect(dentro(no.rot, geo.W, geo.H), `rótulo de ${no.id}`).toBe(true);
          expect(dentro({ x: no.x - no.r, y: no.y - no.r, w: no.r * 2, h: no.r * 2 }, geo.W, geo.H), `corpo de ${no.id}`).toBe(true);
        }
      });

      it("não põe um rótulo em cima de outro, nem em cima do centro", () => {
        const centro: Caixa = { x: geo.cx - geo.m.Rc, y: geo.cy - geo.m.Rc, w: geo.m.Rc * 2, h: geo.m.Rc * 2 };
        for (const [i, a] of geo.nos.entries()) {
          expect(sobrepoe(a.rot, centro), `rótulo de ${a.id} sobre o centro`).toBe(false);
          for (const b of geo.nos.slice(i + 1)) expect(sobrepoe(a.rot, b.rot), `rótulos de ${a.id} e ${b.id}`).toBe(false);
        }
      });

      it("deixa o meio de cada área livre para o toque", () => {
        // O toque de teste cai no meio da caixa da área: nenhuma outra caixa pode cobrir esse ponto.
        for (const a of geo.nos) {
          const meio = { x: a.caixa.x + a.caixa.w / 2, y: a.caixa.y + a.caixa.h / 2 };
          const depois = geo.nos.slice(a.indice + 1).filter((b) => meio.x >= b.caixa.x && meio.x <= b.caixa.x + b.caixa.w && meio.y >= b.caixa.y && meio.y <= b.caixa.y + b.caixa.h);
          expect(depois.map((b) => b.id), `meio de ${a.id}`).toEqual([]);
        }
      });

      it("dá sempre o mesmo desenho para os mesmos dados", () => {
        expect(disporRede(areas, tela.W, tela.H, tela.caps)).toEqual(geo);
      });
    });
  }

  it("aguenta uma rede sem áreas", () => {
    const geo = disporRede([], 800, 600, []);
    expect(geo.nos).toEqual([]);
    expect(Number.isFinite(geo.cx + geo.cy)).toBe(true);
  });

  it("aguenta uma área só, sem tabelas", () => {
    const geo = calcular([{ id: "sozinha", total: 0, tabelas: [] }], 800, 600, [{ w: 60, h: 38 }], fatorDe(800, 600));
    expect(geo.nos).toHaveLength(1);
    expect(geo.nos[0]!.pontas).toEqual([]);
    expect(finitos(geo.nos[0]!.ax.linha)).toBe(true);
  });
});

describe("impulsoDe", () => {
  it("devolve um impulso com medidas finitas e igual a cada chamada", () => {
    const impulso = impulsoDe("campanhas", 240, 3, 0.6);
    expect(impulso).toEqual(impulsoDe("campanhas", 240, 3, 0.6));
    for (const valor of [impulso.deCabeca, impulso.ateCabeca, impulso.deCauda, impulso.ateCauda, impulso.duracao, impulso.atrasoFaisca]) {
      expect(Number.isFinite(valor)).toBe(true);
    }
    expect(impulso.duracao).toBeGreaterThan(0);
    expect([1, 2, 3]).toContain(impulso.faisca);
    expect(finitos(impulso.tracoCabeca) && finitos(impulso.tracoCauda)).toBe(true);
  });

  it("área com mais tabelas vivas pulsa mais depressa ou igual", () => {
    expect(impulsoDe("leads", 240, 6, 0.6).duracao).toBeLessThanOrEqual(impulsoDe("leads", 240, 1, 0.6).duracao);
  });
});
