import { describe, expect, it } from "vitest";
import { aceitaRegistro, plataformaDoBoneco, statusDaCampanhaNoTexto, clienteDoRegistro, estadoDaMetaDoDia, lerEscritorio, montarMetaDoDia, motivoDoDia, respostasSemRetorno } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo. 30/12/2026, 18h UTC = 15h em São Paulo.
const AGORA = new Date("2026-12-30T18:00:00Z");
const h = (n: number) => new Date(AGORA.getTime() - n * 3_600_000);

describe("meta do dia dos agentes da Aquisição", () => {
  it("selo: aguardando sem registro no dia; verde, amarelo de 50% a 99%, vermelho abaixo", () => {
    expect([estadoDaMetaDoDia(12, 10, false), estadoDaMetaDoDia(10, 10, true), estadoDaMetaDoDia(5, 10, true), estadoDaMetaDoDia(4, 10, true)]).toEqual(["aguardando", "batida", "parcial", "nao"]);
  });

  it("motivo: trecho da rodada depois de Problema, Observação ou |; senão o registro com captcha, limite, login…", () => {
    expect(motivoDoDia("Rodada automática: Workana — 7 enviadas. Problema: captcha no login", [])).toBe("captcha no login");
    expect(motivoDoDia("Rodada automática: Instagram — 6 abordagens | perfil limitado pelo Instagram", [])).toBe("perfil limitado pelo Instagram");
    expect(motivoDoDia("Rodada automática: 99Freelas — 3 enviadas. Observação: poucos projetos novos", [])).toBe("poucos projetos novos");
    expect(motivoDoDia("Rodada automática: 99Freelas — 3 enviadas", ["Proposta enviada: 99Freelas — A | PDF: não", "Proposta enviada: 99Freelas — B"])).toBe("Proposta enviada: 99Freelas — A | PDF: não");
    expect(motivoDoDia("Rodada automática: Workana — 3 enviadas", ["Proposta enviada: Workana — A"])).toBeNull();
  });

  it("resposta sem retorno: respondida hoje sem mensagem enviada depois, para o mesmo cliente", () => {
    expect(clienteDoRegistro("Proposta respondida: Instagram — @perfil — pediu preço").chave).toBe("@perfil");
    expect(respostasSemRetorno(["Proposta respondida: Workana — Projeto A — pediu call", "Mensagem enviada: Workana — Projeto A — horários", "Proposta respondida: Workana — Projeto B"])).toEqual(["Projeto B"]);
    expect(respostasSemRetorno(["Mensagem enviada: Workana — Projeto A", "Proposta respondida: Workana — Projeto A"])).toEqual(["Projeto A"]);
  });

  it("monta o dia: feito, selo, ações em ordem e os 7 dias", () => {
    const r = (texto: string, horas: number) => ({ texto, quando: h(horas) });
    const m = montarMetaDoDia(
      "workana",
      10,
      [
        r("Rodada automática: Workana — 6 enviadas. Problema: limite diário da Workana", 1),
        ...Array.from({ length: 6 }, (_, i) => r(`Proposta enviada: Workana — Projeto ${i}`, 2 + i * 0.1)),
        r("Rodada automática: Workana — 10 enviadas", 24),
        ...Array.from({ length: 10 }, (_, i) => r(`Proposta enviada: Workana — Ontem ${i}`, 25)),
        r("Proposta enviada: Workana — sem rodada", 48),
      ],
      AGORA,
    );
    expect([m.feito, m.meta, m.estado, m.motivo, m.rodada]).toEqual([6, 10, "parcial", "limite diário da Workana", "14:00"]);
    expect(m.acoes.at(0)!.texto).toBe("Proposta enviada: Workana — Projeto 5");
    expect(m.acoes.at(-1)!.texto.startsWith("Rodada automática")).toBe(true);
    expect(m.semana.map((d) => d.estado)).toEqual(["aguardando", "aguardando", "aguardando", "aguardando", "nao", "batida", "parcial"]);
    expect(m.semana.at(-1)!.dia).toBe("30/12");
  });

  it("leitura: meta ativa por agente, feito de hoje na aba Metas e 'X de N agentes bateram a meta'", async () => {
    const p = (id: number, nome: string, origem: string) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id, arquivado: false });
    const r = (id: number, origem: string, texto: string, horas: number) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: h(horas).toISOString() });
    const meta = (id: number, indicador: string, valor: number) => ({ id, sala: "Aquisição", indicador, valor_meta: valor, sentido: "minimo", periodo: "dia", ativa: true, subida_mensal: null, inicio: null, teto: null });
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [p(27, "Workana (chat)", "WORKANA AUTOMAÇÃO"), p(31, "Agente LinkedIn Parceiros", "Agente LinkedIn Parceiros"), p(32, "Agente Muse Instagram", "Agente Muse Instagram")] },
      cerebro_metas: { linhas: 3, registros: [meta(10, "meta_dia_workana", 2), meta(11, "meta_dia_linkedin", 20), meta(12, "meta_dia_instagram", 10)] },
      cerebro_registros: {
        linhas: 6,
        registros: [
          r(1, "WORKANA AUTOMAÇÃO", "Rodada automática: Workana — 2 enviadas", 1),
          r(2, "WORKANA AUTOMAÇÃO", "Proposta enviada: Workana — A", 1.5),
          r(3, "WORKANA AUTOMAÇÃO", "Proposta enviada: Workana — B", 1.6),
          r(4, "Agente LinkedIn Parceiros", "Convite enviado: LinkedIn — Pessoa", 2),
          r(5, "Agente LinkedIn Parceiros", "Rodada automática: LinkedIn — 1 convite", 1),
        ],
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("leitura falhou");
    const b = (id: number) => l.bonecos.find((x) => x.id === id)!;
    expect([b(27).metaDoDia!.estado, b(31).metaDoDia!.estado, b(32).metaDoDia!.estado]).toEqual(["batida", "nao", "aguardando"]);
    expect(l.metasDoDia).toEqual({ batidas: 1, total: 3 });
    expect(l.metas.find((m) => m.meta.indicador === "meta_dia_linkedin")!.textoReal).toBe("1");
    // as metas do dia não mudam a cor da sala
    expect(l.placas.find((x) => x.sala === "Aquisição")!.saude).not.toBeUndefined();
  });

  it("'só X projetos que encaixam' na rodada: amarelo com esse motivo, nunca vermelho", () => {
    const r = (texto: string, horas: number) => ({ texto, quando: h(horas) });
    const m = montarMetaDoDia("99freela", 8, [r("Rodada automática: 99Freelas — 2 enviadas; só 2 projetos que encaixam hoje. Observação: resto fora do perfil", 1), r("Proposta enviada: 99Freelas — A", 2), r("Proposta enviada: 99Freelas — B", 2)], AGORA);
    expect([m.estado, m.motivo]).toEqual(["parcial", "só 2 projetos que encaixam hoje"]);
    const cheio = montarMetaDoDia("99freela", 2, [r("Rodada automática: 99Freelas — só 2 projetos que encaixam", 1), r("Proposta enviada: 99Freelas — A", 2), r("Proposta enviada: 99Freelas — B", 2)], AGORA);
    expect(cheio.estado).toBe("batida");
  });

  it("antes da linha de fechamento: em andamento, nunca 'não bateu'; aguardando só sem nenhum registro", () => {
    const propostas = (n: number) => Array.from({ length: n }, (_, i) => ({ texto: `Proposta enviada: Workana — P${i}`, quando: h(1 + i * 0.1) }));
    const m = montarMetaDoDia("workana", 10, propostas(1), AGORA);
    expect([m.estado, m.feito, m.rodada, m.motivo]).toEqual(["andamento", 1, null, null]);
    expect(m.semana.at(-1)!.estado).toBe("andamento");
    expect(montarMetaDoDia("workana", 10, propostas(10), AGORA).estado).toBe("andamento");
    expect(montarMetaDoDia("workana", 10, [], AGORA).estado).toBe("aguardando");
  });

  it("depois do fechamento: selo pelo feito e motivo do trecho depois do '|'; sem motivo, null", () => {
    const r = (texto: string, horas: number) => ({ texto, quando: h(horas) });
    const p = r("Proposta enviada: Workana — A", 2);
    const comBarra = montarMetaDoDia("workana", 10, [p, r("Rodada automática: Workana — 1 enviada | captcha no login; Problema: outro", 1)], AGORA);
    expect([comBarra.estado, comBarra.motivo, comBarra.semana.at(-1)!.estado]).toEqual(["nao", "captcha no login; Problema: outro", "nao"]);
    const semMotivo = montarMetaDoDia("workana", 2, [p, r("Rodada automática: Workana — 1 enviada", 1)], AGORA);
    expect([semMotivo.estado, semMotivo.motivo]).toEqual(["parcial", null]);
    const barraVazia = montarMetaDoDia("workana", 10, [p, r("Rodada automática: Workana — 1 enviada |", 1)], AGORA);
    expect(barraVazia.motivo).toBeNull();
    // registros de outros dias não viram motivo
    const outros = montarMetaDoDia("workana", 10, [p, r("Proposta enviada: Workana — B | PDF: não", 1.5), r("Rodada automática: Workana — 2 enviadas", 1)], AGORA);
    expect(outros.motivo).toBeNull();
  });

  it("Google Ads: status da campanha pelo registro que fala dela; pendência não conta", () => {
    expect(statusDaCampanhaNoTexto("Ajuste feito: Google Ads — campanha montada e pausada (Exemplo)")).toBe("pausada");
    expect(statusDaCampanhaNoTexto("Rodada automática: Google Ads — campanha ativa, R$ 30 gastos")).toBe("ativa");
    expect(statusDaCampanhaNoTexto("Pendência Gustavo: Google Ads — sites no ar + saldo para ativar a campanha")).toBeNull();
    expect(statusDaCampanhaNoTexto("Lead recebido: Google Ads — Evoluze")).toBeNull();
  });

  it("boneco com o nome do chat antigo do 99: plataforma 99Freelas e 'Agente 99 Freela' só até 30/12", () => {
    const b = { sala: "Aquisição", nome: "99 freela, up work propostas", origens: ["99 freela", "up work propostas", "Agente 99 Freela"] };
    expect(plataformaDoBoneco(b)).toBe("99Freelas");
    expect(plataformaDoBoneco({ sala: "Aquisição", nome: "WORKANA AUTOMAÇÃO", origens: ["WORKANA AUTOMAÇÃO"] })).toBe("Workana");
    expect(aceitaRegistro(b, "Agente 99 Freela", "Proposta enviada: 99Freelas — A", new Date("2026-12-30T22:00:00Z"))).toBe(true);
    expect(aceitaRegistro(b, "Agente 99 Freela", "Proposta enviada: 99Freelas — A", new Date("2026-12-31T12:00:00Z"))).toBe(false);
    expect(aceitaRegistro(b, "99 freela, up work propostas", "Proposta enviada: 99Freelas — A", new Date("2027-01-05T12:00:00Z"))).toBe(true);
  });

  it("leitura: chat antigo do 99 soma as propostas de 'Agente 99 Freela' de hoje; Google Ads fora da conta", async () => {
    const p = (id: number, nome: string, origem: string) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id, arquivado: false });
    const r = (id: number, origem: string, texto: string, horas: number) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: h(horas).toISOString() });
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 2, registros: [p(10, "99 freela, up work propostas", "99 freela, up work propostas, Agente 99 Freela"), p(33, "Agente Google Ads", "Agente Google Ads")] },
      cerebro_metas: { linhas: 1, registros: [{ id: 9, sala: "Aquisição", indicador: "meta_dia_99freela", valor_meta: 8, sentido: "minimo", periodo: "dia", ativa: true, subida_mensal: null, inicio: null, teto: null }] },
      cerebro_registros: {
        linhas: 5,
        registros: [
          r(1, "99 freela, up work propostas", "Proposta enviada: 99Freelas — A", 1),
          r(2, "Agente 99 Freela", "Proposta enviada: 99Freelas — B", 2),
          r(3, "Agente 99 Freela", "Proposta enviada: 99Freelas — C", 2.5),
          r(4, "Agente Google Ads", "Ajuste feito: Google Ads — campanha montada e pausada", 3),
          r(5, "Agente Google Ads", "Pendência Gustavo: Google Ads — saldo para ativar", 0.5),
        ],
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("leitura falhou");
    const b99 = l.bonecos.find((x) => x.id === 10)!;
    expect([b99.metaDoDia!.feito, b99.metaDoDia!.meta, b99.metaDoDia!.estado]).toEqual([3, 8, "andamento"]);
    const g = l.bonecos.find((x) => x.id === 33)!;
    expect(g.metaDoDia).toBeUndefined();
    expect(g.termometro!.google!.campanha!.estado).toBe("pausada");
    expect(g.termometro!.google!.ultimaLeitura!.texto).toMatch(/^Pendência/);
    expect(l.metasDoDia).toEqual({ batidas: 0, total: 1 });
  });

  it("Incubadora: 'Negócio Físico 2027' fica em espera, sem alerta, mesmo parado há semanas", async () => {
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 1, registros: [{ id: 40, nome: "Negócio Físico 2027", sala: "Incubadora", mesa: null, bloco_id: null, origem: "Negócio Físico 2027", etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: 1, arquivado: false }] },
      cerebro_registros: { linhas: 1, registros: [{ id: 1, sala_id: null, origem: "Negócio Físico 2027", bloco: "Incubadora", tipo: "achado", texto: "Ideia de exemplo", created_at: h(24 * 30).toISOString() }] },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("leitura falhou");
    const b = l.bonecos.find((x) => x.id === 40)!;
    expect([b.emEspera, b.sinal, b.ultimos[0]!.texto]).toEqual([true, null, "Ideia de exemplo"]);
  });
});
