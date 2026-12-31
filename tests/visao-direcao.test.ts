import { describe, expect, it } from "vitest";
import { dataIsoEmSaoPaulo } from "@/lib/formato";
import { corDaVisao, lerVisaoDaDirecao, visaoMaisRecente } from "@/lib/visao-direcao";

const dia = (d: Date) => dataIsoEmSaoPaulo(d);
const TEXTO = "Visão da Direção 31/12: HUMOR AMARELO — caixa estável, sem call ainda | Aquisição: A — 3% de resposta | Retenção: V — nenhum vermelho | Financeiro: V — 0 vencidas | Operação: R — agente parado | Insight: dobrar o follow-up | Alerta: sem call há 7 dias";

describe("Visão da Direção", () => {
  it("lê humor, frase, as 4 áreas com motivo, insight, alerta e a data", () => {
    const v = lerVisaoDaDirecao(TEXTO, new Date("2026-12-31T12:00:00Z"), "2026-12-31", dia)!;
    expect([v.data, v.humor, v.frase, v.insight, v.alerta, v.desatualizada]).toEqual(["31/12", "amarelo", "caixa estável, sem call ainda", "dobrar o follow-up", "sem call há 7 dias", false]);
    expect(v.areas.map((a) => [a.area, a.cor, a.motivo])).toEqual([
      ["Aquisição", "amarelo", "3% de resposta"],
      ["Retenção", "verde", "nenhum vermelho"],
      ["Financeiro", "verde", "0 vencidas"],
      ["Operação", "vermelho", "agente parado"],
    ]);
    expect([corDaVisao("VERMELHO"), corDaVisao("a"), corDaVisao("azul")]).toEqual(["vermelho", "amarelo", null]);
  });

  it("de ontem vale; de antes de ontem fica desatualizada; virada do ano", () => {
    expect(lerVisaoDaDirecao(TEXTO.replace("31/12", "30/12"), new Date("2026-12-30T12:00:00Z"), "2026-12-31", dia)!.desatualizada).toBe(false);
    expect(lerVisaoDaDirecao(TEXTO.replace("31/12", "29/12"), new Date("2026-12-29T12:00:00Z"), "2026-12-31", dia)!.desatualizada).toBe(true);
    expect(lerVisaoDaDirecao(TEXTO, new Date("2027-01-01T12:00:00Z"), "2027-01-01", dia)!.desatualizada).toBe(false);
  });

  it("pega a mais recente da origem Direção; outras origens e textos não contam", () => {
    const r = (origem: string, texto: string, quando: string) => ({ origem, texto, created_at: quando });
    const v = visaoMaisRecente([r("Direção", TEXTO.replace("AMARELO", "VERDE"), "2026-12-30T10:00:00Z"), r("Direção", TEXTO, "2026-12-31T10:00:00Z"), r("Financeiro", TEXTO.replace("AMARELO", "VERMELHO"), "2026-12-31T11:00:00Z"), r("Direção", "Outra coisa", "2026-12-31T12:00:00Z")], "2026-12-31", dia);
    expect(v!.humor).toBe("amarelo");
    expect(visaoMaisRecente([], "2026-12-31", dia)).toBeNull();
  });
});
