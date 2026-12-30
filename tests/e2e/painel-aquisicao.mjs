// Painel da sala Aquisição: quadro e selo abrem o painel do núcleo (Exemplo ilustrativo).
import { confereRodadaDeHoje, captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const painelAquisicao = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Painel da sala Aquisição");
    const participantes = tabelas.cerebro_participantes;
    const base = { sala: "Aquisição", mesa: null, bloco_id: null, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, salas_convidado: [], arquivado: false };
    participantes.registros.push({ ...base, id: 96, nome: "Agente Exemplo A", origem: "Agente Exemplo A", ordem: 96 }, { ...base, id: 97, nome: "Agente Exemplo B", origem: "Agente Exemplo B", ordem: 97 }, { ...base, id: 95, nome: "Workana (chat)", origem: "WORKANA AUTOMAÇÃO, Agente de Propostas", ordem: 95 }, { ...base, id: 98, nome: "Agente 99 Freela", origem: "Agente 99 Freela, Agente de Propostas", ordem: 98 }, { ...base, id: 99, nome: "Agente Google Ads", origem: "Agente Google Ads", ordem: 99 });
    participantes.linhas = participantes.registros.length;
    const r = (id, origem, texto, horas) => ({ id, sala_id: null, origem, bloco: "Evoluze", tipo: "resultado", texto, created_at: horasAtras(horas) });
    // "hoje" no fuso de São Paulo: o que tem menos horas que a hora de agora em SP é de hoje
    const horaSP = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    const hoje = Math.min(0.2, horaSP / 2 + 0.01);
    const novos = [
      ...Array.from({ length: 10 }, (_, i) => r(9300 + i, "Agente Exemplo A", `Proposta enviada: Workana — Projeto ${i}`, i < 4 ? hoje : 24 * 3)),
      r(9320, "Agente Exemplo A", "Proposta respondida: Workana — Projeto 1", hoje),
      r(9321, "Agente Exemplo A", "Call agendada: Workana — Projeto 1", hoje),
      r(9322, "Agente Exemplo A", "Proposta fechada: Workana — Projeto 1 — R$1.500/mês", 24 * 3),
      r(9323, "Agente Exemplo A", "Rodada automática: Workana — ok", hoje),
      r(9330, "Agente Exemplo B", "Abordagem enviada: Instagram — @perfil — dentista", 24 * 2),
      r(9331, "Agente Exemplo B", "Proposta respondida: Instagram — @perfil", 24 * 2),
      r(9340, "Agente Exemplo A", "Proposta enviada: Workana — Antigo", 24 * 10),
      r(9350, "Agente de Propostas", "Proposta enviada: Workana — Site novo", 24 * 4),
      r(9351, "Agente de Propostas", "Proposta enviada: 99Freelas — Landing | PDF: sim", 24 * 4),
      r(9352, "Agente de Propostas", "Caixa verificada: Workana — 1 mensagem nova", 24 * 4),
      r(9360, "Agente Google Ads", "Rodada automática: Google Ads — gasto R$ 80,00; 20 cliques; CPC R$ 4,00; 2 leads; 1 qualificado; CPL R$ 40,00", 24 * 5),
      r(9361, "Agente Google Ads", "Lead recebido: Google Ads — site Evoluze", 24 * 5),
      r(9362, "Agente Google Ads", "Lead recebido: Google Ads — site Gustavo", 24 * 5),
      r(9363, "Agente Google Ads", "Lead qualificado: Google Ads — site Evoluze", 24 * 5),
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
      const selo = pagina.locator('[data-selo="Aquisição"]');
      await selo.waitFor();
      const textoDoSelo = await selo.innerText();
      confere(`selo da sala: envios e respostas de 7 dias (${largura}px)`, /^\d+ envios? · \d+ respostas? \(7d\)$/.test(textoDoSelo) && textoDoSelo.startsWith("13 envios · 4 respostas"), textoDoSelo);
      const quadro = pagina.locator('[data-quadro="Aquisição"]');
      confere(`o quadro da parede é um botão (${largura}px)`, (await quadro.count()) === 1);
      if (largura === 1280) {
        await quadro.focus();
        const caixa = await pagina.locator('[data-sala-luz="Aquisição"]').boundingBox();
        await pagina.screenshot({ path: captura("e3-quadro-aquisicao"), clip: { x: caixa.x, y: caixa.y, width: Math.min(caixa.width, 1280 - caixa.x), height: caixa.height / 2 } });
      }
      await quadro.click();
      const painel = pagina.locator("[data-painel-aquisicao]");
      await painel.waitFor();
      confere(`o quadro abre o painel da sala (${largura}px)`, (await painel.locator("h2").innerText()) === "Painel da sala");
      const cartao = async (id) => (await painel.locator(`[data-cartao="${id}"] .pa-cartao-valor`).innerText()).trim();
      confere(`Hoje: envios, respostas, taxa e calls (${largura}px)`, (await cartao("envios")) === "4" && (await cartao("respostas")) === "1" && (await cartao("taxa")) === "25%" && (await cartao("calls")) === "1", [await cartao("envios"), await cartao("respostas"), await cartao("taxa")].join(" "));
      const seta = await painel.locator('[data-cartao="envios"] .pa-variacao').getAttribute("data-variacao");
      confere(`seta de comparação com ontem (${largura}px)`, seta === "subiu", String(seta));
      await painel.locator('[data-periodo="d7"]').click();
      confere(`7 dias soma os agentes da sala, com os leads do Google (${largura}px)`, (await cartao("envios")) === "13" && (await cartao("respostas")) === "4" && /1\.500/.test(await cartao("reais")), await cartao("envios"));
      const funil = (await painel.locator(".pa-funil li").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
      confere(`funil com a conversão de cada etapa e os qualificados (${largura}px)`, funil.length === 5 && funil[1].endsWith("4 31%") && funil[2].startsWith("Qualificadas") && funil[4].endsWith("1 100%"), funil.join(" | "));
      // o histórico antigo do "Agente de Propostas" se divide: Workana no Workana (chat), 99Freelas no Agente 99 Freela
      const linhaW = painel.locator('tr[data-agente="95"]');
      const linhaN = painel.locator('tr[data-agente="98"]');
      const textoW = (await linhaW.innerText()).replace(/\s+/g, " ");
      const textoN = (await linhaN.innerText()).replace(/\s+/g, " ");
      confere(`Workana (chat) e Agente 99 Freela, cada um com a sua plataforma, PDFs e caixa (${largura}px)`, textoW.startsWith("Workana (chat) Caixa: ") && / 1 0 0 /.test(` ${textoW.split(/\d{2}:\d{2}/)[1]} `) && textoN.startsWith("Agente 99 Freela Caixa: sem checagem") && !/sem checagem/.test(textoW) && /sem checagem/.test(textoN) && / 1 1 0 /.test(` ${textoN.split("checagem")[1]} `), `${textoW} | ${textoN}`);
      confere(`barra da meta de 10% (${largura}px)`, (await painel.locator('[data-meta-resposta="batida"]').count()) === 1);
      const linhaA = painel.locator('tr[data-agente="96"]');
      confere(`tabela por agente, com status de hoje (${largura}px)`, (await linhaA.locator('.pa-status[data-status="hoje"]').count()) === 1 && (await painel.locator('tr[data-agente="97"] .pa-status[data-status="sem"]').count()) === 1);
      await pagina.waitForTimeout(400);
      const larg = await pagina.locator(".escritorio-lateral").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`o painel cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      await pagina.screenshot({ path: captura(`e3-painel-aquisicao-${largura}`) });
      await linhaA.click();
      const individual = pagina.locator('[data-painel-boneco="96"]');
      await individual.waitFor();
      confere(`a linha abre o painel do agente (${largura}px)`, true);
      await confereRodadaDeHoje(confere, individual, `rodada de hoje no topo do agente (${largura}px)`, hoje);
      await individual.locator(".pb-voltar").first().click();
      await painel.waitFor();
      confere(`voltar leva ao painel da sala (${largura}px)`, true);
      await pagina.keyboard.press("Escape");
      await selo.click();
      await painel.waitFor();
      confere(`o selo também abre o painel da sala (${largura}px)`, true);
      await pagina.keyboard.press("Escape");
      await pagina.locator('[data-gerenciar="Aquisição"]').click();
      confere(`o nome da sala continua abrindo o gerenciar (${largura}px)`, (await pagina.locator('[data-painel-sala="Aquisição"]').count()) === 1);
      if (largura === 1280) {
        await pagina.keyboard.press("Escape");
        await pagina.locator('.boneco[data-boneco="99"]').click();
        const g = pagina.locator('[data-painel-boneco="99"] [data-google]');
        await g.waitFor();
        const numero = async (n) => (await g.locator(`[data-numero="${n}"] dd`).innerText()).replace(/\s/g, " ");
        confere("painel do Google Ads: números da última rodada", (await numero("Gasto")) === "R$ 80,00" && (await numero("Cliques")) === "20" && (await numero("CPL")) === "R$ 40,00", await numero("Gasto"));
        const ev = (await g.locator('[data-site="Evoluze"]').innerText()).replace(/\s+/g, " ");
        const gu = (await g.locator('[data-site="Gustavo"]').innerText()).replace(/\s+/g, " ");
        confere("placar do A/B: Evoluze x Gustavo, leads e qualificados", ev === "Evoluze 1 1 1 1" && gu === "Gustavo 1 0 1 0", `${ev} | ${gu}`);
        confere("placar diz quem está na frente", /Evoluze na frente em qualificados/.test(await g.locator("[data-placar-resumo]").innerText()));
        await pagina.keyboard.press("Escape");
        await pagina.locator('.boneco[data-boneco="95"]').click();
        const caixa = pagina.locator('[data-painel-boneco="95"] [data-caixa-de="Workana"]');
        await caixa.waitFor();
        const colunasW = await pagina.locator('[data-painel-boneco="95"] [data-desempenho] thead th').allInnerTexts();
        confere("Workana (chat): painel só da Workana, com a última checagem de caixa", /1 mensagem nova/.test(await caixa.innerText()) && colunasW.join("|").trim() === "|Workana" && (await pagina.locator('[data-painel-boneco="95"] [data-caixa-de="99Freelas"]').count()) === 0, colunasW.join("|"));
        confere("Workana (chat): o link do chat pode ser colado/trocado", (await pagina.locator('[data-painel-boneco="95"] [data-editar-link]').count()) === 1);
        await pagina.keyboard.press("Escape");
        await pagina.locator('.boneco[data-boneco="98"]').click();
        const linhasN = pagina.locator('[data-painel-boneco="98"] [data-desempenho]');
        await linhasN.waitFor();
        confere("Agente 99 Freela: painel só da 99Freelas, com a proposta antiga e o PDF", (await linhasN.locator('[data-linha="enviadas-7"] td').allInnerTexts()).join("|") === "1" && (await linhasN.locator('[data-caixa-de="99Freelas"]').count()) === 1);
        await pagina.screenshot({ path: captura("e3-painel-google") });
      }
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
  });
};
