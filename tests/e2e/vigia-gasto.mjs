// Vigia de Gasto na sala Retenção (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const diaIso = (deslocamento) => new Date(Date.now() + deslocamento * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export const vigiaGasto = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Vigia de Gasto na Retenção");
    const participantes = tabelas.cerebro_participantes;
    participantes.registros.push({ id: 95, nome: "Vigia de Gasto", sala: "Retenção", mesa: null, bloco_id: null, origem: "Vigia de Gasto", etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: 95, salas_convidado: [], arquivado: false });
    participantes.linhas = participantes.registros.length;
    const metas = tabelas.cerebro_metas;
    metas.registros.push({ id: 30, sala: "Retenção", indicador: "teto_gasto:111", valor_meta: 1000, sentido: "maximo", periodo: "mes", ativa: true, subida_mensal: null, inicio: null, teto: null });
    metas.linhas = metas.registros.length;
    const conta = (id, meta, nome, card) => ({ id, meta_account_id: meta, nome, cliente_id: null, card_label: card, last_sync: new Date(Date.now() - 3_600_000).toISOString(), ativo: true, arquivado: false });
    tabelas.accounts = { linhas: 4, registros: [conta("a", "111", "Conta Teto Baixo", "VISA *1"), conta("b", "222", "Conta Saldo Curto", "Saldo disponível (R$100,00 BRL)"), conta("c", "333", "Conta Sem Teto", "VISA *3"), { ...conta("d", "444", "Conta Arquivada", "VISA *4"), arquivado: true }] };
    const gastos = [];
    for (let d = -9; d <= -1; d++) for (const id of ["a", "b", "c", "d"]) gastos.push({ account_id: id, date: diaIso(d), spend: 100 });
    tabelas.metrics_daily = { linhas: gastos.length, registros: gastos };
    tabelas.sync_runs = { linhas: 1, registros: [{ finished_at: new Date(Date.now() - 3_600_000).toISOString() }] };

    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      const pilula = pagina.locator('[data-vigia="95"]');
      await pilula.waitFor();
      const cores = await pilula.locator("b").evaluateAll((l) => l.map((x) => `${x.getAttribute("data-cor")}:${x.textContent}`));
      confere(`boneco: só o número de alertas (vermelhos e amarelos) (${largura}px)`, cores.join(",") === "vermelho:1,amarelo:1", cores.join(","));
      await pagina.locator('.boneco[data-boneco="95"]').click();
      const painel = pagina.locator('[data-painel-boneco="95"] [data-vigia-painel]');
      await painel.waitFor();
      const lista = await painel.locator("[data-vigia-conta]").evaluateAll((l) => l.map((x) => `${x.getAttribute("data-vigia-conta")}:${x.getAttribute("data-cor")}`));
      confere(`painel: lista por conta, arquivada fora (${largura}px)`, lista.join(",") === "111:vermelho,222:amarelo,333:cinza", lista.join(","));
      const texto = await painel.innerText();
      confere(`painel: gasto, projeção, teto, saldo e dias de saldo (${largura}px)`, /Gasto do mês/.test(texto) && /Projeção/.test(texto) && /R\$\s?1\.000,00/.test(texto) && /Dias de saldo/.test(texto) && /cartão/.test(texto), texto.slice(0, 300));
      confere(`painel: hora da última sincronização, sem aviso (${largura}px)`, /Última sincronização do painel: \d{1,2} \w{3}/.test(await painel.locator("[data-vigia-sync]").innerText()) && (await painel.locator("[data-vigia-desatualizado]").count()) === 0);
      const larg = await pagina.locator('[data-painel-boneco="95"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`painel cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      await pagina.screenshot({ path: captura(`e3-vigia-${largura}`) });
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
    // mais de 24 h sem sincronizar
    tabelas.sync_runs.registros[0].finished_at = new Date(Date.now() - 30 * 3_600_000).toISOString();
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    await pagina.locator('.boneco[data-boneco="95"]').click();
    const aviso = pagina.locator('[data-painel-boneco="95"] [data-vigia-desatualizado]');
    await aviso.waitFor();
    confere('aviso "dados desatualizados" depois de 24 h', /Dados desatualizados/.test(await aviso.innerText()));
    await contexto.close();
  });
};
