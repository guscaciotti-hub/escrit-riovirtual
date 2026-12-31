// Sala "Clientes e Retenção": zona dos líderes e saúde de cada cliente (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const diaIso = (deslocamento) => new Date(Date.now() + deslocamento * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const CLINICA = "c1000000-0000-4000-8000-000000000001";
const LOJA = "c1000000-0000-4000-8000-000000000002";
const id = (n) => `c2000000-0000-4000-8000-00000000000${n}`;
const NOVOS = ["Estúdio Exemplo", "Academia Exemplo", "Padaria Exemplo", "Ótica Exemplo", "Pet Shop Exemplo", "Escola Exemplo"];

const sobrepoe = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

export const saudeClientes = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Clientes e Retenção: líderes e saúde dos clientes");
    // mais clientes ativos (exemplos), para a sala ficar como a de verdade
    NOVOS.forEach((nome, i) => tabelas.clientes.registros.push({ id: id(i + 1), nome, status: "ativo", plataforma: "Meta", valor_mensal: i === 5 ? 300 : 800 + 300 * i, data_entrada: "2025-01-10", origem: null, churn_data: null, churn_motivo: null }));
    tabelas.clientes.linhas = tabelas.clientes.registros.length;
    // líder: Vigia de Gasto; o Leitor de WhatsApp ainda não existe (lugar reservado)
    tabelas.cerebro_participantes.registros.push({ id: 95, nome: "Vigia de Gasto", sala: "Retenção", mesa: null, bloco_id: null, origem: "Vigia de Gasto", etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: 95, salas_convidado: [], arquivado: false });
    tabelas.cerebro_participantes.linhas = tabelas.cerebro_participantes.registros.length;
    // a clínica tem conta com relatório e resultados estáveis, mas fatura vencida há 10 dias; a academia está sem relatório; a loja não tem conta
    const conta = (cid, cliente) => ({ id: cid, meta_account_id: cid, nome: `Conta ${cid}`, cliente_id: cliente, card_label: "VISA *1", last_sync: new Date().toISOString(), ativo: true, arquivado: false });
    tabelas.accounts = { linhas: 2, registros: [conta("a", CLINICA), conta("b", id(2))] };
    const metricas = [];
    for (let d = -28; d <= -1; d++) for (const c of ["a", "b"]) metricas.push({ account_id: c, date: diaIso(d), spend: 100, results: 0, conversas: 5 });
    tabelas.metrics_daily = { linhas: metricas.length, registros: metricas };
    tabelas.sync_runs = { linhas: 1, registros: [{ finished_at: new Date().toISOString() }] };
    tabelas.reports = { linhas: 1, registros: [{ account_id: "a", created_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }] };
    tabelas.faturas.registros.push({ id: "f-vencida", cliente_id: CLINICA, valor: 1500, vencimento: diaIso(-10), status: "pendente", recebido_em: null });
    tabelas.faturas.linhas = tabelas.faturas.registros.length;
    tabelas.cerebro_marcacoes_clientes = { linhas: 0, registros: [], gravavel: true };

    for (const [largura, altura] of [[1280, 800], [1920, 1080], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      await pagina.locator('.escritorio-topo [data-mapa="pronto"]').waitFor();
      await pagina.waitForTimeout(300);
      await pagina.screenshot({ path: captura(`e3-clientes-retencao-${largura}`) });
      // o andar de baixo (Conteúdo, Incubadora e Tecnologia): rola até ele
      await pagina.locator("[data-andar-compacto]").scrollIntoViewIfNeeded();
      await pagina.waitForTimeout(200);
      await pagina.screenshot({ path: captura(`e3-andar-de-baixo-${largura}`) });
      await pagina.evaluate(() => document.querySelector(".escritorio")?.scrollTo(0, 0));
      const salas = await pagina.locator(".escritorio-topo .placa[data-sala]").evaluateAll((l) => l.map((x) => `${x.dataset.sala}=${x.innerText.trim()}`));
      confere(`a Retenção sai; a Clientes se chama "Clientes e Retenção" (${largura}px)`, !salas.some((x) => x.startsWith("Retenção")) && salas.includes("Clientes=Clientes e Retenção"), salas.join(" | "));
      confere(`os clientes não se repetem: um boneco por cliente ativo (${largura}px)`, (await pagina.locator("[data-cliente]").count()) === 8 && (await pagina.locator("[data-cliente-retencao]").count()) === 0);
      // zona dos líderes
      const zona = await pagina.evaluate(() => {
        const sala = document.querySelector('.escritorio-topo .sala-luz[data-sala-luz="Clientes"]').getBoundingClientRect();
        const vigia = document.querySelector('.escritorio-topo .boneco[data-boneco="95"]').getBoundingClientRect();
        const reservado = document.querySelector("[data-rotulo-reservado]")?.getBoundingClientRect();
        const cadeiras = [...document.querySelectorAll(".escritorio-topo [data-cliente], .escritorio-topo [data-cadeira-vazia]")].map((e) => e.getBoundingClientRect().left);
        const topos = [...document.querySelectorAll(".escritorio-topo [data-cliente], .escritorio-topo [data-cadeira-vazia]")].map((e) => e.getBoundingClientRect().top);
        // na tela larga, à esquerda das cadeiras; na estreita, em cima delas
        const antes = !!reservado && (Math.max(vigia.right, reservado.right) <= Math.min(...cadeiras) || Math.max(vigia.bottom, reservado.bottom) <= Math.min(...topos));
        return { dentro: vigia.left >= sala.left && vigia.right <= sala.right && vigia.top >= sala.top && vigia.bottom <= sala.bottom, antes, reservado: !!reservado };
      });
      confere(`zona dos líderes: Vigia de Gasto e o Leitor de WhatsApp reservado, separados das cadeiras (${largura}px)`, zona.dentro && zona.antes, JSON.stringify(zona));
      confere(`Leitor de WhatsApp: "conectado, aguardando 1º roda" no lugar de "em espera" (${largura}px)`, (await pagina.locator("[data-reservado-selo]").innerText()).replace(/\s+/g, " ") === "conectado, aguardando 1º roda");
      const status = await pagina.locator("[data-status-leitor]").innerText();
      confere(`Leitor de WhatsApp: hora da última mensagem e quantas chegaram hoje (${largura}px)`, /^msg \d{2}:\d{2} · 2 hoje$/.test(status.replace(/\s+/g, " ")) && (await pagina.locator("[data-status-leitor][data-parada]").count()) === 0, status);
      const funcoes = await pagina.locator("[data-funcao-lider]").evaluateAll((l) => l.map((x) => `${x.dataset.funcaoLider}: ${x.firstChild?.textContent}`));
      confere(`cada líder com a função numa linha embaixo (${largura}px)`, funcoes.join(" | ") === "Vigia de Gasto: teto e saldo das contas | Leitor de WhatsApp: humor dos clientes nas conversas | Leitor de Reuniões: reuniões com os clientes", funcoes.join(" | "));
      const faixas = await pagina.locator(".escritorio-topo [data-faixa-abc]").evaluateAll((l) => l.map((x) => x.dataset.faixaAbc).join(""));
      confere(`as faixas A, B e C continuam separadas (${largura}px)`, faixas === "ABC" && (await pagina.locator(".escritorio-topo .faixa-divisoria").count()) === 2, faixas);
      const vigia = await pagina.locator('[data-vigia="95"] b').evaluateAll((l) => l.map((x) => `${x.dataset.cor}:${x.textContent}`));
      confere(`Vigia de Gasto: só o número de alertas (${largura}px)`, vigia.join(",") === "verde:0", vigia.join(","));
      // saúde: bolinhas, sem selo de texto
      const cores = await pagina.locator(".escritorio-topo [data-rotulo-cliente]").evaluateAll((l) => Object.fromEntries(l.map((x) => [x.dataset.rotuloCliente, x.querySelector(".bolinha-saude")?.dataset.cor])));
      confere(`bolinha ao lado do nome: clínica vermelha, academia amarela, loja verde (${largura}px)`, cores[CLINICA] === "vermelho" && cores[id(2)] === "amarelo" && cores[LOJA] === "verde" && Object.values(cores).every(Boolean), JSON.stringify(cores));
      const barras = await pagina.locator(".escritorio-topo [data-humor-cliente]").evaluateAll((l) => l.map((x) => ({ id: x.dataset.humorCliente, sem: x.hasAttribute("data-sem-leitura"), cores: [...x.children].map((i) => i.dataset.cor).join(","), titulo: x.title })));
      confere(`barrinha de humor embaixo de cada cliente, toda cinza sem leitura (${largura}px)`, barras.length === 8 && barras.every((b) => b.sem && b.cores === "sem,sem,sem,sem,sem,sem,sem" && /sem leitura/.test(b.titulo)), JSON.stringify(barras[0]));
      confere(`a barrinha não substitui a bolinha (${largura}px)`, (await pagina.locator(".escritorio-topo [data-rotulo-cliente] .bolinha-saude").count()) === 8);
      confere(`nada de selo com texto em cima do boneco (${largura}px)`, (await pagina.locator(".saude-boneco").count()) === 0);
      confere(`o motivo aparece ao passar o mouse; no verde, "Tudo certo" (${largura}px)`, (await pagina.locator(`[data-cliente="${CLINICA}"]`).getAttribute("title")) === "Clínica Odonto Exemplo · fatura 10d" && (await pagina.locator(`[data-cliente="${LOJA}"]`).getAttribute("title")) === "Loja Exemplo · Tudo certo");
      const topo = await pagina.locator('[data-saude-sala="Clientes"]').innerText();
      confere(`topo numa linha: verdes, amarelos, vermelhos, MRR em risco e saídas (${largura}px)`, topo === "6 verdes · 1 amarelo · 1 vermelho · MRR em risco R$ 1.500,00 · 1 saída no mês", topo);
      // nomes, bolinhas e números não encostam uns nos outros
      const caixas = await pagina.evaluate(() => [...document.querySelectorAll(".escritorio-topo .boneco-rotulo, .escritorio-topo .vigia-boneco, .escritorio-topo [data-reservado-selo], .escritorio-topo .funcao-lider, .escritorio-topo .barra-humor, .escritorio-topo [data-saude-sala], .escritorio-topo .placa, .escritorio-topo .selo-sala, .escritorio-topo .faixa-placa")].map((e) => {
        const r = e.getBoundingClientRect();
        return { quem: e.className + (e.textContent ?? "").slice(0, 14), left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      }));
      const batem = [];
      for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) if (sobrepoe(caixas[i], caixas[j])) batem.push(`${caixas[i].quem} x ${caixas[j].quem}`);
      confere(`nomes, bolinhas e números não se encostam (${largura}px)`, batem.length === 0, batem.join(" | "));
      await pagina.locator(`[data-cliente="${CLINICA}"]`).click();
      const painel = pagina.locator(`[data-painel-cliente="${CLINICA}"]`);
      await painel.locator("[data-saude-cliente]").waitFor();
      const texto = await painel.innerText();
      confere(`clicando: todos os sinais, valor mensal e tempo de casa (${largura}px)`, /fatura vencida há 10 dias/.test(texto) && /R\$\s?1\.500,00/.test(texto) && /desde 02\/06\/2025/.test(texto), texto.slice(0, 400));
      await painel.locator(".pb-fechar").click();
      await pagina.locator("[data-reservado]").click();
      await pagina.locator("[data-alertas-reservado]").waitFor();
      const ficha = await pagina.locator('[data-painel-reservado="Leitor de WhatsApp"]').innerText();
      confere(`clicando no Leitor de WhatsApp: a ficha com a função e os alertas (${largura}px)`, /aguardando 1º roda/i.test(ficha) && /Última mensagem/i.test(ficha) && /Chegaram hoje/i.test(ficha) && /Alertas/i.test(ficha) && /humor dos clientes/.test(ficha) && !/em espera/i.test(ficha), ficha.slice(0, 200));
      await pagina.locator('[data-painel-reservado] .pb-fechar').click();
      await pagina.locator('.escritorio-topo .boneco[data-boneco="95"]').click();
      confere(`clicando no Vigia de Gasto: a ficha com os alertas (${largura}px)`, (await pagina.locator('[data-painel-boneco="95"] [data-vigia-painel]').count()) === 1);
      await pagina.screenshot({ path: captura(`e3-clientes-retencao-ficha-${largura}`) });
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }

    // marcação manual: verde com motivo vale acima da fatura vencida; tirar volta ao automático
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    await pagina.locator(`[data-cliente="${CLINICA}"]`).click();
    const painel = pagina.locator(`[data-painel-cliente="${CLINICA}"]`);
    await painel.locator('[data-marcar="verde"]').click();
    await painel.locator('input[placeholder="ex.: insatisfeito"]').fill("acordo de pagamento");
    await painel.locator("[data-salvar-marcacao]").click();
    await painel.locator("[data-marcacao]").waitFor();
    confere("a marcação manual fica gravada na tabela de marcações", tabelas.cerebro_marcacoes_clientes.registros.some((r) => r.cliente_id === CLINICA && r.cor === "verde" && r.motivo === "acordo de pagamento"));
    await pagina.locator(`[data-rotulo-cliente="${CLINICA}"] .bolinha-saude[data-cor="verde"]`).waitFor();
    confere("com a marcação, a bolinha fica verde e o motivo é o dela", (await pagina.locator(`[data-cliente="${CLINICA}"]`).getAttribute("title")) === "Clínica Odonto Exemplo · acordo de pagamento");
    await painel.locator("[data-tirar-marcacao]").click();
    await pagina.locator(`[data-rotulo-cliente="${CLINICA}"] .bolinha-saude[data-cor="vermelho"]`).waitFor();
    confere("tirar a marcação volta ao automático", tabelas.cerebro_marcacoes_clientes.registros.every((r) => r.cliente_id !== CLINICA));
    await contexto.close();

    // Leitor de WhatsApp com a primeira leitura: humor no boneco e o sinal na bolinha de cada cliente
    const ha = (min) => new Date(Date.now() - min * 60_000).toISOString();
    const registro = (n, texto, min) => ({ id: 9000 + n, sala_id: null, origem: "Leitor de WhatsApp", bloco: "Evoluze", tipo: "achado", texto, created_at: ha(min) });
    tabelas.cerebro_registros.registros.unshift(
      registro(1, "Rodada automática: Leitor de WhatsApp, 14 conversas lidas", 5),
      registro(2, "Saúde WhatsApp: Loja Exemplo — VERMELHO — reclamou do atraso na campanha", 6),
      registro(3, "Saúde WhatsApp: Padaria Exemplo — AMARELO — sem resposta há 5 dias", 7),
      registro(4, "Saúde WhatsApp: Estúdio Exemplo — VERDE — elogiou o resultado", 8),
      // dias anteriores da loja: verde há 4 e 3 dias, amarelo há 2 (e uma leitura mais velha no mesmo dia, que não vale)
      registro(5, "Saúde WhatsApp: Loja Exemplo — VERDE — tranquilo", 4 * 1440),
      registro(6, "Saúde WhatsApp: Loja Exemplo — VERDE — tranquilo", 3 * 1440),
      registro(7, "Saúde WhatsApp: Loja Exemplo — AMARELO — demorou a responder", 2 * 1440),
      registro(8, "Saúde WhatsApp: Loja Exemplo — VERMELHO — leitura mais velha do dia", 2 * 1440 + 30),
    );
    tabelas.cerebro_registros.linhas = tabelas.cerebro_registros.registros.length;
    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const ctx = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pg = await ctx.newPage();
      const erros = ouvirErros(pg);
      await entrar(pg, BASE);
      await pg.goto(`${BASE}/escritorio`);
      await pg.locator('.escritorio-topo [data-mapa="pronto"]').waitFor();
      const humor = await pg.locator("[data-leitor-humor] b").evaluateAll((l) => l.map((x) => `${x.dataset.cor}:${x.textContent}`));
      confere(`Leitor: verdes, amarelos e vermelhos da última leitura no boneco (${largura}px)`, humor.join(",") === "vermelho:1,amarelo:1,verde:1", humor.join(","));
      confere(`Leitor: sem o selo "aguardando" depois da 1ª leitura (${largura}px)`, (await pg.locator("[data-reservado-selo]").count()) === 0);
      confere(`Leitor: a hora da última rodada na linha de status (${largura}px)`, /^roda \d{2}:\d{2} · msg \d{2}:\d{2} · 2 hoje$/.test((await pg.locator("[data-status-leitor]").innerText()).replace(/\s+/g, " ")));
      const cores = await pg.locator(".escritorio-topo [data-rotulo-cliente]").evaluateAll((l) => Object.fromEntries(l.map((x) => [x.dataset.rotuloCliente, x.querySelector(".bolinha-saude")?.dataset.cor])));
      confere(`WhatsApp vermelho deixa a loja vermelha; amarelo deixa a padaria amarela (${largura}px)`, cores[LOJA] === "vermelho" && cores[id(3)] === "amarelo" && cores[id(1)] === "verde", JSON.stringify(cores));
      const titulo = await pg.locator(`[data-rotulo-cliente="${LOJA}"]`).getAttribute("title");
      confere(`ao passar o mouse, o motivo do WhatsApp aparece (${largura}px)`, titulo === "Loja Exemplo · WhatsApp: reclamou do atraso na campanha", titulo);
      const tituloAcademia = await pg.locator(`[data-rotulo-cliente="${id(2)}"]`).getAttribute("title");
      confere(`os outros motivos continuam (${largura}px)`, tituloAcademia === "Academia Exemplo · sem relatório", tituloAcademia);
      const barra = await pg.locator(`[data-humor-cliente="${LOJA}"]`).evaluate((x) => ({ cores: [...x.children].map((i) => i.dataset.cor), titulo: x.title, sem: x.hasAttribute("data-sem-leitura") }));
      const [d4, d3, d2] = [4, 3, 2].map((n) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
      const hojeSp = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const esperado = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })).map((dia) => (dia === hojeSp ? "vermelho" : dia === d2 ? "amarelo" : dia === d3 || dia === d4 ? "verde" : "sem"));
      confere(`barrinha da loja: um pedaço por dia, a última leitura de cada dia, hoje à direita (${largura}px)`, barra.cores.join(",") === esperado.join(",") && !barra.sem, barra.cores.join(","));
      confere(`barrinha: "Humor: cor — motivo — tendência 7 dias" (${largura}px)`, barra.titulo === "Humor: vermelho — reclamou do atraso na campanha — tendência 7 dias: piorando", barra.titulo);
      const estudio = await pg.locator(`[data-humor-cliente="${id(1)}"]`).getAttribute("title");
      confere(`uma leitura só: tendência estável (${largura}px)`, estudio === "Humor: verde — elogiou o resultado — tendência 7 dias: estável", estudio);
      const caixas = await pg.evaluate(() => [...document.querySelectorAll(".escritorio-topo .boneco-rotulo, .escritorio-topo .vigia-boneco, .escritorio-topo .funcao-lider, .escritorio-topo [data-saude-sala], .escritorio-topo .barra-humor, .escritorio-topo .selo-pre-pago")].map((e) => { const r = e.getBoundingClientRect(); return { quem: e.className + (e.textContent ?? "").slice(0, 14), left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
      const batem = [];
      for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) if (sobrepoe(caixas[i], caixas[j])) batem.push(`${caixas[i].quem} x ${caixas[j].quem}`);
      confere(`Leitor ativo: nada se encosta (${largura}px)`, batem.length === 0, batem.join(" | "));
      await pg.screenshot({ path: captura(`e3-leitor-${largura}`) });
      await pg.locator("[data-reservado]").click();
      const ficha = pg.locator('[data-painel-reservado="Leitor de WhatsApp"]');
      await ficha.locator("[data-alertas-reservado]").waitFor();
      const textoFicha = await ficha.innerText();
      confere(`ficha do Leitor: humor, última leitura e rodada, alertas com o motivo (${largura}px)`, /1\s*vermelhos/.test(textoFicha) && /Última leitura/.test(textoFicha) && /última roda/.test(textoFicha) && /reclamou do atraso/.test(textoFicha) && /sem resposta há 5 dias/.test(textoFicha) && !/elogiou/.test(textoFicha), textoFicha.slice(0, 400));
      await pg.screenshot({ path: captura(`e3-leitor-ficha-${largura}`) });
      confere(`Leitor ativo: nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await ctx.close();
    }
    // última mensagem há mais de 6 h: aviso amarelo "conexão parada?"
    tabelas.whatsapp_mensagens = { linhas: 1, registros: [{ criado_em: new Date(Date.now() - 7 * 3_600_000).toISOString() }] };
    const ctx = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pg = await ctx.newPage();
    await entrar(pg, BASE);
    await pg.goto(`${BASE}/escritorio`);
    const parada = pg.locator("[data-status-leitor][data-parada]");
    await parada.waitFor();
    confere('mais de 6 h sem mensagem: "conexão parada?" em amarelo', /^conexão parada\? · roda/.test(await parada.innerText()));
    await pg.locator("[data-reservado]").click();
    confere('ficha: aviso amarelo de conexão parada', (await pg.locator("[data-leitor-parada]").count()) === 1);
    await ctx.close();

    // bolinha de status da conexão (whatsapp_status): desconectado = vermelho com "caiu às"; a tela pede de novo a cada minuto
    const minAtras = (m) => new Date(Date.now() - m * 60_000).toISOString();
    tabelas.whatsapp_status = { linhas: 1, registros: [{ id: 1, conectado: false, conectado_desde: null, ultimo_sinal: minAtras(30), ultima_mensagem_em: minAtras(40), motivo_desconexao: "sessão encerrada (Exemplo ilustrativo)", atualizado_em: minAtras(25) }] };
    const hm = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const c = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const p = await c.newPage();
      const erros = ouvirErros(p);
      await entrar(p, BASE);
      await p.goto(`${BASE}/escritorio`);
      const bola = p.locator("[data-conexao-whatsapp]");
      await bola.waitFor();
      const caiu = hm(tabelas.whatsapp_status.registros[0].atualizado_em);
      confere(`bolinha do WhatsApp: vermelha, "caiu às" e o motivo no mouse (${largura}px)`, (await bola.getAttribute("data-conexao-whatsapp")) === "vermelho" && (await bola.getAttribute("title")) === `caiu às ${caiu} · sessão encerrada (Exemplo ilustrativo)` && (await bola.evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgb(229, 72, 77)", await bola.getAttribute("title"));
      confere(`"caiu às ${caiu}" à vista no boneco (${largura}px)`, (await p.locator("[data-caiu-whatsapp]").innerText()) === `caiu às ${caiu}`);
      const sobre = await p.evaluate(() => {
        const caixa = (el) => el.getBoundingClientRect();
        const a = caixa(document.querySelector("[data-status-leitor]"));
        const vizinhos = [...document.querySelectorAll(".funcao-lider, .boneco-rotulo, .cliente-rotulo")].filter((el) => !el.contains(document.querySelector("[data-status-leitor]")));
        return vizinhos.filter((el) => { const b = caixa(el); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map((el) => `${el.className}:${el.textContent.slice(0, 30)}:${JSON.stringify(caixa(el))}|${JSON.stringify(a)}`);
      });
      confere(`"caiu às" não encosta em vizinhos (${largura}px)`, sobre.length === 0, sobre.join(" ; "));
      if (largura === 1280) await p.screenshot({ path: captura("e3-leitor-conexao-1280") });
      // conectado agora, sinal fresco: a rota da bolinha responde verde
      tabelas.whatsapp_status.registros[0] = { id: 1, conectado: true, conectado_desde: minAtras(120), ultimo_sinal: minAtras(1), ultima_mensagem_em: minAtras(10), motivo_desconexao: null, atualizado_em: minAtras(1) };
      const r = await p.request.get(`${BASE}/api/whatsapp-status`);
      const corpo = await r.json();
      confere(`rota da bolinha: verde e "conectado desde · última msg" (${largura}px)`, r.status() === 200 && corpo.status?.cor === "verde" && corpo.status.titulo === `conectado desde ${hm(minAtras(120))} · última msg ${hm(minAtras(10))}`, JSON.stringify(corpo));
      tabelas.whatsapp_status.registros[0] = { id: 1, conectado: false, conectado_desde: null, ultimo_sinal: minAtras(30), ultima_mensagem_em: minAtras(40), motivo_desconexao: "sessão encerrada (Exemplo ilustrativo)", atualizado_em: minAtras(25) };
      confere(`bolinha do WhatsApp: nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await c.close();
    }
    const fora = await navegador.newContext();
    const semSessao = await fora.request.get(`${BASE}/api/whatsapp-status`, { maxRedirects: 0 });
    confere("rota da bolinha sem login: não entrega dado", semSessao.status() !== 200 || !(await semSessao.text()).includes("cor"), String(semSessao.status()));
    await fora.close();
  });
};
