import { describe, expect, it } from "vitest";
import { diasDoPeriodo, lerEscritorio, lerRodadaGoogle, montarPainelDaAquisicao, plataformaDoTexto, siteDoTexto, somarGoogle, contagemGoogleVazia, tipoNaSala } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo. 29/12/2026, 15h UTC = 12h em São Paulo.
const AGORA = new Date("2026-12-29T15:00:00Z");
const horasAtras = (n: number) => new Date(AGORA.getTime() - n * 3_600_000);
const diasAtras = (n: number) => horasAtras(n * 24);

describe("painel da sala Aquisição", () => {
  it("classifica pelo começo do texto e ignora rodadas e decisões", () => {
    const tipos = ["Proposta enviada: Workana — X", "Abordagem enviada: Instagram — @a", "Convite enviado: LinkedIn — P", "Mensagem enviada: LinkedIn — P", "PDF enviado: LinkedIn — P", "Proposta respondida: Instagram — @a", "Call agendada: LinkedIn — P", "Proposta fechada: Workana — X — R$1.500/mês", "Proposta perdida: Workana — X", "Rodada automática: Instagram — 15 abordagens", "29/12: tarefa agendada criada"].map((t) => tipoNaSala(t)?.tipo ?? null);
    expect(tipos).toEqual(["envio", "envio", "envio", "seguimento", "seguimento", "resposta", "call", "fechada", "perdida", null, null]);
  });

  it("períodos e o anterior equivalente, no calendário de São Paulo", () => {
    expect(diasDoPeriodo("hoje", AGORA)).toEqual({ atual: ["2026-12-29", "2026-12-29"], anterior: ["2026-12-28", "2026-12-28"] });
    expect(diasDoPeriodo("ontem", AGORA)).toEqual({ atual: ["2026-12-28", "2026-12-28"], anterior: ["2026-12-27", "2026-12-27"] });
    expect(diasDoPeriodo("d7", AGORA)).toEqual({ atual: ["2026-12-23", "2026-12-29"], anterior: ["2026-12-16", "2026-12-22"] });
    expect(diasDoPeriodo("d30", AGORA).anterior).toEqual(["2026-10-31", "2026-11-29"]);
  });

  it("soma todos os agentes, por período, com o anterior e o status de hoje", () => {
    const r = (id: number, boneco: number, texto: string, quando: Date) => ({ id, boneco, texto, quando });
    const p = montarPainelDaAquisicao(
      [{ id: 1, nome: "Agente A" }, { id: 2, nome: "Agente B" }, { id: 3, nome: "Agente novo" }],
      [
        r(1, 1, "Proposta enviada: Workana — X", horasAtras(1)),
        r(2, 1, "Proposta respondida: Workana — X", horasAtras(0.5)),
        r(3, 2, "Abordagem enviada: Instagram — @a", horasAtras(2)),
        r(4, 2, "Rodada automática: Instagram — ok", horasAtras(0.2)),
        r(5, 2, "Abordagem enviada: Instagram — @b", diasAtras(1)),
        r(6, 1, "Proposta fechada: Workana — Y — R$2.000/mês", diasAtras(3)),
        r(7, 1, "Proposta enviada: Workana — Z", diasAtras(9)),
        // o mesmo registro em dois bonecos conta uma vez no total
        r(8, 1, "Call agendada: Workana — X", horasAtras(3)),
        r(8, 2, "Call agendada: Workana — X", horasAtras(3)),
      ],
      AGORA,
    );
    expect(p.periodos.hoje.atual).toMatchObject({ envios: 2, respostas: 1, calls: 1 });
    expect(p.periodos.hoje.anterior.envios).toBe(1);
    expect(p.periodos.ontem.atual.envios).toBe(1);
    expect(p.periodos.d7.atual).toMatchObject({ envios: 3, fechadas: 1, reais: 2000 });
    expect(p.periodos.d7.anterior.envios).toBe(1);
    expect(p.agentes.map((a) => [a.id, a.ultimoHoje, a.periodos.d7.envios])).toEqual([
      [1, "11:30", 1],
      [2, "11:48", 2],
      [3, null, 0],
    ]);
  });

  it("leitura: pega os bonecos da sala pela origem, sem lista fixa, e o selo mostra envios e respostas de 7 dias", async () => {
    const pp = (id: number, nome: string, origem = nome, arquivado = false) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id, arquivado });
    const reg = (id: number, origem: string, texto: string, quando: Date) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: quando.toISOString() });
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [pp(40, "Campanha Google (exemplo)", "Google Exemplo"), pp(41, "Agente Muse Instagram"), pp(42, "Antigo", "Antigo", true)] },
      cerebro_registros: {
        linhas: 4,
        registros: [
          reg(1, "Google Exemplo", "Proposta enviada: Google — Lead 1", horasAtras(1)),
          reg(2, "Agente Muse Instagram", "Proposta respondida: Instagram — @a", horasAtras(2)),
          reg(3, "Agente Muse Instagram", "Abordagem enviada: Instagram — @a — dentista", diasAtras(2)),
          reg(4, "Antigo", "Proposta enviada: Workana — X", horasAtras(3)),
        ],
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    const pa = l.painelDaAquisicao!;
    expect(pa.agentes.map((a) => a.nome)).toEqual(["Campanha Google (exemplo)", "Agente Muse Instagram"]);
    expect([pa.periodos.hoje.atual.envios, pa.periodos.d7.atual.envios, pa.periodos.d7.atual.respostas]).toEqual([1, 2, 1]);
    expect(l.placas.find((p) => p.sala === "Aquisição")?.selo).toBe("2 envios · 1 resposta (7d)");
    // regra nova do Muse: registro de hoje = rodando, mesmo sem a linha da rodada
    const muse = l.bonecos.find((b) => b.id === 41)!.termometro!.instagram!;
    expect([muse.ultimoHoje, muse.naoRodouHoje]).toEqual(["10:00", false]);
  });

  it("Agente de Propostas: uma linha por plataforma, com PDFs e a última caixa verificada", () => {
    const r = (id: number, texto: string, quando: Date) => ({ id, boneco: 30, texto, quando });
    expect(plataformaDoTexto("Proposta enviada: 99Freelas — Projeto sobre Workana")).toBe("99Freelas");
    const p = montarPainelDaAquisicao(
      [{ id: 30, nome: "Agente de Propostas", porPlataforma: true }],
      [
        r(1, "Proposta enviada: Workana — A", horasAtras(1)),
        r(2, "Proposta enviada: 99Freelas — B | PDF: sim", horasAtras(2)),
        r(3, "PDF enviado: 99Freelas — B", horasAtras(1.5)),
        r(4, "Proposta respondida: 99Freelas — B", horasAtras(1)),
        r(5, "Proposta fechada: Workana — C — R$900/mês", diasAtras(2)),
        r(6, "Caixa verificada: Workana — 2 mensagens novas", horasAtras(0.5)),
        r(7, "Caixa verificada: 99Freelas — nada novo", diasAtras(1)),
      ],
      AGORA,
    );
    expect(p.agentes.map((a) => a.nome)).toEqual(["Agente de Propostas · Workana", "Agente de Propostas · 99Freelas"]);
    const [w, n] = p.agentes;
    expect([w!.periodos.d7.envios, w!.periodos.d7.fechadas, w!.periodos.d7.reais, w!.periodos.d7.pdfs]).toEqual([1, 1, 900, 0]);
    expect([n!.periodos.d7.envios, n!.periodos.d7.pdfs, n!.periodos.d7.respostas]).toEqual([1, 2, 1]);
    expect([w!.ultimaCaixa, n!.ultimaCaixa]).toEqual(["29 dez 2026, 11:30", "28 dez 2026, 12:00"]);
    expect(p.periodos.d7.atual.envios).toBe(2);
  });

  it("Agente Google Ads: leads como respostas, qualificados, A/B por site e os números da rodada", () => {
    expect(["Lead recebido: Google Ads — site Evoluze", "Lead qualificado: Google Ads — site Gustavo"].map((t) => tipoNaSala(t)?.tipo)).toEqual(["resposta", "qualificada"]);
    const c = contagemGoogleVazia();
    for (const t of ["Lead recebido: Google Ads — site Evoluze — clínica", "Lead recebido: Google Ads — site Gustavo", "Lead recebido: Google Ads — site Evoluze", "Lead qualificado: Google Ads — site Evoluze", "Call agendada: Google Ads — X", "Proposta fechada: Google Ads — X — R$2.500/mês", "Rodada automática: Google Ads — ok"]) somarGoogle(c, t);
    expect([c.leads, c.qualificados, c.calls, c.fechadas, c.reais]).toEqual([3, 1, 1, 1, 2500]);
    expect(c.porSite).toEqual({ Evoluze: { leads: 2, qualificados: 1 }, Gustavo: { leads: 1, qualificados: 0 } });
    expect(siteDoTexto("Lead recebido: Google Ads — nenhum site")).toBeNull();
    expect(lerRodadaGoogle("Google Ads — gasto R$ 120,50; 35 cliques; CPC R$ 3,44; 4 leads, 2 qualificados; CPL: R$ 30,13; A/B: Evoluze 3 x Gustavo 1")).toEqual({ gasto: 120.5, cliques: 35, cpc: 3.44, leads: 4, qualificados: 2, cpl: 30.13 });
    const p = montarPainelDaAquisicao([{ id: 33, nome: "Agente Google Ads" }], [{ id: 1, boneco: 33, texto: "Lead recebido: Google Ads — site Evoluze", quando: horasAtras(1) }, { id: 2, boneco: 33, texto: "Lead qualificado: Google Ads — site Evoluze", quando: horasAtras(1) }], AGORA);
    expect([p.periodos.hoje.atual.respostas, p.periodos.hoje.atual.qualificadas]).toEqual([1, 1]);
  });
});
