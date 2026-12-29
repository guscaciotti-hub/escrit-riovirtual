import { describe, expect, it } from "vitest";
import { contagemVazia, estadoDoTermometro, lerEscritorio, somarProposta, valorEmReais } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo
const AGORA = new Date("2026-12-28T15:00:00Z");
const diasAtras = (n: number) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();

describe("termômetro de performance da Aquisição", () => {
  it("conta pelo começo do texto, soma convites e o valor fechado", () => {
    const c = contagemVazia();
    for (const t of ["Proposta enviada: site", "Convites enviados: 12 no LinkedIn", "proposta respondida: pediu ajuste", "Call agendada: quinta", "Proposta fechada: landing, R$ 1.500,00/mês", "Proposta perdida: preço", "Outra coisa: x"]) somarProposta(c, t);
    expect(c).toEqual({ enviadas: 13, respondidas: 1, calls: 1, fechadas: 1, perdidas: 1, reais: 1500, comPdf: 0 });
    expect([valorEmReais("R$ 1.500"), valorEmReais("R$1500.50"), valorEmReais("R$ 2.000,5"), valorEmReais("sem valor")]).toEqual([1500, 1500.5, 2000.5, 0]);
  });

  it("a cor: aprendendo antes de 14 dias; verde com fechada; amarelo com resposta ou call; vermelho só envios", () => {
    const c = contagemVazia();
    expect(estadoDoTermometro(c, null)).toBe("aprendendo");
    expect(estadoDoTermometro({ ...c, fechadas: 1 }, 13)).toBe("aprendendo");
    expect(estadoDoTermometro({ ...c, fechadas: 1 }, 14)).toBe("verde");
    expect(estadoDoTermometro({ ...c, calls: 1 }, 20)).toBe("amarelo");
    expect(estadoDoTermometro({ ...c, enviadas: 9 }, 20)).toBe("vermelho");
  });

  it("leitura: 7 e 30 dias por boneco, e a placa com o total da sala e quem trouxe mais R$ no mês", async () => {
    const p = (id: number, nome: string, sala = "Aquisição") => ({ id, nome, sala, mesa: null, bloco_id: null, origem: nome, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const r = (id: number, origem: string, texto: string, dias: number) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: diasAtras(dias) });
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [p(1, "Canal A"), p(2, "Canal B"), p(3, "Canal C")] },
      cerebro_registros: {
        linhas: 6,
        registros: [
          r(1, "Canal A", "Proposta fechada: R$ 2.000/mês", 2),
          r(2, "Canal A", "Proposta enviada: x", 5),
          r(3, "Canal A", "Proposta enviada: y", 20),
          r(4, "Canal B", "Convites enviados: 30", 3),
          r(5, "Canal B", "Proposta enviada: z", 40),
          r(6, "Canal C", "Proposta enviada: w", 2),
        ],
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    const t = (id: number) => l.bonecos.find((b) => b.id === id)!.termometro!;
    expect([t(1).estado, t(1).d7.enviadas, t(1).d30.enviadas, t(1).d30.reais, t(1).reaisNoMes]).toEqual(["verde", 1, 2, 2000, 2000]);
    expect([t(2).estado, t(2).d30.enviadas]).toEqual(["vermelho", 30]);
    expect(t(3).estado).toBe("aprendendo");
    const placa = Object.fromEntries(l.placas.find((x) => x.sala === "Aquisição")!.numeros.map((n) => [n.rotulo, n.valor]));
    expect(placa["da sala em 7 dias (enviadas · respondidas · calls · fechadas)"]).toBe("32 · 0 · 0 · 1");
    expect(placa["mais R$ no mês: Canal A"]).toBe("R$ 2.000,00");
  });
});
