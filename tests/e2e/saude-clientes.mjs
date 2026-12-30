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
      confere(`Leitor de WhatsApp em espera (${largura}px)`, (await pagina.locator("[data-reservado-selo]").innerText()) === "em espera");
      const funcoes = await pagina.locator("[data-funcao-lider]").evaluateAll((l) => l.map((x) => `${x.dataset.funcaoLider}: ${x.textContent}`));
      confere(`cada líder com a função numa linha embaixo (${largura}px)`, funcoes.join(" | ") === "Vigia de Gasto: teto e saldo das contas | Leitor de WhatsApp: humor dos clientes nas conversas (em espera)", funcoes.join(" | "));
      const faixas = await pagina.locator(".escritorio-topo [data-faixa-abc]").evaluateAll((l) => l.map((x) => x.dataset.faixaAbc).join(""));
      confere(`as faixas A, B e C continuam separadas (${largura}px)`, faixas === "ABC" && (await pagina.locator(".escritorio-topo .faixa-divisoria").count()) === 2, faixas);
      const vigia = await pagina.locator('[data-vigia="95"] b').evaluateAll((l) => l.map((x) => `${x.dataset.cor}:${x.textContent}`));
      confere(`Vigia de Gasto: só o número de alertas (${largura}px)`, vigia.join(",") === "verde:0", vigia.join(","));
      // saúde: bolinhas, sem selo de texto
      const cores = await pagina.locator(".escritorio-topo [data-rotulo-cliente]").evaluateAll((l) => Object.fromEntries(l.map((x) => [x.dataset.rotuloCliente, x.querySelector(".bolinha-saude")?.dataset.cor])));
      confere(`bolinha ao lado do nome: clínica vermelha, academia amarela, loja verde (${largura}px)`, cores[CLINICA] === "vermelho" && cores[id(2)] === "amarelo" && cores[LOJA] === "verde" && Object.values(cores).every(Boolean), JSON.stringify(cores));
      confere(`nada de selo com texto em cima do boneco (${largura}px)`, (await pagina.locator(".saude-boneco").count()) === 0);
      confere(`o motivo aparece ao passar o mouse; no verde, "Tudo certo" (${largura}px)`, (await pagina.locator(`[data-cliente="${CLINICA}"]`).getAttribute("title")) === "Clínica Odonto Exemplo · fatura 10d" && (await pagina.locator(`[data-cliente="${LOJA}"]`).getAttribute("title")) === "Loja Exemplo · Tudo certo");
      const topo = await pagina.locator('[data-saude-sala="Clientes"]').innerText();
      confere(`topo numa linha: verdes, amarelos, vermelhos, MRR em risco e saídas (${largura}px)`, topo === "6 verdes · 1 amarelo · 1 vermelho · MRR em risco R$ 1.500,00 · 1 saída no mês", topo);
      // nomes, bolinhas e números não encostam uns nos outros
      const caixas = await pagina.evaluate(() => [...document.querySelectorAll(".escritorio-topo .boneco-rotulo, .escritorio-topo .vigia-boneco, .escritorio-topo [data-reservado-selo], .escritorio-topo .funcao-lider, .escritorio-topo [data-saude-sala], .escritorio-topo .placa, .escritorio-topo .selo-sala, .escritorio-topo .faixa-placa")].map((e) => {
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
      confere(`clicando no Leitor de WhatsApp: a ficha com a função e os alertas (${largura}px)`, /em espera/i.test(ficha) && /Alertas/i.test(ficha) && /humor dos clientes/.test(ficha), ficha.slice(0, 200));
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
  });
};
