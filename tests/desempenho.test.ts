import { describe, expect, it } from "vitest";
import { chaveDaProposta, contarEmAberto, ehBonecoDePropostas, estadoDaTaxa, estadoDoVolume, lerEscritorio, plataformaDoTexto, problemaNaRodada } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo. 15h UTC = 12h em São Paulo (já passou das 10h).
const AGORA = new Date("2026-12-28T15:00:00Z");
const horasAtras = (n: number) => new Date(AGORA.getTime() - n * 3_600_000).toISOString();
const diasAtras = (n: number) => horasAtras(n * 24);

describe("painel de desempenho dos bonecos de proposta", () => {
  it("quem é boneco de proposta: só o Agente de Propostas da Aquisição", () => {
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Agente de Propostas", origens: [] })).toBe(true);
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Outro nome", origens: ["agente de propostas"] })).toBe(true);
    // 30/12: o boneco de uma plataforma só também é de proposta
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Workana (chat)", origens: ["WORKANA AUTOMAÇÃO"] })).toBe(true);
    expect(ehBonecoDePropostas({ sala: "Aquisição", nome: "Agente Muse Instagram", origens: ["Agente Muse Instagram"] })).toBe(false);
    expect(ehBonecoDePropostas({ sala: "Tecnologia", nome: "Agente de Propostas", origens: [] })).toBe(false);
  });

  it("a plataforma vem do texto", () => {
    expect(plataformaDoTexto("Proposta enviada: Workana — Site")).toBe("Workana");
    expect(plataformaDoTexto("Proposta enviada: 99Freelas — App")).toBe("99Freelas");
    expect(plataformaDoTexto("Rodada automática: 99 Freelas 29/12, 6 enviadas (nenhuma na Workana)")).toBe("99Freelas");
    expect(plataformaDoTexto("Call agendada: sexta")).toBeNull();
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

  it("leitura: Workana | 99Freelas | Total, rodadas por plataforma e o aviso", async () => {
    const O = "Agente de Propostas";
    const p = (id: number, nome: string, origem = nome) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const r = (id: number, texto: string, quando: string, origem = O) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: quando });
    const workana = Array.from({ length: 20 }, (_, i) => r(100 + i, `Proposta enviada: Workana — Projeto ${i} de exemplo — R$ 500`, diasAtras(i < 6 ? 0.1 : i)));
    const noventa = Array.from({ length: 4 }, (_, i) => r(200 + i, `Proposta enviada: 99Freelas — Trabalho ${i} de exemplo — R$ 700${i < 3 ? " | PDF: sim" : ""}`, diasAtras(0.1)));
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [p(1, O), p(2, "Workana (chat)", "WORKANA AUTOMAÇÃO"), p(3, "Canal LinkedIn")] },
      cerebro_registros: {
        linhas: 30,
        registros: [
          r(1, "Rodada automática: Workana 27/12 — 6 enviadas", diasAtras(1)),
          r(6, "Rodada automática: 99Freelas 28/12 — 4 enviadas; problema: anexo falhou", horasAtras(2)),
          r(2, "Proposta respondida: Workana — Projeto 3 de exemplo — quer call", horasAtras(1)),
          r(3, "Call agendada: Projeto 3, sexta", horasAtras(1)),
          r(4, "Proposta fechada: Workana — Projeto 7 de exemplo — R$ 1.200/mês", diasAtras(2)),
          ...workana,
          ...noventa,
          r(5, "Proposta enviada: Workana — algo antigo", diasAtras(1), "WORKANA AUTOMAÇÃO"),
        ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    const ag = l.bonecos.find((b) => b.id === 1)!.termometro!;
    const d = ag.desempenho!;
    const [w, n, t] = d.plataformas;
    expect(d.plataformas.map((x) => x.nome)).toEqual(["Workana", "99Freelas", "Total"]);
    expect([w!.hoje.enviadas, w!.d7.enviadas, w!.d30.enviadas, w!.d30.respondidas, w!.d30.fechadas, w!.d30.reais]).toEqual([6, 8, 20, 1, 1, 1200]);
    expect([n!.hoje.enviadas, n!.d30.comPdf, n!.pdf, w!.pdf]).toEqual([4, 3, "vermelho", null]);
    // a call sem plataforma no texto só conta no total
    expect([w!.d30.calls, t!.d30.calls, t!.d30.enviadas]).toEqual([0, 1, 24]);
    expect([w!.emAberto, n!.emAberto, t!.emAberto]).toEqual([18, 4, 22]);
    expect([w!.estadoDaTaxa, n!.estadoDaTaxa, t!.estadoDaTaxa, ag.estado]).toEqual(["amarelo", "aprendendo", "vermelho", "vermelho"]);
    // regra de 29/12: qualquer registro de hoje da plataforma = "Rodando hoje", mesmo sem a linha da rodada
    expect(d.rodadas.map((x) => [x.plataforma, x.ultima?.problema, Boolean(x.ultimoHoje), x.naoRodouHoje])).toEqual([
      ["Workana", false, true, false],
      ["99Freelas", true, true, false],
    ]);
    expect([d.daSemana, d.estadoDoVolume, d.porDia.at(-1)]).toEqual([12, "verde", { dia: "28/12", enviadas: 10 }]);
    // os outros bonecos da Aquisição não têm o painel
    // o "Workana (chat)" tem o painel só da Workana, com o que veio da origem dele (a proposta antiga)
    const dw = l.bonecos.find((b) => b.id === 2)!.termometro!.desempenho!;
    expect([dw.plataforma, dw.plataformas.map((x) => x.nome), dw.plataformas[0]!.d30.enviadas]).toEqual(["Workana", ["Workana"], 1]);
    const placa = Object.fromEntries(l.placas.find((x) => x.sala === "Aquisição")!.numeros.map((x) => [x.rotulo, x.valor]));
    expect(placa["enviadas pelos bonecos de proposta na semana"]).toBe("13") // o Workana (chat) agora também é boneco de proposta;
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

describe("Workana e 99 Freela em bonecos separados (30/12)", () => {
  const AGORA2 = new Date("2026-12-30T15:00:00Z");
  const h = (n: number) => new Date(AGORA2.getTime() - n * 3_600_000).toISOString();
  it("plataforma do boneco e o histórico antigo dividido pela plataforma", async () => {
    const { plataformaDoBoneco, aceitaRegistro } = await import("@/lib/escritorio");
    const w = { sala: "Aquisição", nome: "Workana (chat)", origens: ["WORKANA AUTOMAÇÃO", "Agente de Propostas"] };
    const n = { sala: "Aquisição", nome: "Agente 99 Freela", origens: ["Agente 99 Freela", "Agente de Propostas"] };
    expect([plataformaDoBoneco(w), plataformaDoBoneco(n), plataformaDoBoneco({ sala: "Aquisição", nome: "Agente de Propostas", origens: ["Agente de Propostas"] })]).toEqual(["Workana", "99Freelas", null]);
    expect(aceitaRegistro(w, "Agente de Propostas", "Proposta enviada: 99Freelas — X")).toBe(false);
    expect(aceitaRegistro(n, "Agente de Propostas", "Proposta enviada: 99Freelas — X")).toBe(true);
    expect(aceitaRegistro(n, "Agente de Propostas", "Proposta enviada: Workana — X")).toBe(false);
    expect(aceitaRegistro(n, "Agente 99 Freela", "Proposta enviada: Workana — X")).toBe(true);
  });

  it("leitura: cada boneco com a sua plataforma, o histórico antigo repartido e a rodada de hoje", async () => {
    const p = (id: number, nome: string, origem: string) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id, arquivado: false });
    const r = (id: number, origem: string, texto: string, quando: string) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: quando });
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [p(27, "Workana (chat)", "WORKANA AUTOMAÇÃO, Agente de Propostas"), p(30, "Agente 99 Freela", "Agente 99 Freela, Agente de Propostas"), p(32, "Agente Muse Instagram", "Agente Muse Instagram")] },
      cerebro_registros: {
        linhas: 9,
        registros: [
          r(1, "Agente 99 Freela", "Rodada automática: 99Freelas — 3 enviadas", h(1)),
          r(2, "Agente 99 Freela", "Proposta enviada: 99Freelas — A | PDF: sim", h(1.2)),
          r(3, "Agente de Propostas", "Proposta enviada: 99Freelas — B", h(30)),
          r(4, "Agente de Propostas", "Proposta enviada: Workana — C", h(30)),
          r(5, "WORKANA AUTOMAÇÃO", "Proposta enviada: Workana — D", h(2)),
          r(6, "Agente de Propostas", "Rodada automática: Workana — 2 enviadas", h(28)),
          r(7, "Agente Muse Instagram", "Abordagem enviada: Instagram — @a", h(1)),
        ],
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA2);
    if (!l.ok) throw new Error(String(l.falha));
    const b = (id: number) => l.bonecos.find((x) => x.id === id)!;
    const dw = b(27).termometro!.desempenho!;
    const dn = b(30).termometro!.desempenho!;
    expect([dw.plataforma, dw.plataformas[0]!.d7.enviadas, dw.rodadas.map((x) => x.plataforma)]).toEqual(["Workana", 2, ["Workana"]]);
    expect([dn.plataforma, dn.plataformas[0]!.d7.enviadas, dn.plataformas[0]!.d7.comPdf]).toEqual(["99Freelas", 2, 1]);
    expect([b(27).rodadaDeHoje, b(30).rodadaDeHoje, b(32).rodadaDeHoje]).toEqual([null, "11:00", null]);
    const linhas = l.painelDaAquisicao!.agentes.map((a) => [a.chave, a.nome, a.periodos.d7.envios]);
    expect(linhas).toEqual([["27", "Workana (chat)", 2], ["30", "Agente 99 Freela", 2], ["32", "Agente Muse Instagram", 1]]);
  });
});
