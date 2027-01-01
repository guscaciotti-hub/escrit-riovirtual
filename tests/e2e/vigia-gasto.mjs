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
    // teto antigo da aba Metas: não vale mais (o Vigia lê o cadastro do painel)
    const metas = tabelas.cerebro_metas;
    metas.registros.push({ id: 30, sala: "Retenção", indicador: "teto_gasto:333", valor_meta: 1000, sentido: "maximo", periodo: "mes", ativa: true, subida_mensal: null, inicio: null, teto: null });
    metas.linhas = metas.registros.length;
    // mais dois clientes ativos (Exemplo ilustrativo) para os casos de teto
    const modelo = tabelas.clientes.registros[0];
    tabelas.clientes.registros.push({ ...modelo, id: "c1000000-0000-4000-8000-000000000041", nome: "Escola Exemplo", valor_mensal: 800 }, { ...modelo, id: "c1000000-0000-4000-8000-000000000042", nome: "Academia Exemplo", valor_mensal: 600 });
    tabelas.clientes.linhas = tabelas.clientes.registros.length;
    const cli = (n) => tabelas.clientes.registros.filter((c) => c.status === "ativo")[n].id;
    const [C1, C2, C3, C4] = [cli(0), cli(1), cli(2), cli(3)];
    const conta = (id, meta, nome, card, cliente_id = null) => ({ id, meta_account_id: meta, nome, cliente_id, card_label: card, last_sync: new Date(Date.now() - 3_600_000).toISOString(), ativo: true, arquivado: false });
    tabelas.accounts = { linhas: 6, registros: [conta("a", "111", "Conta Teto Baixo", "VISA *1", C1), conta("b", "222", "Conta Saldo Curto", "Saldo disponível (R$100,00 BRL)", C2), conta("c", "333", "Conta Sem Teto", "VISA *3"), conta("e", "555", "Conta Total Baixo", "VISA *5", C3), { ...conta("d", "444", "Conta Arquivada", "VISA *4"), arquivado: true }, conta("f", "666", "Conta Parada Sem Saldo", "Saldo disponível (R$0,00 BRL)")] };
    // status de saldo do painel: B baixo, F (sem cliente e sem gasto recente) esgotada
    const hojeSp = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const verificado = new Date(Date.now() - 3_600_000).toISOString();
    tabelas.contas_status_saldo = {
      linhas: 4,
      registros: [
        { id: "s1", plataforma: "meta", conta: "b", cliente_id: C2, status: "SALDO_BAIXO", motivo: "saldo cobre menos de 2 dia(s) do orçamento diário", recarga_sugerida: "600", verificado_em: verificado },
        { id: "s2", plataforma: "meta", conta: "f", cliente_id: null, status: "SEM_SALDO", motivo: "saldo zerado com orçamento diário ativo", recarga_sugerida: "1400", verificado_em: verificado },
        { id: "s3", plataforma: "meta", conta: "a", cliente_id: C1, status: "OK", motivo: null, recarga_sugerida: "0", verificado_em: verificado },
        { id: "s4", plataforma: "google", conta: "a", cliente_id: C1, status: "PAROU_DE_GASTAR", motivo: "provável falta de saldo ou pagamento", recarga_sugerida: null, verificado_em: verificado },
      ],
    };
    // dia 1 do mês: ninguém tem gasto no mês ainda, a projeção aguarda (sem estourar teto)
    const diaUm = hojeSp.endsWith("-01");
    // cadastro de tetos do painel: C1 com teto Meta baixo; C2 com teto folgado; C3 com o total geral baixo; C4 só Google (sem conta Meta)
    tabelas.cliente_tetos_midia = {
      linhas: 6,
      registros: [
        { id: "t1", cliente_id: C1, plataforma: "meta", conta_ref: "111", teto_mensal: 900, atualizado_em: new Date().toISOString() },
        { id: "t2", cliente_id: C2, plataforma: "meta", conta_ref: "222", teto_mensal: 90000, atualizado_em: new Date().toISOString() },
        { id: "t3", cliente_id: C3, plataforma: "meta", conta_ref: "555", teto_mensal: 90000, atualizado_em: new Date().toISOString() },
        { id: "t4", cliente_id: C3, plataforma: "google", conta_ref: null, teto_mensal: 2000, atualizado_em: new Date().toISOString() },
        { id: "t5", cliente_id: C3, plataforma: "total", conta_ref: null, teto_mensal: 900, atualizado_em: new Date().toISOString() },
        { id: "t6", cliente_id: C4, plataforma: "google", conta_ref: null, teto_mensal: 3000, atualizado_em: new Date().toISOString() },
      ],
    };
    const gastos = [];
    for (let d = -9; d <= -1; d++) for (const id of ["a", "b", "c", "d", "e"]) gastos.push({ account_id: id, date: diaIso(d), spend: 100 });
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
      confere(`boneco: só o número de alertas (vermelhos e amarelos) (${largura}px)`, cores.join(",") === (diaUm ? "vermelho:1,amarelo:1" : "vermelho:3,amarelo:1"), cores.join(","));
      await pagina.locator('.boneco[data-boneco="95"]').click();
      const painel = pagina.locator('[data-painel-boneco="95"] [data-vigia-painel]');
      await painel.waitFor();
      const lista = await painel.locator("[data-vigia-conta]").evaluateAll((l) => l.map((x) => `${x.getAttribute("data-vigia-conta")}:${x.getAttribute("data-cor")}`));
      const esperado = [`${C1}:${diaUm ? "verde" : "vermelho"}`, `${C3}:${diaUm ? "verde" : "vermelho"}`, `${C2}:amarelo`, "conta:333:cinza", "conta:666:vermelho"].sort().join(",");
      confere(`painel: uma linha por cliente, arquivada fora, teto da aba Metas ignorado (${largura}px)`, [...lista].sort().join(",") === esperado, lista.join(","));
      const texto = await painel.innerText();
      confere(`painel: gasto, projeção, teto, saldo e dias de saldo (${largura}px)`, /Gasto do mês/.test(texto) && /Projeção/.test(texto) && (diaUm || /R\$\s?1\.000,00/.test(texto)) && /Recarregar/.test(texto) && /cartão/.test(texto), texto.slice(0, 300));
      const linhaDe = (c, p) => painel.locator(`[data-vigia-conta="${c}"] [data-vigia-plataforma="${p}"]`);
      if (diaUm) {
        const aguardando = await painel.locator(`[data-vigia-conta="${C1}"] [data-vigia-aguardando]`).allInnerTexts();
        confere(`dia 1 do mês: projeção "aguardando dados do mês", sem estourar teto (${largura}px)`, aguardando.length === 2 && aguardando.every((t) => t === "aguardando dados do mês") && (await linhaDe(C1, "Meta").getAttribute("data-estourou")) === null && !/passa do teto/.test(texto), aguardando.join("|"));
      } else {
      confere(`painel: Meta estourada no teto Meta do cadastro (${largura}px)`, (await linhaDe(C1, "Meta").getAttribute("data-estourou")) === "true" && (await linhaDe(C1, "total").getAttribute("data-estourou")) === null);
      confere(`painel: total estourado no teto geral, Google com teto e sem gasto sincronizado (${largura}px)`, (await linhaDe(C3, "total").getAttribute("data-estourou")) === "true" && (await linhaDe(C3, "Meta").getAttribute("data-estourou")) === null && /não sincronizado/.test(await linhaDe(C3, "Google").innerText()) && /R\$\s?2\.000,00/.test(await linhaDe(C3, "Google").innerText()));
      confere(`painel: motivos falam da plataforma e do total (${largura}px)`, /projeção Meta .* passa do teto Meta/.test(texto) && /projeção do total .* passa do teto geral/.test(texto));
      }
      confere(`painel: cliente só com teto Google aparece como não sincronizado (${largura}px)`, (await painel.locator("[data-vigia-sem-gasto]").count()) === 1);
      confere(`saldo pelo status do painel: baixo amarelo e esgotado vermelho, com a recarga (${largura}px)`, /Saldo baixo — recarregar R\$\s?600,00/.test(texto) && /Sem saldo — recarregar R\$\s?1\.400,00/.test(texto) && (await painel.locator('[data-vigia-conta="conta:666"] [data-vigia-selo]').innerText()) === "Sem saldo");
      confere(`saldo: linha com a hora da verificação do painel, sem aviso de leitura (${largura}px)`, /verificado em/.test(texto) && (await painel.locator("[data-vigia-aviso-saldo]").count()) === 0);
      confere(`conta sem cliente e sem gasto recente aparece no alerta de saldo (${largura}px)`, (await painel.locator('[data-vigia-conta="conta:666"]').count()) === 1);
      confere(`painel: texto não manda mais para a aba Metas (${largura}px)`, !/aba Metas/.test(texto) && /cadastro do painel/.test(texto));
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
