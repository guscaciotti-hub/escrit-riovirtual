// O que aparece quando o banco falha: em parte, por inteiro, ou sem responder.
import { abrirDetalhes, captura, comPontos, comSitePronto, config, dormir, entrar, esperarTotal } from "./apoio.mjs";

const TAMANHOS = [
  ["celular pequeno", 320, 568],
  ["celular", 390, 844],
  ["celular deitado", 844, 390],
  ["celular pequeno deitado", 667, 375],
  ["tablet", 768, 1024],
  ["notebook com as barras do navegador", 1366, 650],
  ["computador", 1440, 900],
];

/** Parte das tabelas falha: o que foi lido aparece, e o que faltou fica à vista em qualquer tela. */
export const falhaParcial = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas, NOMES_TECNICOS } = cenario;
    placar.secao("Uma tabela de uma área e uma área inteira sem leitura");
    const comUmaFalha = config.areas.find((a) => a.tabelas.length > 2);
    const semNada = config.areas.findLast((a) => a.id !== comUmaFalha.id && a.tabelas.length > 1);
    const falhas = [comUmaFalha.tabelas[0], ...semNada.tabelas].map((t) => t.tabela);
    for (const tabela of falhas) tabelas[tabela].erroStatus = 500;

    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await esperarTotal(pagina, cenario.totalEsperado());

    for (const [nome, width, height] of TAMANHOS) {
      await pagina.setViewportSize({ width, height });
      await pagina.locator(".rede.pronta").waitFor();
      await dormir(350); // o desenho se acomoda ao tamanho novo
      const visto = await pagina.evaluate(({ parcial, vazia }) => {
        const larguraDaTela = document.documentElement.clientWidth;
        const rede = document.querySelector(".rede");
        const palco = rede.getBoundingClientRect();
        const naTela = (e) => {
          const c = e?.getBoundingClientRect();
          return c !== undefined && c.width > 0 && c.height > 0 && c.top >= 0 && c.left >= 0 && c.bottom <= window.innerHeight + 0.5 && c.right <= larguraDaTela + 0.5;
        };
        const aviso = document.querySelector(".res-aviso");
        const rotulo = (id) => document.querySelector(`[data-area="${id}"] .rotulo`);
        const rotulos = [...document.querySelectorAll(".rede .rotulo")];
        // Em tela muito baixa a rede rola dentro do palco: cada nome tem de estar na parte que dá para rolar.
        const semAcesso = rotulos.filter((r) => {
          const c = r.getBoundingClientRect();
          const topo = c.top - palco.top + rede.scrollTop;
          return c.left < palco.left || c.right > palco.right || topo < 0 || topo + c.height > rede.scrollHeight;
        });
        return {
          aviso: aviso?.textContent ?? "",
          avisoNaTela: naTela(aviso),
          totalNaTela: naTela(document.querySelector("[data-total-geral]")),
          parcial: { texto: rotulo(parcial)?.textContent ?? "", alerta: rotulo(parcial)?.querySelectorAll(".r-total > .ico").length },
          vazia: { texto: rotulo(vazia)?.textContent ?? "", alerta: rotulo(vazia)?.querySelectorAll(".r-total > .ico").length },
          semAcesso: semAcesso.map((r) => r.textContent),
          rolaParaOsLados: document.documentElement.scrollWidth > larguraDaTela,
        };
      }, { parcial: comUmaFalha.id, vazia: semNada.id });
      confere(`${nome} (${width}×${height}): o aviso está à vista e conta as tabelas`, visto.avisoNaTela && visto.aviso.includes(`${falhas.length} tabelas não puderam ser lidas`), JSON.stringify([visto.avisoNaTela, visto.aviso]));
      confere(`${nome}: o total continua à vista`, visto.totalNaTela);
      confere(`${nome}: área sem leitura mostra traço, nunca zero`, visto.vazia.texto.includes("—") && !/\d/.test(visto.vazia.texto) && visto.vazia.alerta === 1, JSON.stringify(visto.vazia));
      confere(`${nome}: área com uma falha mostra o que leu e o alerta`, /\d/.test(visto.parcial.texto) && visto.parcial.alerta === 1, JSON.stringify(visto.parcial));
      confere(`${nome}: dá para chegar a todas as áreas, sem rolagem lateral`, visto.semAcesso.length === 0 && !visto.rolaParaOsLados, JSON.stringify([visto.semAcesso, visto.rolaParaOsLados]));
      await pagina.screenshot({ path: captura(`6-falha-parcial-${width}x${height}`) });
    }

    confere("o total fala só do que foi lido", (await pagina.locator(".res-heroi").innerText()).includes("registros lidos"), await pagina.locator(".res-heroi").innerText());
    await pagina.locator(`[data-area="${semNada.id}"]`).first().click();
    await abrirDetalhes(pagina);
    await pagina.locator(`[data-tabela="${semNada.id}:0"]`).waitFor();
    const painel = await pagina.locator(".painel").innerText();
    confere("o painel da área sem leitura diz que nenhuma tabela foi lida", painel.includes("Nenhuma tabela pôde ser lida") && (await pagina.locator(".pn-total .num").count()) === 0, painel.slice(0, 120));
    const selos = (await pagina.locator(".pn-fatos").innerText()).replace(/\s+/g, " ");
    confere("e não afirma que nenhuma está viva: elas não foram lidas", !selos.includes("viva") && selos.includes(`${semNada.tabelas.length} não lidas`), selos);
    confere("e cada tabela diz o que houve, em português", (await pagina.locator("[data-tabela] .t-erro").count()) === semNada.tabelas.length, painel);
    await dormir(400);
    await pagina.screenshot({ path: captura("6b-falha-parcial-painel") });
    const corpo = await pagina.content();
    confere("nenhum nome técnico aparece por causa da falha", !NOMES_TECNICOS.some((t) => t.includes("_") && corpo.includes(t)));
    await pagina.keyboard.press("Escape");

    for (const tabela of falhas) delete tabelas[tabela].erroStatus;
    await pagina.getByRole("button", { name: /Atualizar/ }).click();
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("quando o banco volta, Atualizar completa o total e tira o aviso", (await pagina.locator(".res-aviso").count()) === 0 && (await pagina.locator(".res-heroi").innerText()).includes("no banco"));
    await contexto.close();
  });

/** Nada pôde ser lido: tela de falha, nenhum número, e "Tentar de novo" mostra que está tentando. */
export const falhaTotal = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Banco com erro em tudo");
    const todas = Object.values(tabelas);
    for (const t of todas) t.erroStatus = 500;
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    const botao = pagina.locator(".falha .botao-principal");
    await botao.waitFor();
    confere("aparece a tela de falha, sem número nenhum", (await pagina.locator("[data-total-geral], [data-area]").count()) === 0 && (await botao.innerText()).trim() === "Tentar de novo");
    await pagina.screenshot({ path: captura("7-falha-total") });

    // Ainda com erro, mas demorando para responder: dá para ver que está tentando, e ele volta ao normal.
    for (const t of todas) t.atrasoMs = 150;
    await botao.click();
    await pagina.locator('.falha .botao-principal[aria-busy="true"]').waitFor({ timeout: 3000 });
    confere("Tentar de novo mostra que está lendo", (await botao.innerText()).trim() === "Lendo de novo…" && (await botao.locator(".gira-lento").count()) === 1);
    await pagina.screenshot({ path: captura("7b-tentando-de-novo") });
    await pagina.locator('.falha .botao-principal[aria-busy="false"]').waitFor({ timeout: 10_000 });
    confere("se falhar outra vez, o botão volta a ficar livre", (await botao.innerText()).trim() === "Tentar de novo");

    for (const t of todas) delete t.erroStatus;
    await botao.click();
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("quando o banco volta, Tentar de novo abre o Cérebro", (await pagina.locator(".falha").count()) === 0);

    tabelas.cerebro_salas.erroStatus = 500;
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.waitForURL(BASE + "/salas");
    await pagina.locator(".falha .botao-principal:visible").waitFor();
    confere("Salas também tem tela de falha", (await pagina.locator("[data-sala]").count()) === 0);
    delete tabelas.cerebro_salas.erroStatus;
    await pagina.locator(".falha .botao-principal:visible").click();
    await pagina.locator("[data-sala]").first().waitFor();
    confere("e volta pelo mesmo botão", (await pagina.locator("[data-sala]").count()) === 6);
    await contexto.close();
  });

/** O banco aceita a conexão e nunca responde: a espera tem fim, e não é a soma das esperas de cada tabela. */
export const bancoMudo = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    placar.secao("Banco que não responde");
    for (const t of Object.values(cenario.tabelas)) t.atrasoMs = 120_000;
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, cenario.BASE);
    await pagina.getByText("Lendo o banco").first().waitFor();
    const inicio = Date.now(); // só a leitura do banco: o tempo de entrar não entra na conta
    confere("enquanto isso, avisa que está lendo", true);
    await pagina.locator(".falha .botao-principal").waitFor({ timeout: 40_000 });
    const segundos = (Date.now() - inicio) / 1000;
    confere("a tela de falha chega em cerca de 12 segundos", segundos > 10 && segundos < 15, `${segundos.toFixed(1)} s`);
    confere("e diz que o banco demorou", (await pagina.locator(".falha").innerText()).includes("O banco demorou demais para responder."), await pagina.locator(".falha").innerText());
    placar.informa(`${segundos.toFixed(1)} s até a tela de falha, com ${comPontos(cenario.banco.pedidos.length)} consultas tentadas`);
    await contexto.close();
  });
