// Meta do dia dos agentes da Aquisição: selo, feito/meta, motivo, ações do dia e 7 dias (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const metaDoDia = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Meta do dia na Aquisição");
    const horaSP = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    // registros de "hoje" em São Paulo: há poucos minutos (ou segundos logo depois da meia-noite)
    // k maior = mais antigo
    const hoje = (k) => Math.min(0.15, horaSP / 2 + 0.005) * (0.3 + k / 15);
    const participantes = tabelas.cerebro_participantes;
    const base = { sala: "Aquisição", mesa: null, bloco_id: null, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, salas_convidado: [], arquivado: false };
    participantes.registros.push(
      { ...base, id: 85, nome: "Workana (chat)", origem: "WORKANA AUTOMAÇÃO", ordem: 85 },
      { ...base, id: 86, nome: "Agente 99 Freela", origem: "Agente de Propostas", ordem: 86 },
      { ...base, id: 87, nome: "Agente LinkedIn Parceiros", origem: "Agente LinkedIn Parceiros", ordem: 87 },
      { ...base, id: 88, nome: "Agente Muse Instagram", origem: "Agente Muse Instagram", ordem: 88 },
      { ...base, id: 89, nome: "Agente Google Ads", origem: "Agente Google Ads", ordem: 89 },
    );
    participantes.linhas = participantes.registros.length;
    const metas = tabelas.cerebro_metas;
    const m = (id, indicador, valor) => ({ id, sala: "Aquisição", indicador, valor_meta: valor, sentido: "minimo", periodo: "dia", ativa: true, subida_mensal: null, inicio: null, teto: null });
    metas.registros.push(m(20, "meta_dia_workana", 2), m(21, "meta_dia_99freela", 5), m(22, "meta_dia_linkedin", 2), m(23, "meta_dia_instagram", 10));
    metas.linhas = metas.registros.length;
    const r = (id, origem, texto, horas) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: horasAtras(horas) });
    const novos = [
      r(9501, "WORKANA AUTOMAÇÃO", "Proposta enviada: Workana — Projeto A", hoje(10)),
      r(9502, "WORKANA AUTOMAÇÃO", "Proposta enviada: Workana — Projeto B", hoje(9)),
      r(9503, "WORKANA AUTOMAÇÃO", "Rodada automática: Workana — 2 enviadas", hoje(8)),
      r(9504, "WORKANA AUTOMAÇÃO", "Rodada automática: Workana — 1 enviada", 24 + 1),
      r(9505, "WORKANA AUTOMAÇÃO", "Proposta enviada: Workana — Ontem", 24 + 2),
      r(9511, "Agente de Propostas", "Proposta respondida: 99Freelas — Landing X — pediu prazo", hoje(7)),
      r(9512, "Agente de Propostas", "Proposta enviada: 99Freelas — Site Y | PDF: sim", hoje(6)),
      r(9513, "Agente de Propostas", "Rodada automática: 99Freelas — 1 enviada. Problema: captcha no login", hoje(5)),
      r(9521, "Agente LinkedIn Parceiros", "Convite enviado: LinkedIn — Pessoa 1", hoje(4)),
      r(9522, "Agente LinkedIn Parceiros", "Rodada automática: LinkedIn — 1 convite", hoje(3)),
      r(9531, "Agente Muse Instagram", "Abordagem enviada: Instagram — @perfil", hoje(2)),
      r(9541, "Agente Google Ads", "Ajuste feito: Google Ads — campanha montada e pausada (Exemplo ilustrativo)", hoje(1)),
    ];
    const regs = tabelas.cerebro_registros;
    regs.registros = [...novos, ...regs.registros].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    regs.linhas = regs.registros.length;

    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      await pagina.locator('.boneco[data-boneco="85"]').waitFor();
      const topo = await pagina.locator('[data-metas-dia="Aquisição"]').innerText();
      confere(`topo da sala: "Hoje: 1 de 4 agentes bateram a meta" (${largura}px)`, topo === "Hoje: 1 de 4 agentes bateram a meta", topo);
      const pilula = async (id) => [await pagina.locator(`[data-meta-dia="${id}"]`).getAttribute("data-estado"), (await pagina.locator(`[data-meta-dia="${id}"]`).innerText()).trim()];
      const p = [await pilula(85), await pilula(86), await pilula(87), await pilula(88)];
      confere(`selo no boneco com feito/meta: verde, vermelho, amarelo e, sem linha de fechamento, azul "até agora" (${largura}px)`, JSON.stringify(p) === JSON.stringify([["batida", "2/2"], ["nao", "! 1/5"], ["parcial", "1/2"], ["andamento", "1/10 até agora"]]), JSON.stringify(p));
      const azul = await pagina.locator('[data-meta-dia="88"]').evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).animationName]);
      confere(`em andamento: azul com animação leve (${largura}px)`, azul[0] === "rgb(76, 141, 255)" && azul[1] === "meta-em-andamento", azul.join(" "));
      const campanha = pagina.locator('[data-campanha-boneco="89"]');
      confere(`Google Ads: pílula "Pausada" e fora da conta da meta (${largura}px)`, (await campanha.innerText()).trim() === "Pausada" && (await pagina.locator('[data-meta-dia="89"]').count()) === 0);
      if (largura === 1280) {
        const sala = await pagina.locator('[data-sala-luz="Aquisição"]').boundingBox();
        await pagina.screenshot({ path: captura("e3-meta-dia-sala"), clip: { x: sala.x, y: sala.y, width: Math.min(sala.width, 1280 - sala.x), height: sala.height } });
      }
      await pagina.locator('.boneco[data-boneco="86"]').click();
      const painel = pagina.locator('[data-painel-boneco="86"] [data-meta-dia-painel]');
      await painel.waitFor();
      confere(`painel: selo "Não bateu" e 1/5 (${largura}px)`, (await painel.locator(".pd-selo-dia").innerText()) === "Não bateu" && (await painel.locator("[data-feito-meta]").innerText()) === "1/5");
      confere(`painel: motivo vindo da rodada de hoje (${largura}px)`, (await painel.locator("[data-motivo]").innerText()) === "Motivo: captcha no login", await painel.locator("[data-motivo]").innerText());
      confere(`painel: aviso "Resposta sem retorno" (${largura}px)`, /Resposta sem retorno: Landing X/.test(await painel.locator("[data-resposta-sem-retorno]").innerText()));
      const acoes = await painel.locator("[data-acoes-hoje] li").allInnerTexts();
      confere(`painel: ações do dia em ordem (${largura}px)`, acoes.length === 3 && /Proposta respondida/.test(acoes[0]) && /Rodada automática/.test(acoes[2]), acoes.join(" | "));
      const bolinhas = await painel.locator(".pd-semana li").evaluateAll((l) => l.map((x) => x.getAttribute("data-estado")));
      confere(`painel: 7 dias em bolinhas (${largura}px)`, bolinhas.length === 7 && bolinhas[6] === "nao", bolinhas.join(","));
      const corDeHoje = await painel.locator(".pd-semana li:last-child i").evaluate((el) => getComputedStyle(el).backgroundColor);
      confere(`painel: a bolinha de hoje sai vermelha (${largura}px)`, corDeHoje === "rgb(229, 72, 77)", corDeHoje);
      const larg = await pagina.locator('[data-painel-boneco="86"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`painel cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      await pagina.screenshot({ path: captura(`e3-meta-dia-painel-${largura}`) });
      await pagina.keyboard.press("Escape");
      await pagina.locator('.boneco[data-boneco="85"]').click();
      const verde = pagina.locator('[data-painel-boneco="85"] [data-meta-dia-painel]');
      await verde.waitFor();
      const semana85 = await verde.locator(".pd-semana li").evaluateAll((l) => l.map((x) => x.getAttribute("data-estado")));
      confere(`Workana: "Meta batida", sem motivo, ontem parcial (1 de 2) (${largura}px)`, (await verde.locator(".pd-selo-dia").innerText()) === "Meta batida" && (await verde.locator("[data-motivo]").count()) === 0 && semana85.slice(5).join(",") === "parcial,batida", semana85.join(","));
      await pagina.keyboard.press("Escape");
      await pagina.locator('.boneco[data-boneco="87"]').click();
      const am = pagina.locator('[data-painel-boneco="87"] [data-meta-dia-painel]');
      await am.waitFor();
      confere(`LinkedIn: "Parcial" e "motivo não informado pelo agente" (${largura}px)`, (await am.locator(".pd-selo-dia").innerText()) === "Parcial" && (await am.locator("[data-motivo]").innerText()) === "Motivo: motivo não informado pelo agente");
      await pagina.keyboard.press("Escape");
      await pagina.locator('.boneco[data-boneco="88"]').click();
      const anda = pagina.locator('[data-painel-boneco="88"] [data-meta-dia-painel]');
      await anda.waitFor();
      const semana88 = await anda.locator(".pd-semana li").evaluateAll((l) => l.map((x) => x.getAttribute("data-estado")));
      const corHoje88 = await anda.locator(".pd-semana li:last-child i").evaluate((el) => getComputedStyle(el).backgroundColor);
      confere(`Instagram sem fechamento: "Em andamento", 1/10 até agora, sem motivo e bolinha de hoje azul (${largura}px)`, (await anda.locator(".pd-selo-dia").innerText()) === "Em andamento" && /1\/10\s+abordagens até agora/.test(await anda.locator(".pd-meta-dia-topo").innerText()) && (await anda.locator("[data-motivo]").count()) === 0 && semana88[6] === "andamento" && corHoje88 === "rgb(76, 141, 255)", `${semana88.join(",")} ${corHoje88}`);
      await pagina.keyboard.press("Escape");
      await pagina.locator('.boneco[data-boneco="89"]').click();
      const g = pagina.locator('[data-painel-boneco="89"]');
      await g.locator("[data-campanha]").waitFor();
      confere(`Google Ads: painel com "Campanha pausada" e a última leitura (${largura}px)`, (await g.locator(".pd-selo-campanha").innerText()) === "Campanha pausada" && /Última leitura: .*campanha montada e pausada/.test(await g.locator("[data-ultima-leitura]").innerText()));
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
  });
};
