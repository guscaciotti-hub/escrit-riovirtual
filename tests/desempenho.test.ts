import { describe, expect, it } from "vitest";
import { chaveDaProposta, contarEmAberto, ehBonecoDePropostas, estadoDaTaxa, estadoDoVolume, lerEscritorio, problemaNaRodada } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo. 15h UTC = 12h em São Paulo (já passou das 10h).
const AGORA = new Date("2026-12-28T15:00:00Z");
const horasAtras = (n: number) => new Date(AGORA.getTime() - n * 3_600_000).toISOString();
const diasAtras = (n: number) => horasAtras(n * 24);

describe("painel de desempenho dos bonecos de proposta", () => {
  it("quem é boneco de proposta", () => {
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Workana", origens: [] })).toBe(true);
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "99 Freela/Upwork propostas", origens: [] })).toBe(true);
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Canal X", origens: ["up work"] })).toBe(true);
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Automação LinkedIn", origens: [] })).toBe(false);
    expect(ehBonecoDePropostas({ sala: "Tecnologia", nome: "Workana", origens: [] })).toBe(false);
  });

  it("a cor da taxa: cinza com menos de 20 enviadas; verde 10%+, amarelo 5-9%, vermelho abaixo", () => {
    expect(estadoDaTaxa(19, 19)).toBe("aprendendo");
    expect(estadoDaTaxa(20, 2)).toBe("verde");
    expect(estadoDaTaxa(20, 1)).toBe("amarelo");
    expect(estadoDaTaxa(40, 1)).toBe("vermelho");
  });

  it("a meta de volume: 5+ verde, 4 amarelo, menos vermelho", () => {
    expect([estadoDoVolume(5), estadoDoVolume(4), estadoDoVolume(3), estadoDoVolume(0)]).toEqual(["verde", "amarelo", "vermelho", "vermelho"]);
  });

  it("em aberto: a resposta fecha a de mesmo título; sem título igual, a mais antiga", () => {
    const k = chaveDaProposta;
    expect(k("Proposta enviada: Workana — Gestão de tráfego para loja — R$ 1.400/mês")).toBe("gestao de trafego para loja");
    expect(k("Proposta enviada: 99Freelas, Site para clínica (cliente A), R$ 3.000")).toBe("site para clinica cliente a");
    const ev = [
      { tipo: "enviada" as const, chave: k("Proposta enviada: Workana — Gestão de tráfego para loja — R$ 1.400") },
      { tipo: "enviada" as const, chave: k("Proposta enviada: Workana — Site institucional novo — R$ 900") },
      { tipo: "enviada" as const, chave: k("Proposta enviada: Workana — Funil de vendas completo — R$ 2.000") },
      { tipo: "fecha" as const, chave: k("Proposta respondida: Workana — Site institucional novo — pediu reunião") },
      { tipo: "fecha" as const, chave: k("Proposta perdida: sem título") },
    ];
    // a de site fecha pelo título; a perdida sem título fecha a mais antiga (tráfego); sobra o funil
    expect(contarEmAberto(ev)).toBe(1);
  });

  it("problema na rodada", () => {
    expect(problemaNaRodada("12 propostas enviadas, sem erros")).toBe(true); // fala de erro: mostra para conferir
    expect(problemaNaRodada("8 propostas enviadas")).toBe(false);
    expect(problemaNaRodada("parou: captcha no login")).toBe(true);
  });

  it("leitura: hoje, 7 e 30 dias, em aberto, por dia, última rodada e o aviso", async () => {
    const p = (id: number, nome: string, origem = nome) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const r = (id: number, origem: string, texto: string, quando: string) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: quando });
    const enviadas = Array.from({ length: 20 }, (_, i) => r(100 + i, "Chat Plataforma, propostas", `Proposta enviada: Workana — Projeto ${i} de exemplo — R$ 500`, diasAtras(i < 6 ? 0.1 : i)));
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 2, registros: [p(1, "Workana", "Chat Plataforma, propostas"), p(2, "Canal LinkedIn")] },
      cerebro_registros: {
        linhas: 25,
        registros: [
          r(1, "Chat Plataforma, propostas", "Rodada automática: 6 propostas enviadas", diasAtras(1)),
          r(2, "Chat Plataforma, propostas", "Proposta respondida: Workana — Projeto 3 de exemplo — quer call", horasAtras(1)),
          r(3, "Chat Plataforma, propostas", "Call agendada: Projeto 3, sexta", horasAtras(1)),
          r(4, "Chat Plataforma, propostas", "Proposta fechada: Workana — Projeto 7 de exemplo — R$ 1.200/mês", diasAtras(2)),
          ...enviadas,
          r(5, "Canal LinkedIn", "Proposta enviada: algo", diasAtras(1)),
        ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    const w = l.bonecos.find((b) => b.id === 1)!.termometro!;
    const d = w.desempenho!;
    expect([d.hoje.enviadas, d.hoje.respondidas, d.hoje.calls]).toEqual([6, 1, 1]);
    expect([w.d7.enviadas, w.d30.enviadas, w.d30.fechadas, w.d30.reais]).toEqual([8, 20, 1, 1200]);
    expect(d.emAberto).toBe(18);
    expect(d.taxa).toBeCloseTo(0.05);
    expect([d.estadoDaTaxa, w.estado]).toEqual(["amarelo", "amarelo"]);
    expect([d.daSemana, d.estadoDoVolume]).toEqual([8, "verde"]);
    expect(d.porDia).toHaveLength(14);
    expect(d.porDia.at(-1)).toEqual({ dia: "28/12", enviadas: 6 });
    expect(d.ultimaRodada).toMatchObject({ texto: "6 propostas enviadas", problema: false });
    expect(d.naoRodouHoje).toBe(true);
    // o outro boneco da Aquisição segue com o termômetro antigo, sem o painel
    expect(l.bonecos.find((b) => b.id === 2)!.termometro!.desempenho).toBeUndefined();
    const placa = Object.fromEntries(l.placas.find((x) => x.sala === "Aquisição")!.numeros.map((n) => [n.rotulo, n.valor]));
    expect(placa["enviadas pelos bonecos de proposta na semana"]).toBe("8");
    expect(placa["taxa de resposta da sala (30 dias)"]).toBe("5%");
    expect(placa["fechado no mês (R$ por mês)"]).toBe("R$ 1.200,00");
  });
});

describe("origens com vírgula", () => {
  it("o título antigo com vírgula continua valendo ao lado da origem nova", async () => {
    const { origensComVirgula } = await import("@/lib/escritorio");
    const o = origensComVirgula("99 freela, up work propostas, Agente 99 Freela");
    expect(o).toEqual(expect.arrayContaining(["99 freela, up work propostas", "agente 99 freela"]));
  });
});

describe("com PDF", () => {
  it("conta “| PDF: sim” nas enviadas e as linhas “PDF enviado:”; meta de 100% só no 99 Freela", async () => {
    const { contagemVazia, somarProposta, estadoDoPdf } = await import("@/lib/escritorio");
    const c = contagemVazia();
    for (const t of ["Proposta enviada: 99Freelas — Site — R$ 900 | PDF: sim", "Proposta enviada: 99Freelas — App — R$ 1.500 | PDF: não", "PDF enviado: App", "Proposta enviada: 99Freelas — Loja — R$ 700"]) somarProposta(c, t);
    expect([c.enviadas, c.comPdf]).toEqual([3, 2]);
    expect(estadoDoPdf(c)).toBe("vermelho");
    expect(estadoDoPdf({ ...c, comPdf: 3 })).toBe("verde");
    expect(estadoDoPdf(contagemVazia())).toBeNull();
  });
});
