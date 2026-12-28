// A conexão é cortada no fio, com a resposta a caminho: a troca do Wi-Fi pelo
// 4G, o elevador, o Wi-Fi ligado que não leva a lugar nenhum. Aqui o navegador
// não avisa que a internet caiu. A tela tem de ficar como estava, e o que
// faltou chegar tem de ser pedido de novo sem ninguém tocar em nada.
import { abrirDetalhes, SENHA, abrirCerebro, adiantar, avisoSemInternet, botaoAtualizar, captura, comSitePronto, config, dormir, entrar, esperarTotal } from "./apoio.mjs";
import { criarPonte } from "./ponte.mjs";

const primeira = config.areas[0].tabelas[0].tabela;
const areaDaGrande = config.areas.find((a) => a.tabelas.some((t) => t.grande));
const grande = areaDaGrande.tabelas.find((t) => t.grande).tabela;

/** Sobe o site com uma ponte na frente e desmonta as duas coisas no fim. */
const comPonte = (porta, testar) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    const ponte = await criarPonte(porta);
    try {
      await testar(cenario, ponte);
    } finally {
      await ponte.fechar();
    }
  });

const atrasarTudo = (cenario, ms) => {
  for (const t of Object.values(cenario.tabelas)) t.atrasoMs = ms;
};

/** Olha a tela a cada quadro e anota se o que tinha de ficar nela sumiu, mesmo que por um instante. */
const vigiar = (pagina, seletor) =>
  pagina.evaluate((oQueFica) => {
    const aVista = (s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length > 0 && e.textContent !== "");
    window.sumicos = 0;
    cancelAnimationFrame(window.vigia);
    const olhar = () => {
      if (!aVista(oQueFica) || aVista(".falha")) window.sumicos++;
      window.vigia = requestAnimationFrame(olhar);
    };
    olhar();
  }, seletor);
const sumicos = (pagina) => pagina.evaluate(() => window.sumicos);

/** Faz a página achar que a aba foi escondida ou reaberta. */
const mostrarAba = (pagina, aVista) =>
  pagina.evaluate((estado) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => estado });
    document.dispatchEvent(new Event("visibilitychange"));
  }, aVista ? "visible" : "hidden");

/** O corte com o escritório aberto: em vários instantes, duas vezes seguidas, na data que vem depois e na ida a Salas. */
export const corteNaLeitura = ({ navegador, placar, porta }) =>
  comPonte(porta, async (cenario, ponte) => {
    const { confere } = placar;
    const { banco, tabelas, POR_LEITURA } = cenario;
    const pagina = await abrirCerebro(navegador, cenario, ponte.BASE);
    await dormir(800); // a primeira leitura termina inteira
    atrasarTudo(cenario, 100); // cinco levas de dez consultas: uma leitura passa de meio segundo
    await pagina.locator(`[data-area="${areaDaGrande.id}"]:visible`).first().click();
    await abrirDetalhes(pagina);
    const linhaDaGrande = pagina.locator(`[data-tabela="${areaDaGrande.id}:${areaDaGrande.tabelas.findIndex((t) => t.grande)}"]`);
    await linhaDaGrande.waitFor();
    await vigiar(pagina, "[data-total-geral]");

    placar.secao("1. Cortada no meio de Atualizar, com uma área aberta");
    for (const quando of [20, 120, 300, 500]) {
      tabelas[primeira].linhas += 1000;
      const antes = banco.pedidos.length;
      await botaoAtualizar(pagina).click();
      await dormir(quando);
      ponte.cortar();
      await esperarTotal(pagina, cenario.totalEsperado());
      confere(`corte aos ${quando} ms: a leitura chega sozinha e a tela não some`, (await sumicos(pagina)) === 0 && (await linhaDaGrande.isVisible()), `${await sumicos(pagina)} quadros sem a tela`);
      await dormir(300);
      confere("com uma leitura a mais, e só", banco.pedidos.length - antes <= 2 * POR_LEITURA, `${banco.pedidos.length - antes} pedidos, uma leitura são ${POR_LEITURA}`);
      await adiantar(pagina, 31_000); // o corte seguinte é outro, e a repetição dele também sai na hora
    }

    placar.secao("2. Cortada duas vezes seguidas");
    tabelas[primeira].linhas += 1000;
    let antes = banco.pedidos.length;
    await botaoAtualizar(pagina).click();
    await dormir(300);
    ponte.cortar();
    while (banco.pedidos.length - antes < POR_LEITURA + 5) await dormir(20); // a repetição já começou
    ponte.cortar();
    await dormir(2500);
    confere("não insiste sem parar: espera antes de pedir a terceira vez", banco.pedidos.length - antes <= 2 * POR_LEITURA, `${banco.pedidos.length - antes} pedidos`);
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("e depois da espera se atualiza, sem a tela ter sumido", (await sumicos(pagina)) === 0);

    placar.secao("3. Cortada com a aba escondida");
    await dormir(300);
    await adiantar(pagina, 31_000);
    tabelas[primeira].linhas += 1000;
    antes = banco.pedidos.length;
    await botaoAtualizar(pagina).click();
    await dormir(200);
    await mostrarAba(pagina, false);
    ponte.cortar();
    await dormir(1500);
    confere("escondida, não pede nada", banco.pedidos.length - antes <= POR_LEITURA, `${banco.pedidos.length - antes} pedidos`);
    await mostrarAba(pagina, true);
    await esperarTotal(pagina, cenario.totalEsperado());
    await dormir(300);
    confere("reaberta, a leitura que faltou chega, uma vez só", banco.pedidos.length - antes <= 2 * POR_LEITURA && (await sumicos(pagina)) === 0, `${banco.pedidos.length - antes} pedidos`);

    placar.secao("4. Cortada antes de a data da tabela grande chegar");
    await adiantar(pagina, 31_000);
    atrasarTudo(cenario, 0);
    tabelas[grande].atrasoDataMs = 4000;
    tabelas[primeira].linhas += 1000;
    await botaoAtualizar(pagina).click();
    await esperarTotal(pagina, cenario.totalEsperado());
    await linhaDaGrande.getByText("lendo", { exact: false }).waitFor();
    await pagina.evaluate(() => {
      window.dataFalhou = false;
      new MutationObserver(() => (window.dataFalhou ||= document.body.innerText.includes("Não foi possível ler a data"))).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    tabelas[grande].atrasoDataMs = 0;
    ponte.cortar();
    await linhaDaGrande.getByText(/hoje|ontem|há \d+/).first().waitFor();
    confere("a data chega numa leitura nova, sem passar por erro", !(await pagina.evaluate(() => window.dataFalhou)) && (await sumicos(pagina)) === 0);

    placar.secao("5. Cortada na primeira ida a Salas");
    await adiantar(pagina, 31_000);
    await pagina.evaluate(() => cancelAnimationFrame(window.vigia));
    tabelas.cerebro_salas.atrasoMs = 700;
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.getByText("Lendo o banco").waitFor();
    await dormir(250);
    ponte.cortar();
    await pagina.locator("[data-sala]:visible").first().waitFor();
    confere("as salas aparecem sozinhas", (await pagina.locator("[data-sala]:visible").count()) === 6 && (await pagina.locator(".falha:visible").count()) === 0);

    placar.secao("6. A conexão cai de vez no meio de Atualizar, em Salas");
    await adiantar(pagina, 31_000);
    await vigiar(pagina, "[data-sala]");
    await botaoAtualizar(pagina).click();
    await dormir(250);
    ponte.cai();
    await avisoSemInternet(pagina).getByText("Sem internet").waitFor();
    antes = banco.pedidos.length;
    await dormir(2000);
    confere("as salas ficam na tela, com o aviso", (await sumicos(pagina)) === 0 && (await avisoSemInternet(pagina).innerText()).trim() === "Sem internet" && banco.pedidos.length === antes);
    tabelas.cerebro_salas.registros = tabelas.cerebro_salas.registros.slice(0, 5);
    ponte.volta();
    await pagina.waitForFunction(() => [...document.querySelectorAll("[data-sala]")].filter((e) => e.getClientRects().length > 0).length === 5);
    await dormir(1200);
    confere("na volta a leitura que faltou acontece, uma vez só (salas e pendências)", banco.pedidos.length - antes === 2 && (await sumicos(pagina)) === 0, `${banco.pedidos.length - antes} pedidos`);
    await pagina.context().close();
  });

/** O corte enquanto a página ainda abre: o navegador nem avisa, e a espera ficaria na tela para sempre. */
export const aberturaCortada = ({ navegador, placar, porta }) =>
  comPonte(porta, async (cenario, ponte) => {
    const { confere } = placar;
    const { banco, POR_LEITURA } = cenario;
    const primeiroContexto = await navegador.newContext();
    await entrar(await primeiroContexto.newPage(), ponte.BASE);
    const cookies = await primeiroContexto.cookies();
    await primeiroContexto.close();
    await dormir(500);
    atrasarTudo(cenario, 600); // três segundos de leitura: dá tempo de a página ganhar vida antes do corte

    /** Uma aba nova, com a página pela metade: a moldura na tela e o banco ainda respondendo. */
    async function abrir({ semJavaScript = false, ...opcoes } = {}) {
      const contexto = await navegador.newContext({ viewport: { width: 390, height: 664 }, ...opcoes });
      await contexto.addCookies(cookies);
      const pagina = await contexto.newPage();
      if (semJavaScript) await pagina.route("**/*.js", (rota) => rota.abort());
      await pagina.goto(ponte.BASE + "/", { waitUntil: "commit" });
      await pagina.getByText("Lendo o banco").waitFor();
      if (!semJavaScript) await pagina.waitForFunction(() => Object.keys(document.body).some((chave) => chave.startsWith("__react")));
      return pagina;
    }
    const [sozinha, semScript, avisada] = await Promise.all([abrir(), abrir({ semJavaScript: true, reducedMotion: "reduce" }), abrir()]);
    await dormir(200);
    ponte.cortar();
    let antes = banco.pedidos.length;
    const cortadaEm = Date.now();

    placar.secao("1. O aparelho percebe a queda e a volta");
    await avisada.evaluate(() => window.dispatchEvent(new Event("offline")));
    await avisada.getByText("Esperando a internet voltar").waitFor();
    await avisada.evaluate(() => window.dispatchEvent(new Event("online")));
    await esperarTotal(avisada, cenario.totalEsperado());
    confere("a página se completa logo depois da volta", Date.now() - cortadaEm < 7000, `${Date.now() - cortadaEm} ms`);
    await avisada.context().close();

    placar.secao("2. O JavaScript da página nem chegou");
    const recarregar = semScript.getByRole("link", { name: "Recarregar" });
    confere("no começo não há aviso de demora", !(await recarregar.isVisible()));
    await recarregar.waitFor({ timeout: 12_000 });
    confere("depois de um tempo aparece a saída, mesmo com menos animação", await semScript.getByText("Está demorando mais que o normal.").isVisible());
    await semScript.screenshot({ path: captura("10-abertura-cortada") });
    await semScript.unroute("**/*.js");
    await recarregar.click();
    await esperarTotal(semScript, cenario.totalEsperado());
    confere("e Recarregar abre o Cérebro", new URL(semScript.url()).pathname === "/");
    await semScript.context().close();
    await dormir(500);

    placar.secao("3. Ninguém percebe nem toca em nada");
    antes = banco.pedidos.length;
    confere("a página cortada segue esperando", await sozinha.getByText("Lendo o banco").isVisible());
    await esperarTotal(sozinha, cenario.totalEsperado());
    await dormir(2500);
    confere("passado o tempo em que o servidor sempre responde, ela se completa sozinha", Date.now() - cortadaEm < 25_000, `${Date.now() - cortadaEm} ms`);
    confere("com uma leitura só", banco.pedidos.length - antes === POR_LEITURA, `${banco.pedidos.length - antes} pedidos, uma leitura são ${POR_LEITURA}`);
    await sozinha.context().close();
  });

/** Wi-Fi ligado e sem internet: o aviso aparece, fica firme e só sai quando a resposta chega. */
export const wifiSemInternet = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    const { confere } = placar;
    const pontes = await Promise.all([criarPonte(porta), criarPonte(porta), criarPonte(porta)]);
    const [lenta, muda, naEntrada] = pontes;
    try {
      const [pagina, outra] = await Promise.all([abrirCerebro(navegador, cenario, lenta.BASE), abrirCerebro(navegador, cenario, muda.BASE)]);
      const contexto = await navegador.newContext({ viewport: { width: 390, height: 664 } });
      const entrada = await contexto.newPage();
      await entrada.goto(naEntrada.BASE + "/entrar");
      await entrada.getByLabel("Senha", { exact: true }).fill(SENHA);
      await dormir(800);
      cenario.tabelas[primeira].linhas += 1000;

      placar.secao("1. Todo pedido falha depois de um segundo");
      lenta.falhaDepoisDe(1200);
      naEntrada.falhaDepoisDe(1200);
      muda.emudece();
      const pedidoEm = Date.now();
      await Promise.all([botaoAtualizar(pagina).click(), botaoAtualizar(outra).click(), entrada.getByRole("button", { name: "Entrar", exact: true }).click()]);
      const naoSaiu = entrada.locator(".aviso-erro").getByText("Sem internet. A entrada segue sozinha quando a conexão voltar.");
      await Promise.all([avisoSemInternet(pagina).getByText("Sem internet").waitFor(), naoSaiu.waitFor()]);
      await vigiar(pagina, ".sem-internet");
      await vigiar(entrada, ".aviso-erro");
      await dormir(8000);
      confere("o aviso do topo fica firme, sem piscar", (await sumicos(pagina)) === 0, `${await sumicos(pagina)} quadros sem o aviso`);
      confere("na entrada também", (await sumicos(entrada)) === 0, `${await sumicos(entrada)} quadros sem o aviso`);
      await Promise.all([pagina, entrada].map((p) => p.evaluate(() => cancelAnimationFrame(window.vigia))));
      lenta.volta();
      naEntrada.volta();
      await esperarTotal(pagina, cenario.totalEsperado());
      await botaoAtualizar(pagina).waitFor();
      confere("quando a internet volta, a leitura chega e o aviso sai", (await pagina.getByText("Sem internet").count()) === 0);
      await entrada.waitForURL(naEntrada.BASE + "/");
      confere("e a entrada segue sozinha", (await contexto.cookies()).some((c) => c.name === "ev_sessao"));

      placar.secao("2. A rede aceita o pedido e nunca responde");
      await avisoSemInternet(outra).getByText("Sem internet").waitFor({ timeout: 20_000 });
      const demorou = Date.now() - pedidoEm;
      confere("o aviso aparece quando a espera passa do normal", demorou > 14_000 && demorou < 20_000, `${demorou} ms`);
      await vigiar(outra, ".sem-internet");
      await dormir(1000);
      confere("a tela e o aviso ficam", (await sumicos(outra)) === 0 && (await outra.locator("[data-total-geral]:visible").count()) === 1);
      muda.volta();
      await esperarTotal(outra, cenario.totalEsperado());
      await botaoAtualizar(outra).waitFor();
      confere("quando ela volta, a leitura chega e o aviso sai", (await outra.getByText("Sem internet").count()) === 0);
      await Promise.all([pagina.context().close(), outra.context().close(), contexto.close()]);
    } finally {
      await Promise.all(pontes.map((p) => p.fechar()));
    }
  });

/** O que se perde da resposta não é a leitura, e sim um pedaço da página: as telas de erro, que tentam de novo sozinhas. */
export const telaDeErro = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco } = cenario;
    const pagina = await abrirCerebro(navegador, cenario);
    await dormir(800);

    // A resposta de Atualizar passa por `estragar`, que a devolve cortada ou trocada. As páginas que o Next busca com antecedência passam inteiras.
    let estragar = null;
    let estragadas = 0;
    await pagina.route(
      (url) => url.pathname === "/" && url.searchParams.has("_rsc"),
      async (rota) => {
        const troca = estragar;
        if (troca === null || (await rota.request().headerValue("next-router-prefetch")) !== null) return rota.continue();
        const resposta = await rota.fetch();
        estragadas++;
        await rota.fulfill({ response: resposta, body: troca(await resposta.text()) });
      },
    );
    const umaVez = (troca) => (corpo) => ((estragar = null), troca(corpo));
    /** Só chega o que diz qual é a página; o resto se perde. */
    const soOComeco = (corpo) => corpo.slice(0, corpo.indexOf("\n", corpo.indexOf("\n0:{") + 1) + 1);
    /** Chega tudo, menos a peça que mostra a leitura. */
    const semATela = (corpo) => corpo.replace(/"\$L[0-9a-f]+"(?=,null,\{"enviada")/, '"$Lffff"');
    /** No lugar da leitura vem um erro do servidor. */
    const erroDoServidor = (corpo) => {
      const linha = corpo.match(/"enviada":"\$@([0-9a-f]+)"/)[1];
      return corpo.replace(new RegExp(`(?<=\n)${linha}:.*`), `${linha}:E{"digest":"4242"}`);
    };
    const falha = pagina.locator(".falha:visible");
    const botao = pagina.locator(".falha .botao-principal:visible");
    /** Aperta Atualizar com a próxima resposta estragada e conta os quadros em que o texto de erro apareceu. */
    async function atualizarCom(troca) {
      await adiantar(pagina, 61_000);
      estragadas = 0;
      estragar = troca;
      await pagina.evaluate(() => {
        cancelAnimationFrame(window.vigia);
        window.comErro = 0;
        const olhar = () => {
          if ([...document.querySelectorAll(".falha")].some((e) => e.getClientRects().length > 0)) window.comErro++;
          window.vigia = requestAnimationFrame(olhar);
        };
        olhar();
      });
      cenario.tabelas[primeira].linhas += 1000;
      await botaoAtualizar(pagina).click();
    }
    const comErro = () => pagina.evaluate(() => window.comErro);

    placar.secao("1. Um pedaço se perde uma vez");
    for (const [oQue, troca] of [["quase tudo", soOComeco], ["a peça que mostra a leitura", semATela]]) {
      await atualizarCom(umaVez(troca));
      await esperarTotal(pagina, cenario.totalEsperado());
      await dormir(300);
      confere(`${oQue}: a página se refaz sozinha, sem mostrar erro`, estragadas === 1 && (await comErro()) === 0, `${estragadas} respostas estragadas, ${await comErro()} quadros com erro`);
    }

    placar.secao("2. A peça que mostra a leitura nunca chega");
    await atualizarCom(semATela);
    await falha.waitFor();
    await dormir(2500);
    let texto = await falha.innerText();
    confere("depois de uma tentativa sozinha ela para e espera", estragadas === 2, `${estragadas} respostas estragadas`);
    confere("o texto fala da conexão, sem código nenhum", texto.includes("Não foi possível montar esta tela") && texto.includes("A conexão pode ter caído") && !texto.includes("código"), texto);
    await pagina.screenshot({ path: captura("10b-tela-de-erro") });
    estragar = null;
    cenario.tabelas[primeira].atrasoMs = 700;
    await botao.click();
    await pagina.locator(".carregando:visible").getByText("Lendo o banco").waitFor();
    confere("Tentar de novo mostra a espera", (await falha.count()) === 0);
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("e traz o Cérebro de volta", (await falha.count()) === 0);
    cenario.tabelas[primeira].atrasoMs = 0;

    placar.secao("3. Quase tudo se perde, sempre");
    await atualizarCom(soOComeco);
    await falha.waitFor();
    await dormir(2500);
    texto = await falha.innerText();
    confere("a tela geral também tenta uma vez e para", estragadas === 2 && texto.includes("Não foi possível abrir o escritório"), `${estragadas} respostas estragadas; ${texto}`);
    await pagina.screenshot({ path: captura("10c-tela-de-erro-geral") });
    estragar = null;
    await botao.click();
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("Recarregar abre o Cérebro", new URL(pagina.url()).href === BASE + "/" && (await falha.count()) === 0);
    await dormir(500);

    placar.secao("4. Erro que veio do servidor");
    await atualizarCom(erroDoServidor);
    await falha.waitFor();
    const antes = banco.pedidos.length;
    await dormir(1500);
    confere("mostra o código e não fica tentando sozinha", (await falha.innerText()).includes("4242") && estragadas === 1 && banco.pedidos.length === antes, `${estragadas} respostas estragadas, ${banco.pedidos.length - antes} pedidos`);
    estragar = null;
    await botao.click();
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("Tentar de novo continua funcionando", new URL(pagina.url()).href === BASE + "/" && (await falha.count()) === 0);
    await pagina.context().close();
  });
