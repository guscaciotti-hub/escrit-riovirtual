import { describe, expect, it } from "vitest";
import configReal from "../config/cerebro-areas.json";
import { conferirConfigCerebro } from "@/lib/config-cerebro";

const minima = () => ({
  centro: "Direção",
  vivoAteDias: 7,
  areas: [{ id: "financeiro", nome: "Financeiro", tabelas: [{ tabela: "clientes", nome: "Clientes", data: "created_at" }] }],
});

function problemasDe(bruto: unknown): string[] {
  const r = conferirConfigCerebro(bruto);
  return r.ok ? [] : r.problemas;
}

describe("arquivo de áreas", () => {
  it("o arquivo do repositório é válido", () => {
    const r = conferirConfigCerebro(configReal);
    expect(r.ok ? [] : r.problemas).toEqual([]);
    if (!r.ok) return;
    expect(r.config.centro).toBe("Direção");
    expect(r.config.areas.map((a) => a.nome)).toEqual([
      "Financeiro", "Campanhas", "Prospecção", "Leads", "Operação", "Conteúdo", "Produtos", "Time", "Chats",
    ]);
    const tabelas = r.config.areas.flatMap((a) => a.tabelas);
    expect(tabelas).toHaveLength(49);
    expect(tabelas.filter((t) => t.grande).map((t) => t.tabela)).toEqual(["cnpj_estab"]);
    expect(tabelas.filter((t) => t.data === null).map((t) => t.tabela)).toEqual(["kanban_checklists", "kanban_checklist_itens"]);
  });

  it("nenhum nome de tela do arquivo real é o nome técnico da tabela", () => {
    const r = conferirConfigCerebro(configReal);
    if (!r.ok) throw new Error("config inválida");
    for (const t of r.config.areas.flatMap((a) => a.tabelas)) {
      expect(t.nome, t.tabela).not.toBe(t.tabela);
      expect(t.nome, t.tabela).not.toMatch(/_/);
    }
  });

  it("aceita a configuração mínima e preenche os opcionais", () => {
    const r = conferirConfigCerebro(minima());
    expect(r).toEqual({
      ok: true,
      config: {
        centro: "Direção",
        vivoAteDias: 7,
        areas: [{ id: "financeiro", nome: "Financeiro", tabelas: [{ tabela: "clientes", nome: "Clientes", data: "created_at", grande: false }] }],
      },
    });
  });

  it("aceita tabela sem coluna de data e tabela grande", () => {
    const c = minima();
    c.areas[0]!.tabelas.push({ tabela: "itens", nome: "Itens", data: null } as never);
    c.areas[0]!.tabelas.push({ tabela: "empresas", nome: "Empresas", data: "updated_at", grande: true } as never);
    const r = conferirConfigCerebro(c);
    expect(r.ok && r.config.areas[0]!.tabelas.map((t) => [t.data, t.grande])).toEqual([["created_at", false], [null, false], ["updated_at", true]]);
  });

  it("recusa nome de tabela ou de coluna que não seja só um nome", () => {
    for (const ruim of ["clientes?select=*", "clientes;drop", "Clientes", "public.clientes", "cli entes", "", "../x", "clientes%20", "1clientes", "a".repeat(64)]) {
      const c = minima();
      c.areas[0]!.tabelas[0]!.tabela = ruim;
      expect(problemasDe(c).join(" "), ruim).toMatch(/"tabela" precisa ser o nome da tabela/);
    }
    for (const ruim of ["created_at.desc", "created_at,id", "Created_At", "", "data de criação"]) {
      const c = minima();
      c.areas[0]!.tabelas[0]!.data = ruim;
      expect(problemasDe(c).join(" "), ruim).toMatch(/"data" precisa ser o nome da coluna/);
    }
  });

  it("recusa tabela repetida, mesmo em áreas diferentes, e id de área repetido", () => {
    const c = minima();
    c.areas.push({ id: "financeiro", nome: "Outra", tabelas: [{ tabela: "clientes", nome: "Clientes de novo", data: "created_at" }] });
    const problemas = problemasDe(c).join("\n");
    expect(problemas).toMatch(/"id" "financeiro" já foi usado/);
    expect(problemas).toMatch(/já aparece em Área 1 \(Financeiro\), tabela 1 \(Clientes\)/);
  });

  it("diz onde está cada problema", () => {
    const problemas = problemasDe({
      centro: "",
      vivoAteDias: 0,
      areas: [
        { id: "Financeiro!", nome: "Financeiro", tabelas: [] },
        { id: "ok", nome: "", tabelas: [{ tabela: "x", nome: "", data: 3, grande: "sim" }] },
        "texto solto",
      ],
    });
    expect(problemas).toEqual(expect.arrayContaining([
      expect.stringMatching(/"centro"/),
      expect.stringMatching(/"vivoAteDias"/),
      expect.stringMatching(/^Área 1 \(Financeiro\): o "id"/),
      expect.stringMatching(/^Área 1 \(Financeiro\): "tabelas" precisa/),
      expect.stringMatching(/^Área 2: falta o "nome"/),
      expect.stringMatching(/^Área 2, tabela 1: falta o "nome"/),
      expect.stringMatching(/^Área 2, tabela 1: "data"/),
      expect.stringMatching(/^Área 2, tabela 1: "grande"/),
      expect.stringMatching(/^Área 3: precisa ser um objeto/),
    ]));
  });

  it("recusa o que não é objeto, lista vazia e excesso de áreas", () => {
    expect(problemasDe(null)).toHaveLength(1);
    expect(problemasDe([])).toHaveLength(1);
    expect(problemasDe({ centro: "Direção", vivoAteDias: 7, areas: [] }).join(" ")).toMatch(/pelo menos uma área/);
    const muitas = { centro: "Direção", vivoAteDias: 7, areas: Array.from({ length: 25 }, (_, i) => ({ id: `a${i}`, nome: `A${i}`, tabelas: [{ tabela: `t${i}`, nome: `T${i}`, data: null }] })) };
    expect(problemasDe(muitas).join(" ")).toMatch(/limite é 24/);
  });
});
