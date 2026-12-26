import { describe, expect, it } from "vitest";
import { diasCorridosEntre, formatarDataCurta, formatarHora, formatarInteiro, haQuantoTempo, lerDataDoBanco } from "@/lib/formato";

describe("formato", () => {
  it("separa milhares com ponto", () => {
    expect(formatarInteiro(0)).toBe("0");
    expect(formatarInteiro(999)).toBe("999");
    expect(formatarInteiro(1825)).toBe("1.825");
    expect(formatarInteiro(252853)).toBe("252.853");
    expect(formatarInteiro(1234567890)).toBe("1.234.567.890");
    expect(formatarInteiro(-4200)).toBe("-4.200");
  });

  it("lê as formas de data que o banco devolve", () => {
    expect(lerDataDoBanco("2026-12-25T18:00:00+00:00")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
    expect(lerDataDoBanco("2026-12-25T18:00:00.123456+00:00")?.toISOString()).toBe("2026-12-25T18:00:00.123Z");
    expect(lerDataDoBanco("2026-12-25T18:00:00Z")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
    expect(lerDataDoBanco("2026-12-25T15:00:00-03:00")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
    expect(lerDataDoBanco("2026-12-25 15:00:00-03")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
    expect(lerDataDoBanco("2026-12-25T23:30:00+05:30")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
    // horário sem fuso é UTC
    expect(lerDataDoBanco("2026-12-25T18:00:00")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
    expect(lerDataDoBanco("2026-12-25T18:00")?.toISOString()).toBe("2026-12-25T18:00:00.000Z");
  });

  it("data sem horário vale pelo dia do calendário", () => {
    const dia = lerDataDoBanco("2026-12-25");
    expect(dia).not.toBeNull();
    expect(formatarDataCurta(dia!)).toBe("25 dez 2026");
    expect(formatarDataCurta(lerDataDoBanco("2026-01-01")!)).toBe("1 jan 2026");
  });

  it("recusa o que não é data", () => {
    for (const ruim of ["", "ontem", "25/12/2026", "2026-13-01", "2026-02-31", "2026-12-25T25:00:00Z", "2026-12-25T10:61:00Z", null, undefined, 5, {}, "x".repeat(50)]) {
      expect(lerDataDoBanco(ruim), String(ruim)).toBeNull();
    }
  });

  it("escreve data e hora no fuso de São Paulo", () => {
    // 02:30 UTC do dia 26 ainda é dia 25, 23:30, em São Paulo
    const instante = new Date("2026-12-26T02:30:00Z");
    expect(formatarDataCurta(instante)).toBe("25 dez 2026");
    expect(formatarHora(instante)).toBe("23:30");
    expect(formatarHora(new Date("2026-12-26T03:00:00Z"))).toBe("00:00");
    expect(formatarHora(new Date("2026-12-26T11:07:34Z"))).toBe("08:07");
    expect(formatarDataCurta(new Date("2026-03-01T12:00:00Z"))).toBe("1 mar 2026");
  });

  it("conta dias corridos pelo calendário de São Paulo", () => {
    const agora = new Date("2026-12-26T11:00:00Z"); // 08:00 do dia 26
    expect(diasCorridosEntre(new Date("2026-12-26T03:00:01Z"), agora)).toBe(0); // 00:00 do dia 26
    expect(diasCorridosEntre(new Date("2026-12-26T02:59:00Z"), agora)).toBe(1); // 23:59 do dia 25
    expect(diasCorridosEntre(new Date("2026-12-19T12:00:00Z"), agora)).toBe(7);
    expect(diasCorridosEntre(new Date("2026-06-12T15:00:00Z"), agora)).toBe(197);
    expect(diasCorridosEntre(new Date("2027-01-10T00:00:00Z"), agora)).toBe(0); // data no futuro não fica negativa
  });

  it("diz há quanto tempo em português", () => {
    expect(haQuantoTempo(0)).toBe("hoje");
    expect(haQuantoTempo(1)).toBe("ontem");
    expect(haQuantoTempo(2)).toBe("há 2 dias");
    expect(haQuantoTempo(59)).toBe("há 59 dias");
    expect(haQuantoTempo(60)).toBe("há 2 meses");
    expect(haQuantoTempo(197)).toBe("há 6 meses");
    expect(haQuantoTempo(729)).toBe("há 24 meses");
    expect(haQuantoTempo(730)).toBe("há 2 anos");
    expect(haQuantoTempo(4000)).toBe("há 10 anos");
  });
});
