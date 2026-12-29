import { describe, expect, it } from "vitest";
import { contagemLinkedInVazia, ehAgenteLinkedIn, ehDiaUtil, estadoDaTaxaLinkedIn, lerEscritorio, somarLinkedIn } from "@/lib/escritorio";
import { sentarBonecos } from "@/components/escritorio/mapa";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo. 28/12/2026 é segunda; 15h UTC = 12h em São Paulo.
const AGORA = new Date("2026-12-28T15:00:00Z");
const horasAtras = (n: number) => new Date(AGORA.getTime() - n * 3_600_000).toISOString();
const diasAtras = (n: number) => horasAtras(n * 24);
const O = "Agente LinkedIn Parceiros";

describe("painel do Agente LinkedIn Parceiros", () => {
  it("quem é o agente e como cada texto conta", () => {
    expect(ehAgenteLinkedIn({ sala: "Aquisição", nome: O, origens: [] })).toBe(true);
    expect(ehAgenteLinkedIn({ sala: "Aquisição", nome: "Automação LinkedIn", origens: ["ATUOMACAO LINKEDIN RODAR"] })).toBe(false);
    const c = contagemLinkedInVazia();
    for (const t of [
      "Convite enviado: LinkedIn — Pessoa Exemplo",
      "Convite aceito: LinkedIn — Pessoa Exemplo",
      "Mensagem enviada: LinkedIn — Pessoa Exemplo (toque 2)",
      "Mensagem enviada: LinkedIn — Pessoa Exemplo",
      "PDF enviado: LinkedIn — Pessoa Exemplo",
      "Proposta respondida: LinkedIn — Pessoa Exemplo",
      "Call agendada: LinkedIn — Pessoa Exemplo",
      "Proposta fechada: LinkedIn — Pessoa Exemplo — R$1.500/mês",
      "Proposta perdida: LinkedIn — Pessoa Exemplo",
    ])
      expect(somarLinkedIn(c, t)).toBe(true);
    expect(somarLinkedIn(c, "Proposta enviada: Workana — Site")).toBe(false);
    expect(c).toEqual({ convites: 1, aceites: 1, mensagens: 2, toques: [0, 1, 0], pdfs: 1, respostas: 1, calls: 1, fechadas: 1, perdidas: 1, reais: 1500 });
    expect([estadoDaTaxaLinkedIn(19, 10), estadoDaTaxaLinkedIn(20, 3), estadoDaTaxaLinkedIn(20, 2), estadoDaTaxaLinkedIn(20, 1)]).toEqual(["aprendendo", "verde", "amarelo", "vermelho"]);
    expect([ehDiaUtil("2026-12-28"), ehDiaUtil("2026-12-27"), ehDiaUtil("2026-12-26")]).toEqual([true, false, false]);
  });

  it("leitura: Hoje, 7 dias, 30 dias, Total, taxas, rodada e o termômetro pela taxa de resposta", async () => {
    const p = (id: number, nome: string, origem = nome) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const r = (id: number, texto: string, quando: string) => ({ id, sala_id: null, origem: O, bloco: "Evoluze", tipo: "resultado", texto, created_at: quando });
    const convites = Array.from({ length: 40 }, (_, i) => r(100 + i, `Convite enviado: LinkedIn — Pessoa ${i}`, diasAtras(i < 5 ? 0.1 : i < 15 ? 3 : 40)));
    const aceites = Array.from({ length: 20 }, (_, i) => r(200 + i, `Convite aceito: LinkedIn — Pessoa ${i}`, diasAtras(i < 2 ? 0.1 : 10)));
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 2, registros: [p(11, "Automação LinkedIn", "ATUOMACAO LINKEDIN RODAR"), p(31, O)] },
      cerebro_registros: {
        linhas: 70,
        registros: [
          ...convites,
          ...aceites,
          r(1, "Rodada automática: LinkedIn 26/12 — 5 convites; erro no login", diasAtras(2)),
          r(2, "Proposta respondida: LinkedIn — Pessoa 1", horasAtras(1)),
          r(3, "Proposta respondida: LinkedIn — Pessoa 2", diasAtras(5)),
          r(4, "Call agendada: LinkedIn — Pessoa 1", horasAtras(1)),
          r(5, "Proposta fechada: LinkedIn — Pessoa 2 — R$2.000/mês", diasAtras(4)),
          r(6, "Mensagem enviada: LinkedIn — Pessoa 3 — toque 1", diasAtras(1)),
        ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    const ag = l.bonecos.find((b) => b.id === 31)!.termometro!;
    const d = ag.linkedin!;
    expect([d.hoje.convites, d.d7.convites, d.d30.convites, d.total.convites]).toEqual([5, 15, 15, 40]);
    expect([d.hoje.aceites, d.d30.aceites, d.total.aceites, d.hoje.respostas, d.total.respostas, d.total.calls, d.total.fechadas, d.total.reais]).toEqual([2, 20, 20, 1, 2, 1, 1, 2000]);
    expect(d.d7.toques).toEqual([1, 0, 0]);
    expect([d.taxaDeAceite, d.taxaDeResposta, d.taxaDeCall]).toEqual([0.5, 0.1, 0.5]);
    expect([d.estadoDoAceite, d.estadoDaResposta, ag.estado]).toEqual(["verde", "amarelo", "amarelo"]);
    // houve convites hoje: está rodando, mesmo sem a linha da rodada de hoje
    expect([d.ultima?.problema, Boolean(d.ultimoHoje), d.naoRodouHoje]).toEqual([true, true, false]);
    // o boneco antigo segue como estava, sem o painel
    expect(l.bonecos.find((b) => b.id === 11)!.termometro?.linkedin).toBeUndefined();
  });

  it("na Aquisição, os agentes sentam nas primeiras mesas", () => {
    const b = (id: number, nome: string) => ({ id, nome, sala: "Aquisição" }) as never;
    const lugares = [0, 1, 2, 3].map((k) => ({ sala: "Aquisição", x: k * 100, y: 0, olhaParaCima: false }));
    const { sentados } = sentarBonecos([b(10, "Workana (chat)"), b(11, "Automação LinkedIn"), b(30, "Agente de Propostas"), b(31, O)], 2, lugares);
    expect(sentados.map((s) => s.boneco.id)).toEqual([30, 31, 10, 11]);
  });
});
