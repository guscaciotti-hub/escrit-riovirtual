// Semáforo de saúde por cliente na sala Retenção (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const diaIso = (deslocamento) => new Date(Date.now() + deslocamento * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const CLINICA = "c1000000-0000-4000-8000-000000000001";
const LOJA = "c1000000-0000-4000-8000-000000000002";

export const saudeClientes = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Semáforo de saúde dos clientes na Retenção");
    // a clínica tem conta com relatório e resultados estáveis, mas fatura vencida há 10 dias; a loja não tem conta
    tabelas.accounts = { linhas: 1, registros: [{ id: "a", meta_account_id: "111", nome: "Conta da Clínica", cliente_id: CLINICA, card_label: "VISA *1", last_sync: new Date().toISOString(), ativo: true, arquivado: false }] };
    const metricas = [];
    for (let d = -28; d <= -1; d++) metricas.push({ account_id: "a", date: diaIso(d), spend: 100, results: 0, conversas: 5 });
    tabelas.metrics_daily = { linhas: metricas.length, registros: metricas };
    tabelas.reports = { linhas: 1, registros: [{ account_id: "a", created_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }] };
    tabelas.faturas.registros.push({ id: "f-vencida", cliente_id: CLINICA, valor: 1500, vencimento: diaIso(-10), status: "pendente", recebido_em: null });
    tabelas.faturas.linhas = tabelas.faturas.registros.length;
    tabelas.cerebro_marcacoes_clientes = { linhas: 0, registros: [], gravavel: true };

    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      const clinica = pagina.locator(`[data-cliente-retencao="${CLINICA}"]`);
      await clinica.waitFor();
      confere(`um boneco por cliente ativo na Retenção (${largura}px)`, (await pagina.locator("[data-cliente-retencao]").count()) === 2);
      confere(`clínica vermelha por fatura vencida há 10 dias; loja verde (${largura}px)`, (await clinica.getAttribute("data-cor")) === "vermelho" && (await pagina.locator(`[data-cliente-retencao="${LOJA}"]`).getAttribute("data-cor")) === "verde");
      const selo = await pagina.locator(`[data-saude-boneco="${CLINICA}"]`).innerText();
      confere(`no boneco: a cor e o motivo principal (${largura}px)`, selo === "fatura 10d", selo);
      const topo = await pagina.locator('[data-saude-sala="Retenção"]').innerText();
      confere(`topo da sala: verdes, amarelos, vermelhos e MRR em risco (${largura}px)`, /^1 verde, 0 amarelos, 1 vermelho · MRR em risco R\$\s?1\.500,00$/.test(topo), topo);
      await pagina.screenshot({ path: captura(`e3-saude-sala-${largura}`) });
      await clinica.click();
      const painel = pagina.locator(`[data-painel-cliente="${CLINICA}"]`);
      await painel.locator("[data-saude-cliente]").waitFor();
      const texto = await painel.innerText();
      confere(`ficha: todos os sinais, valor mensal e tempo de casa (${largura}px)`, /fatura vencida há 10 dias/.test(texto) && /R\$\s?1\.500,00/.test(texto) && /desde 02\/06\/2025/.test(texto), texto.slice(0, 400));
      const larg = await painel.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`ficha cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      await pagina.screenshot({ path: captura(`e3-saude-${largura}`) });
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }

    // marcação manual: verde com motivo vale acima da fatura vencida; tirar volta ao automático
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    await pagina.locator(`[data-cliente-retencao="${CLINICA}"]`).click();
    const painel = pagina.locator(`[data-painel-cliente="${CLINICA}"]`);
    await painel.locator('[data-marcar="verde"]').click();
    await painel.locator('input[placeholder="ex.: insatisfeito"]').fill("acordo de pagamento");
    await painel.locator("[data-salvar-marcacao]").click();
    await painel.locator("[data-marcacao]").waitFor();
    confere("a marcação manual fica gravada na tabela de marcações", tabelas.cerebro_marcacoes_clientes.registros.some((r) => r.cliente_id === CLINICA && r.cor === "verde" && r.motivo === "acordo de pagamento"));
    await pagina.locator(`[data-cliente-retencao="${CLINICA}"][data-cor="verde"]`).waitFor();
    confere("com a marcação, o boneco fica verde e mostra o motivo dela", (await pagina.locator(`[data-saude-boneco="${CLINICA}"]`).innerText()) === "acordo de pagamento");
    await painel.locator("[data-tirar-marcacao]").click();
    await pagina.locator(`[data-cliente-retencao="${CLINICA}"][data-cor="vermelho"]`).waitFor();
    confere("tirar a marcação volta ao automático", tabelas.cerebro_marcacoes_clientes.registros.every((r) => r.cliente_id !== CLINICA));
    await contexto.close();
  });
};
