// A tela lê o banco a cada abertura, e uma vez só. Estas partes esperam mais
// de 10 segundos de propósito: é o tempo em que uma leitura na tela vence.
import { pedidosDoRetrato, abrirDetalhes, comSitePronto, config, dormir, entrar, esperarTotal } from "./apoio.mjs";

const PASSA_DA_VALIDADE_MS = 11_000;
const SOBRA_PARA_UMA_SEGUNDA_LEITURA_MS = 2500;
const primeira = config.areas[0].tabelas[0].tabela;
const grande = config.areas.flatMap((a) => a.tabelas).find((t) => t.grande).tabela;

/** Entra, espera o Cérebro ler tudo e fica parado na tela de Salas até a leitura vencer. */
async function esperarEmSalas(navegador, cenario) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  const pagina = await contexto.newPage();
  await entrar(pagina, cenario.BASE);
  await esperarTotal(pagina, cenario.totalEsperado());
  await pagina.getByRole("link", { name: "Salas" }).click();
  await pagina.waitForURL(cenario.BASE + "/salas");
  await pagina.locator("[data-sala]").first().waitFor();
  await dormir(PASSA_DA_VALIDADE_MS);
  cenario.tabelas[primeira].linhas += 1000;
  return { contexto, pagina };
}

async function conferirUmaLeituraSo({ placar, cenario, pagina, antes, nome }) {
  await esperarTotal(pagina, cenario.totalEsperado());
  await dormir(SOBRA_PARA_UMA_SEGUNDA_LEITURA_MS);
  const lidos = pedidosDoRetrato(cenario.banco) - antes;
  placar.confere(`${nome} lê de novo`, lidos >= cenario.POR_LEITURA, `${lidos} pedidos`);
  placar.confere("e lê uma vez só", lidos === cenario.POR_LEITURA, `${lidos} pedidos, uma leitura são ${cenario.POR_LEITURA}`);
}

/**
 * Voltar/Avançar do navegador mostram a tela guardada sem pedir nada ao servidor.
 * A própria tela percebe que reapareceu com uma leitura antiga e lê de novo.
 */
export const voltar = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    placar.secao("Botão Voltar do navegador, depois de um tempo parado");
    const { contexto, pagina } = await esperarEmSalas(navegador, cenario);
    const antes = pedidosDoRetrato(cenario.banco);
    await pagina.goBack();
    await pagina.waitForURL(cenario.BASE + "/");
    await conferirUmaLeituraSo({ placar, cenario, pagina, antes, nome: "o botão Voltar do navegador" });
    await contexto.close();
  });

/** Pelo link a leitura nova já vem do servidor; a tela não pode pedir outra por conta própria. */
export const peloLink = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    placar.secao("Link do topo, depois de um tempo parado");
    const { contexto, pagina } = await esperarEmSalas(navegador, cenario);
    const antes = pedidosDoRetrato(cenario.banco);
    await pagina.getByRole("link", { name: "Cérebro" }).click();
    await pagina.waitForURL(cenario.BASE + "/");
    await conferirUmaLeituraSo({ placar, cenario, pagina, antes, nome: "o link" });
    await contexto.close();
  });

const areaDaGrande = config.areas.find((a) => a.tabelas.some((t) => t.tabela === grande));

/** O que o painel da área da tabela grande diz no alto, e o que o leitor de tela ouve da área. */
async function oQueDizDaArea(pagina) {
  const selos = (await pagina.locator(".pn-fatos").innerText()).replace(/\s+/g, " ");
  const falado = await pagina.locator(`[data-area="${areaDaGrande.id}"]:visible`).first().getAttribute("aria-label");
  return { selos, falado };
}

/**
 * A data da tabela grande pode demorar mais que a validade da leitura. O
 * carregamento da página só termina quando ela chega, e esse fim não pode ser
 * confundido com a tela sendo reaberta.
 */
export const dataLenta = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco, tabelas, POR_LEITURA } = cenario;
    placar.secao("Data da tabela grande demorando mais de 10 segundos");
    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await esperarTotal(pagina, cenario.totalEsperado());
    await dormir(2000); // a primeira leitura termina inteira

    // Na área dela nada tem registro recente: se há alguma viva, só ela pode dizer.
    const antiga = new Date(Date.now() - 90 * 86_400_000).toISOString().replace("Z", "+00:00");
    for (const t of areaDaGrande.tabelas) if (t.data) tabelas[t.tabela].datas = { [t.data]: antiga };
    tabelas[grande].atrasoDataMs = 10_600;
    let antes = pedidosDoRetrato(banco);
    const inicio = Date.now();
    await pagina.goto(BASE + "/", { waitUntil: "commit" });
    await esperarTotal(pagina, cenario.totalEsperado());
    confere("os números aparecem sem esperar a data lenta", Date.now() - inicio < 5000, `${Date.now() - inicio} ms`);
    await pagina.locator(".rede.pronta").waitFor();
    await pagina.locator(`[data-area="${areaDaGrande.id}"]:visible`).first().click();
    await abrirDetalhes(pagina);
    await pagina.locator(`[data-tabela="${areaDaGrande.id}:0"]`).waitFor();
    let dito = await oQueDizDaArea(pagina);
    confere("enquanto a data não chega, a área não afirma que nenhuma está viva", !dito.selos.includes("viva") && dito.falado.includes("1 data não lida"), JSON.stringify(dito));
    await pagina.waitForLoadState("load");
    await pagina.locator(".pn-fatos").getByText("nenhuma viva").waitFor();
    dito = await oQueDizDaArea(pagina);
    confere("quando ela chega, e é antiga, aí sim", !dito.falado.includes("não lida"), JSON.stringify(dito));
    confere("o carregamento só termina com a data lenta", Date.now() - inicio > 10_000, `${Date.now() - inicio} ms`);
    await dormir(1500);
    confere("abrir a página lê o banco uma vez só, mesmo assim", pedidosDoRetrato(banco) - antes === POR_LEITURA, `${pedidosDoRetrato(banco) - antes} pedidos, uma leitura são ${POR_LEITURA}`);

    // Página que o navegador guardou inteira e trouxe de volta: aí sim, lê de novo.
    tabelas[grande].atrasoDataMs = 0;
    tabelas[primeira].linhas += 1000;
    antes = pedidosDoRetrato(banco);
    await pagina.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await conferirUmaLeituraSo({ placar, cenario, pagina, antes, nome: "a página restaurada pelo navegador" });

    delete tabelas[grande].datas; // o banco recusa a consulta da data
    tabelas[primeira].linhas += 1000;
    await pagina.getByRole("button", { name: "Atualizar" }).click();
    await esperarTotal(pagina, cenario.totalEsperado());
    await pagina.getByText("Não foi possível ler a data.").waitFor();
    dito = await oQueDizDaArea(pagina);
    confere("se a data falha, a área também não afirma", !dito.selos.includes("viva") && dito.falado.includes("1 data não lida"), JSON.stringify(dito));
    await contexto.close();
  });
