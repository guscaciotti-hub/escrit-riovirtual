// A internet cai e volta com o escritório aberto: nenhuma tela pode dar lugar
// à página de erro do navegador, e o que foi pedido acontece quando ela volta.
import { pedidosDoRetrato, abrirDetalhes,
  SENHA, abrirCerebro, adiantar, avisoSemInternet as aviso, botaoAtualizar, captura, comSitePronto, config, dormir,
  esperarRecargaNaEntrada, esperarTotal, ouvirErros, reabrirAba,
} from "./apoio.mjs";

const primeira = config.areas[0].tabelas[0].tabela;
const outraArea = config.areas.at(-2);

async function semRede(pagina) {
  await pagina.context().setOffline(true);
}
async function comRede(pagina) {
  await pagina.context().setOffline(false);
}

/** Os arquivos de JavaScript que uma página usa e a outra não. */
async function arquivosSoDe(caminho, outro, BASE, pagina) {
  const cookie = (await pagina.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  const [de, doOutro] = await Promise.all([caminho, outro].map(async (c) => new Set((await (await fetch(BASE + c, { headers: { cookie, rsc: "1" } })).text()).match(/static\/chunks\/[\w.-]+\.js/g))));
  return [...de].filter((arquivo) => !doOutro.has(arquivo));
}

/** O Cérebro aberto: o aviso, a tela que fica, a leitura que espera e a leitura única na volta. */
export const semInternet = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco, tabelas, POR_LEITURA } = cenario;
    const pagina = await abrirCerebro(navegador, cenario);
    const erros = ouvirErros(pagina);
    const naTela = async () => pagina.url() === BASE + "/" && (await pagina.locator("[data-total-geral]:visible").count()) === 1;
    await dormir(800); // a primeira leitura termina inteira

    placar.secao("1. A conexão cai e volta, sem ninguém tocar em nada");
    let antes = pedidosDoRetrato(banco);
    await semRede(pagina);
    await aviso(pagina).getByText("Sem internet").waitFor();
    confere("o aviso aparece no topo e o Cérebro continua na tela", await naTela());
    confere("o botão Atualizar dá lugar ao aviso; a hora da leitura fica", (await botaoAtualizar(pagina).count()) === 0 && (await pagina.locator("[data-lido-em]:visible").count()) === 1);
    await pagina.screenshot({ path: captura("9-sem-internet-celular") });
    await pagina.locator(`[data-area="${outraArea.id}"]:visible`).first().click();
    await abrirDetalhes(pagina);
    await pagina.locator(`[data-tabela="${outraArea.id}:0"]`).waitFor();
    confere("dá para abrir uma área com o que já foi lido", (await pagina.locator(".painel").innerText()).includes(outraArea.nome));
    await comRede(pagina);
    await botaoAtualizar(pagina).waitFor();
    await dormir(1200);
    confere("a conexão volta, o aviso sai e o botão reaparece", (await pagina.getByText("Sem internet").count()) === 0);
    confere("conferir a conexão não lê o banco", pedidosDoRetrato(banco) === antes, `${pedidosDoRetrato(banco) - antes} pedidos`);

    placar.secao("2. A aba é reaberta sem internet, com a leitura vencida");
    antes = pedidosDoRetrato(banco);
    await semRede(pagina);
    await aviso(pagina).getByText("Sem internet").waitFor();
    for (let i = 0; i < 3; i++) {
      await adiantar(pagina, 11_000);
      await reabrirAba(pagina);
      await dormir(250);
    }
    confere("a tela continua, com o painel aberto", (await naTela()) && (await pagina.locator(`[data-tabela="${outraArea.id}:0"]`).isVisible()));
    tabelas[primeira].linhas += 1000;
    await comRede(pagina);
    await esperarTotal(pagina, cenario.totalEsperado());
    await dormir(1200);
    confere("na volta ela se atualiza sozinha, com uma leitura só para as três reaberturas", pedidosDoRetrato(banco) - antes === POR_LEITURA, `${pedidosDoRetrato(banco) - antes} pedidos, uma leitura são ${POR_LEITURA}`);

    placar.secao("3. Atualizar com a conexão caindo no caminho");
    // O navegador só descobre que caiu quando o pedido falha: é o caso do Wi-Fi ligado e sem internet.
    antes = pedidosDoRetrato(banco);
    await pagina.route("**/*", (rota) => rota.abort("internetdisconnected"));
    await botaoAtualizar(pagina).click();
    await aviso(pagina).getByText("Sem internet").waitFor();
    confere("o pedido falha, o aviso aparece e a tela fica", (await naTela()) && pedidosDoRetrato(banco) === antes);
    tabelas[primeira].linhas += 1000;
    await pagina.unroute("**/*");
    await esperarTotal(pagina, cenario.totalEsperado());
    await dormir(1200);
    confere("e a leitura pedida acontece quando dá, uma vez só", pedidosDoRetrato(banco) - antes === POR_LEITURA, `${pedidosDoRetrato(banco) - antes} pedidos`);

    placar.secao("4. Trocar de página sem internet, com a leitura vencida");
    await pagina.keyboard.press("Escape");
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.locator("[data-sala]:visible").first().waitFor();
    await pagina.getByRole("link", { name: "Cérebro" }).click();
    await esperarTotal(pagina, cenario.totalEsperado());
    await dormir(800);
    antes = pedidosDoRetrato(banco);
    await semRede(pagina);
    await aviso(pagina).getByText("Sem internet").waitFor();
    await adiantar(pagina, 11_000);
    await reabrirAba(pagina);
    await dormir(300);
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.getByText("Esperando a internet voltar").waitFor({ timeout: 3000 });
    confere("Salas abre na hora e diz que está esperando a internet", pagina.url() === BASE + "/salas");
    await pagina.goBack();
    await pagina.waitForFunction(() => [...document.querySelectorAll("[data-total-geral]")].some((e) => e.getClientRects().length > 0), null, { timeout: 3000 });
    confere("e Voltar traz o Cérebro com os últimos números", await naTela());
    tabelas[primeira].linhas += 1000;
    await comRede(pagina);
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("nada disso virou erro na página", erros.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch RSC payload/.test(e)).length === 0, erros.join(" | "));
    await pagina.context().close();
  });

/** Trocar de página, sair e entrar sem internet, e a tela de falha que se relê. */
export const semInternetCaminhos = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco, tabelas } = cenario;
    let pagina = await abrirCerebro(navegador, cenario);

    placar.secao("1. Ir para Salas sem internet");
    const soDeSalas = await arquivosSoDe("/salas", "/", BASE, pagina);
    const eDeSalas = (url) => soDeSalas.some((arquivo) => url.pathname.endsWith(arquivo));
    // Numa segunda aba, a internet cai antes de chegarem os arquivos que só Salas usa.
    const semArquivo = await (await navegador.newContext({ storageState: await pagina.context().storageState(), viewport: { width: 390, height: 664 } })).newPage();
    let barrados = 0;
    let liberado = false;
    await semArquivo.route(eDeSalas, (rota) => (liberado ? rota.continue() : (barrados++, rota.abort())));
    await semArquivo.goto(BASE + "/");
    while (barrados === 0) await dormir(50);
    await pagina.waitForFunction((arquivos) => performance.getEntriesByType("resource").some((r) => arquivos.some((arquivo) => r.name.endsWith(arquivo))), soDeSalas);
    for (const [aba, caso] of [[pagina, "com tudo pronto"], [semArquivo, "sem os arquivos dela"]]) {
      await semRede(aba);
      await aviso(aba).getByText("Sem internet").waitFor();
      await aba.getByRole("link", { name: "Salas" }).click();
      await aba.getByText("Esperando a internet voltar").waitFor();
      confere(`${caso}, a moldura abre e diz que está esperando a internet`, await aviso(aba).getByText("Sem internet").isVisible());
      await aba.screenshot({ path: captura(aba === pagina ? "9b-salas-sem-internet" : "9b-salas-sem-arquivos") });
      liberado = true;
      await comRede(aba);
      await aba.locator("[data-sala]:visible").first().waitFor();
      confere("na volta as salas aparecem", aba.url() === BASE + "/salas" && (await aba.locator("[data-sala]:visible").count()) === 6);
    }
    await semArquivo.context().close();

    placar.secao("2. Sair sem internet");
    await semRede(pagina);
    await aviso(pagina).getByText("Sem internet").waitFor();
    await pagina.getByRole("button", { name: "Sair" }).click();
    await pagina.getByRole("button", { name: "Saindo…" }).waitFor();
    confere("o botão mostra que ainda não saiu", (await pagina.getByRole("button", { name: "Saindo…" }).isDisabled()) && (await pagina.context().cookies()).some((c) => c.name === "ev_sessao"));
    confere("e a tela pede para continuar aberta", (await pagina.locator(".sair-aviso:visible").innerText()).startsWith("Você ainda não saiu."));
    await pagina.screenshot({ path: captura("9g-sair-sem-internet") });
    await comRede(pagina);
    await esperarRecargaNaEntrada(pagina);
    confere("na volta a sessão é encerrada e a tela de entrada aparece", !(await pagina.context().cookies()).some((c) => c.name === "ev_sessao"));

    placar.secao("3. Entrar sem internet");
    const mensagem = pagina.locator(".aviso-erro");
    await semRede(pagina);
    await mensagem.getByText("Sem internet. Espere a conexão voltar para entrar.").waitFor();
    await pagina.getByLabel("Senha", { exact: true }).fill(SENHA);
    await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
    await mensagem.getByText("Sem internet. A entrada segue sozinha quando a conexão voltar.").waitFor();
    confere("a tela de entrada fica e explica o que falta", pagina.url() === BASE + "/entrar");
    await pagina.screenshot({ path: captura("9c-entrar-sem-internet") });
    await comRede(pagina);
    await pagina.waitForURL(BASE + "/");
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("na volta a entrada segue sozinha até o Cérebro", (await pagina.context().cookies()).some((c) => c.name === "ev_sessao"));
    await pagina.context().close();

    placar.secao("4. A tela de falha se relê sozinha");
    pagina = await abrirCerebro(navegador, cenario, BASE, { width: 1440, height: 789 });
    for (const t of Object.values(tabelas)) t.erroStatus = 500;
    await botaoAtualizar(pagina).click();
    await pagina.locator(".falha:visible").waitFor();
    const hora = () => pagina.locator(".falha b:visible").innerText();
    confere("a falha diz a hora da última tentativa", /^\d\d:\d\d$/.test(await hora()), await hora());
    await pagina.screenshot({ path: captura("9d-falha-com-hora") });
    await reabrirAba(pagina);
    await dormir(400);
    let antes = pedidosDoRetrato(banco);
    await adiantar(pagina, 11_000);
    await reabrirAba(pagina);
    await dormir(800);
    confere("reaberta depois de um tempo, tenta de novo; se falhar outra vez, para por aí", pedidosDoRetrato(banco) - antes > 0 && pedidosDoRetrato(banco) - antes <= cenario.POR_LEITURA && (await pagina.locator(".falha:visible").count()) === 1, `${pedidosDoRetrato(banco) - antes} pedidos`);
    for (const t of Object.values(tabelas)) delete t.erroStatus;
    antes = pedidosDoRetrato(banco);
    await adiantar(pagina, 11_000);
    await reabrirAba(pagina);
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("com o banco de volta, o Cérebro aparece sem ninguém tocar em nada", (await pagina.locator(".falha:visible").count()) === 0);
    await dormir(600);
    confere("com uma leitura só", pedidosDoRetrato(banco) - antes === cenario.POR_LEITURA, `${pedidosDoRetrato(banco) - antes} pedidos`);
    await semRede(pagina);
    await aviso(pagina).getByText("Sem internet").waitFor();
    await pagina.screenshot({ path: captura("9e-sem-internet-computador") });
    await pagina.context().close();
  });

/** O aviso cabe no topo em qualquer largura, sem empurrar nada para fora. O mesmo vale para o recado de quem pediu para sair. */
export const semInternetLarguras = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    const pagina = await abrirCerebro(navegador, cenario, cenario.BASE, { width: 320, height: 640 });
    await semRede(pagina);
    await aviso(pagina).getByText("Sem internet").waitFor();
    placar.secao("O aviso no topo, de 320 px ao monitor");
    await conferirLarguras(pagina, placar, "9f-aviso");

    placar.secao("O mesmo, com a saída esperando a internet");
    await pagina.getByRole("button", { name: "Sair" }).click();
    await pagina.locator(".sair-aviso").getByText("Você ainda não saiu").waitFor();
    await conferirLarguras(pagina, placar, "9h-saindo");
    await pagina.context().close();
  });

async function conferirLarguras(pagina, placar, nome) {
  for (const width of [320, 340, 349, 350, 355, 359, 360, 365, 374, 375, 390, 412, 540, 719, 720, 768, 1024, 1440]) {
    await pagina.setViewportSize({ width, height: 700 });
    await dormir(120);
    const visto = await pagina.evaluate(() => {
      const topo = document.querySelector(".topo");
      const t = topo.getBoundingClientRect();
      const pecas = [...topo.querySelectorAll("a, button, .lido, .sem-internet, .marca")].filter((e) => e.getClientRects().length > 0).map((e) => ({ nome: e.textContent.trim(), c: e.getBoundingClientRect() }));
      const problemas = [];
      for (const { nome, c } of pecas) if (c.left < t.left || c.right > t.right + 0.5 || c.top < t.top - 0.5 || c.bottom > t.bottom + 0.5) problemas.push(`${nome} sai do topo`);
      for (let i = 0; i < pecas.length; i++) for (let j = i + 1; j < pecas.length; j++) {
        const [a, b] = [pecas[i].c, pecas[j].c];
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) problemas.push(`${pecas[i].nome} em cima de ${pecas[j].nome}`);
      }
      const recado = topo.querySelector(".sair-aviso");
      if (recado.textContent) {
        const r = recado.getBoundingClientRect();
        if (r.left < 8 || r.right > window.innerWidth - 8 || r.top < t.bottom || r.bottom > window.innerHeight) problemas.push("o recado da saída não cabe abaixo do topo");
      }
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problemas.push("a página rola para os lados");
      return { problemas, avisoInteiro: document.querySelector(".sem-internet").textContent };
    });
    placar.confere(`${width} px`, visto.problemas.length === 0 && visto.avisoInteiro === "Sem internet", visto.problemas.join(" | "));
    if (width === 320 || width === 360) await pagina.screenshot({ path: captura(`${nome}-${width}`), clip: { x: 0, y: 0, width, height: 200 } });
  }
}
