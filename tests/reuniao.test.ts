import { describe, expect, it } from "vitest";
import { FILEIRAS, montarPlanta } from "../src/lib/planta";
import {
  custoDoUso,
  custoEstimadoDaReuniao,
  depoisDaFala,
  lerReuniao,
  passaDoTeto,
  pedidoDaFala,
  podeFechar,
  proximoAFalar,
  responsavelDa,
  textoDaDecisao,
  textoDoContexto,
  transcricaoNova,
  type Participante,
} from "../src/lib/reuniao";

const ps: Participante[] = [
  { id: 1, nome: "Direção", sala: "Direção", origem: "Direção", moderadora: true },
  { id: 2, nome: "Radar", sala: "Incubadora", origem: "Radar", moderadora: false },
  { id: 4, nome: "Instagram Reel", sala: "Conteúdo", origem: "Instagram Reel", moderadora: false },
];

describe("reunião: o ritmo", () => {
  it("cada um fala uma vez por rodada, sem a moderadora, e para na pausa", () => {
    let r = { participantes: ps, transcricao: transcricaoNova(), pauta: "Exemplo" };
    expect(proximoAFalar(r)?.nome).toBe("Radar");
    r = { ...r, transcricao: { ...r.transcricao, falas: [{ rodada: 1, quem: 2, nome: "Radar", texto: "a", custo: 0 }] } };
    expect(proximoAFalar(r)?.nome).toBe("Instagram Reel");
    expect(depoisDaFala(r).etapa).toBe("rodada");
    r = { ...r, transcricao: { ...r.transcricao, falas: [...r.transcricao.falas, { rodada: 1, quem: 4, nome: "Instagram Reel", texto: "b", custo: 0 }] } };
    expect(proximoAFalar(r)).toBeNull();
    expect(depoisDaFala(r).etapa).toBe("pausa");
    expect(podeFechar({ ...r.transcricao, etapa: "pausa" })).toBe(false);
    expect(podeFechar({ ...r.transcricao, etapa: "pausa", rodada: 2 })).toBe(true);
  });

  it("a réplica leva as falas anteriores e as suas considerações", () => {
    const t = { ...transcricaoNova(), rodada: 2, falas: [{ rodada: 1, quem: 2, nome: "Radar", texto: "Tenho 3 propostas.", custo: 0 }], consideracoes: [{ depoisDaRodada: 1, texto: "Quero números." }] };
    const texto = pedidoDaFala({ pauta: "Pauta X", participantes: ps, transcricao: t }, ps[2]!);
    expect(texto).toContain("Pauta X");
    expect(texto).toContain("Radar: Tenho 3 propostas.");
    expect(texto).toContain("Considerações do Gustavo depois da rodada 1: Quero números.");
    expect(texto).toContain("rodada 2, de réplica");
  });
});

describe("reunião: custo e teto", () => {
  it("custo real tirado do uso, no preço do modelo", () => {
    expect(custoDoUso({ input_tokens: 1_000_000, output_tokens: 0 })).toBeCloseTo(2);
    expect(custoDoUso({ input_tokens: 0, output_tokens: 100_000 })).toBeCloseTo(1);
    expect(custoDoUso({ input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: null })).toBeCloseTo(0.012);
  });
  it("estimativa de 2 participantes fica bem abaixo do teto, e o teto avisa ao passar", () => {
    const c = custoEstimadoDaReuniao([5000, 5000], "pauta");
    expect(c).toBeGreaterThan(0.02);
    expect(c).toBeLessThan(0.3);
    expect(passaDoTeto(0.9, 0.2)).toBe(true);
    expect(passaDoTeto(0.5, 0.2)).toBe(false);
  });
});

describe("reunião: textos e leitura", () => {
  it("o contexto diz quando o chat não tem dado", () => {
    expect(textoDoContexto({ participante: ps[1]!, registros: [], itens: [] })).toContain("ainda não gravou nada");
    const t = textoDoContexto({ participante: ps[1]!, registros: [{ tipo: "achado", texto: "5 ideias", quando: "1 dez" }], itens: ["falta: preço"] });
    expect(t).toContain("[1 dez, achado] 5 ideias");
    expect(t).toContain("falta: preço");
  });
  it("lê uma linha do banco com segurança e acha o responsável", () => {
    const r = lerReuniao({ id: 3, pauta: "P", participantes: ps, transcricao: { etapa: "parecer", rodada: 2, falas: "lixo" }, custo_usd: "0.1234", status: "x", criada_em: "2026-12-01" })!;
    expect(r.transcricao.falas).toEqual([]);
    expect(r.custo).toBeCloseTo(0.1234);
    expect(r.status).toBe("parecer");
    expect(lerReuniao({ pauta: "sem id" })).toBeNull();
    expect(responsavelDa({ responsavel: "instagram reel", texto: "x" }, ps)?.origem).toBe("Instagram Reel");
    expect(responsavelDa({ responsavel: "Ninguém", texto: "x" }, ps)?.nome).toBe("Direção");
    expect(textoDaDecisao(r, "Seguir.")).toContain("Participantes: Direção, Radar, Instagram Reel.");
  });
  it("a planta tem a sala de Reunião com a mesa e 10 lugares fora da lista normal", () => {
    const p = montarPlanta({ CEO: 1, Direção: 1 }, FILEIRAS.projetos.deitada);
    expect(p.salas.some((s) => s.sala === "Reunião")).toBe(true);
    expect(p.reuniao!.lugares).toHaveLength(10);
    expect(montarPlanta({ CEO: 1 }, FILEIRAS.negocio.deitada).reuniao).toBeNull();
    expect(p.lugares.some((l) => l.sala === "Reunião")).toBe(false);
  });
});
