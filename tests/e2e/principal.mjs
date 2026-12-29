// O caminho inteiro do dono: cria a senha, passa pela portaria, entra, usa o
// Cérebro e as Salas no celular e no computador, perde a sessão e sai.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { CHAVE_SECRETA_NOVA } from "../apoio/chaves.ts";
import { conferirSenha, lerHashSenha } from "../../src/lib/senha.ts";
import { derivarChaveSessao, emitirToken } from "../../src/lib/sessao-token.ts";
import { abrirDetalhes, RAIZ, SENHA, captura, comPontos, config, criarCenario, dormir, esperarRecargaNaEntrada, esperarTotal, ouvirErros, irParaSalas } from "./apoio.mjs";

const CELULAR = { width: 390, height: 844 };

export async function principal({ navegador, placar, porta }) {
  const cenario = await criarCenario({ porta });
  try {
    const codigoDaSenha = await primeiraConfiguracao({ navegador, placar, cenario });
    await faltandoAChave({ placar, cenario, codigoDaSenha });

    const site = await cenario.subirSite(cenario.ambiente(codigoDaSenha));
    try {
      await portaria({ placar, cenario, codigoDaSenha });
      const contexto = await navegador.newContext({ viewport: CELULAR });
      const pagina = await contexto.newPage();
      const errosDeConsole = ouvirErros(pagina);
      const tokenDaSessao = await entradaComSenha({ placar, cenario, contexto, pagina });
      await cerebroNoCelular({ placar, cenario, pagina, codigoDaSenha });
      await aoVivo({ placar, cenario, pagina });
      await noComputador({ placar, pagina, errosDeConsole });
      await sessaoQueAcaba({ placar, cenario, contexto, pagina });
      await sair({ placar, cenario, contexto, pagina, tokenDaSessao });
      await contexto.close();
      oQueOBancoRecebeu({ placar, cenario });
    } finally {
      await site.parar();
    }
    arquivosPublicos({ placar, cenario });
  } finally {
    await cenario.fecharBanco();
  }
}

/** Confere que um pedido sem sessão válida cai na tela de entrada, sem conteúdo nenhum no corpo. */
const criarParaEntrada = ({ placar, cenario }) => async (nome, caminho, opcoes) => {
  const r = await cenario.semSeguir(caminho, opcoes);
  const corpo = await r.text();
  placar.confere(nome, r.status === 307 && new URL(r.headers.get("location"), cenario.BASE).pathname === "/entrar" && corpo.length < 200, `${r.status} ${r.headers.get("location")} corpo=${corpo.length}`);
};

async function primeiraConfiguracao({ navegador, placar, cenario }) {
  const { confere } = placar;
  const { BASE } = cenario;
  placar.secao("1. Sem senha definida: o escritório fica fechado e mostra a primeira configuração");
  const site = await cenario.subirSite({ SUPABASE_URL: cenario.urlDoBanco, SUPABASE_SERVICE_ROLE_KEY: CHAVE_SECRETA_NOVA });
  try {
    const r = await cenario.semSeguir("/");
    confere("a página inicial manda para a entrada", r.status === 307 && new URL(r.headers.get("location"), BASE).pathname === "/entrar", `${r.status} ${r.headers.get("location")}`);

    const contexto = await navegador.newContext({ viewport: CELULAR });
    const pagina = await contexto.newPage();
    const pedidos = [];
    pagina.on("request", (pedido) => pedidos.push(`${pedido.method()} ${pedido.url()} ${pedido.postData() ?? ""}`));
    const errosDeConsole = ouvirErros(pagina);

    await pagina.goto(BASE + "/");
    await pagina.getByLabel("Senha nova").waitFor();
    confere("caiu na tela de entrada", new URL(pagina.url()).pathname === "/entrar");
    confere("não há campo de entrar com senha enquanto ela não existe", (await pagina.getByRole("button", { name: "Entrar", exact: true }).count()) === 0);

    await pagina.getByLabel("Senha nova").fill("curta");
    await pagina.getByLabel("Repita a senha").fill("curta");
    await pagina.getByRole("button", { name: /Gerar/ }).click();
    await pagina.getByText(/pelo menos 12/).waitFor();
    confere("recusa senha curta", true);

    await pagina.getByLabel("Senha nova").fill(SENHA);
    await pagina.getByLabel("Repita a senha").fill(SENHA + "x");
    await pagina.getByRole("button", { name: /Gerar/ }).click();
    await pagina.getByText(/não são iguais/).waitFor();
    confere("recusa confirmação diferente", true);

    await pagina.getByLabel("Repita a senha").fill(SENHA);
    await pagina.getByRole("button", { name: /Gerar/ }).click();
    await pagina.locator("[data-codigo]").waitFor({ timeout: 30_000 });
    const codigoDaSenha = (await pagina.locator("[data-codigo]").innerText()).trim();
    const lido = lerHashSenha(codigoDaSenha);
    confere("o código gerado tem o formato da variável", lido !== null && lido.iteracoes >= 600_000, codigoDaSenha.slice(0, 30));
    confere("o código confere com a senha digitada", lido !== null && (await conferirSenha(SENHA, lido)));
    confere("o código não contém a senha", !codigoDaSenha.includes(SENHA));
    const vazou = pedidos.filter((p) => p.includes(SENHA) || p.includes(encodeURIComponent(SENHA)) || p.includes(SENHA.replaceAll(" ", "+")));
    confere("a senha nunca saiu do navegador", vazou.length === 0, vazou.join(" | "));
    confere("nenhum pedido de envio (POST) foi feito na configuração", !pedidos.some((p) => p.startsWith("POST")));
    confere("sem erro no console do navegador", errosDeConsole.length === 0, errosDeConsole.join(" | "));
    await pagina.screenshot({ path: captura("1-primeira-configuracao"), fullPage: true });
    await contexto.close();
    return codigoDaSenha;
  } finally {
    await site.parar();
  }
}

async function faltandoAChave({ placar, cenario, codigoDaSenha }) {
  const { confere } = placar;
  placar.secao("2. Faltando a chave do banco: avisa o que falta, só pelo nome");
  const site = await cenario.subirSite({ SUPABASE_URL: cenario.urlDoBanco, ESCRITORIO_SENHA_HASH: codigoDaSenha });
  try {
    const html = await (await fetch(cenario.BASE + "/entrar")).text();
    confere("a tela cita a variável que falta", html.includes("SUPABASE_SERVICE_ROLE_KEY"));
    confere("a tela não mostra o código da senha", !html.includes(codigoDaSenha));
    confere("continua fechado", (await cenario.semSeguir("/")).status === 307);
  } finally {
    await site.parar();
  }
}

async function portaria({ placar, cenario, codigoDaSenha }) {
  const { confere } = placar;
  const { BASE, banco, NOMES_TECNICOS } = cenario;
  const paraEntrada = criarParaEntrada({ placar, cenario });
  placar.secao("3. Configurado: portaria");
  await paraEntrada("página inicial sem sessão", "/");
  await paraEntrada("salas sem sessão", "/salas");
  await paraEntrada("endereço que não existe", "/qualquer/coisa");
  await paraEntrada("pedido de dados da navegação (RSC)", "/", { headers: { RSC: "1" } });
  await paraEntrada("pedido de pré-carregamento", "/salas", { headers: { RSC: "1", "Next-Router-Prefetch": "1" } });
  await paraEntrada("forma .rsc do endereço", "/salas.rsc");
  await paraEntrada("otimizador de imagens", "/_next/image?url=%2Ficon.svg&w=64&q=75");
  await paraEntrada("favicon", "/favicon.ico");
  await paraEntrada("ícone que não existe", "/icones/outro.png");
  // o que o celular busca para instalar o app passa sem login, e nada disso traz dado do banco
  const manifesto = await cenario.semSeguir("/manifest.webmanifest");
  const app = manifesto.status === 200 ? await manifesto.json() : {};
  confere("o manifest do app abre sem login, com nome, cores e início no Reator", app.name === "Escritório Evoluze" && app.short_name === "Reator" && app.display === "standalone" && app.background_color === "#0A0B0F" && app.theme_color === "#2A5BFF" && app.start_url === "/?vista=reator", JSON.stringify(app));
  const icones = await Promise.all(["/icones/icone-192.png", "/icones/icone-512.png", "/apple-icon.png"].map((c) => cenario.semSeguir(c)));
  confere("os ícones do app abrem sem login", icones.every((r) => r.status === 200 && r.headers.get("content-type") === "image/png"), icones.map((r) => r.status).join(","));
  const sw = await cenario.semSeguir("/sw.js");
  const codigoDoSw = await sw.text();
  confere("o service worker abre sem login, não guarda nada e não fica em cache", sw.status === 200 && !/caches\.|respondWith\(/.test(codigoDoSw) && /no-store/.test(sw.headers.get("cache-control") ?? ""), sw.headers.get("cache-control"));
  await paraEntrada("cookie com lixo", "/", { headers: { cookie: "ev_sessao=lixo; __Host-ev_sessao=lixo" } });

  const outraChave = await derivarChaveSessao("sb_secret_outra_chave_0000", codigoDaSenha);
  const tokenDeOutraChave = await emitirToken(outraChave, Math.floor(Date.now() / 1000));
  await paraEntrada("token assinado com outra chave", "/", { headers: { cookie: `ev_sessao=${tokenDeOutraChave}` } });
  const chaveCerta = await derivarChaveSessao(CHAVE_SECRETA_NOVA, codigoDaSenha);
  const tokenVencido = await emitirToken(chaveCerta, Math.floor(Date.now() / 1000) - 400 * 86_400);
  await paraEntrada("token vencido", "/", { headers: { cookie: `ev_sessao=${tokenVencido}` } });

  for (const [nome, caminho, cabecalhos] of [
    ["envio de dados sem sessão", "/", {}],
    ["chamada de ação sem sessão", "/salas", { "next-action": "0000000000000000000000000000000000000000", "content-type": "text/plain;charset=UTF-8" }],
  ]) {
    const r = await cenario.semSeguir(caminho, { method: "POST", headers: cabecalhos, body: "[]" });
    confere(`${nome} recebe 401`, r.status === 401 && (await r.text()) === "", String(r.status));
  }

  const antesDoLogin = banco.pedidos.length;
  const entrada = await fetch(BASE + "/entrar");
  const htmlEntrada = await entrada.text();
  confere("a tela de entrada abre sem sessão", entrada.status === 200 && htmlEntrada.includes("Senha"));
  const csp = entrada.headers.get("content-security-policy") ?? "";
  // só imagens podem vir de fora (https), para o logo de cliente colado como link; script, conexão e frame, nunca
  const semImagens = csp.split(";").filter((d) => !d.trim().startsWith("img-src")).join(";");
  confere("política de conteúdo presente e sem liberar endereço de fora (fora imagens https)", csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'") && csp.includes("img-src 'self' blob: data: https:;") && !/https?:/.test(semImagens), csp);
  confere("demais cabeçalhos de segurança", entrada.headers.get("x-content-type-options") === "nosniff" && entrada.headers.get("x-frame-options") === "DENY" && entrada.headers.get("referrer-policy") === "same-origin" && (entrada.headers.get("strict-transport-security") ?? "").includes("max-age") && entrada.headers.get("x-powered-by") === null);
  confere("fora de buscador", (entrada.headers.get("x-robots-tag") ?? "").includes("noindex") && /<meta name="robots" content="noindex/.test(htmlEntrada));
  const nomesDeArea = config.areas.map((a) => a.nome).filter((nome) => htmlEntrada.includes(`>${nome}<`));
  confere("a tela de entrada não traz nome de área nem de tabela", nomesDeArea.length === 0 && !NOMES_TECNICOS.some((t) => htmlEntrada.includes(t)), nomesDeArea.join(","));
  confere("o ícone abre sem sessão", (await fetch(BASE + "/icon.svg")).status === 200);
  const arquivoEstatico = /\/_next\/static\/[^"']+\.(?:js|css)/.exec(htmlEntrada)?.[0];
  confere("os arquivos estáticos abrem sem sessão", arquivoEstatico !== undefined && (await fetch(BASE + arquivoEstatico)).status === 200, arquivoEstatico);
  confere("nada disso tocou no banco", banco.pedidos.length === antesDoLogin, `${banco.pedidos.length - antesDoLogin} pedidos`);
}

async function entradaComSenha({ placar, cenario, contexto, pagina }) {
  const { confere } = placar;
  const { BASE } = cenario;
  placar.secao("4. Entrada com senha, no celular");
  await pagina.goto(BASE + "/salas");
  await pagina.getByLabel("Senha", { exact: true }).waitFor();
  confere("pedir uma página protegida leva à entrada", new URL(pagina.url()).pathname === "/entrar");
  await pagina.getByLabel("Senha", { exact: true }).fill("senha errada de propósito");
  await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
  await pagina.getByText("Senha incorreta.").waitFor();
  confere("senha errada não entra", new URL(pagina.url()).pathname === "/entrar" && (await contexto.cookies()).length === 0);
  await pagina.screenshot({ path: captura("2-senha-incorreta"), fullPage: true });

  await pagina.getByLabel("Senha", { exact: true }).fill(SENHA);
  await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
  await pagina.waitForURL(BASE + "/");
  const cookies = await contexto.cookies();
  const sessao = cookies.find((c) => c.name === "ev_sessao");
  const aparelho = cookies.find((c) => c.name === "ev_aparelho");
  confere("senha certa abre a sessão", sessao !== undefined && cookies.length === 2, cookies.map((c) => c.name).join(","));
  confere("o cookie é httpOnly, SameSite=Lax, só deste endereço e dura 1 ano", sessao?.httpOnly === true && sessao?.sameSite === "Lax" && sessao?.path === "/" && Math.abs(sessao.expires - (Date.now() / 1000 + 365 * 86_400)) < 120);
  confere("junto vai a marca de aparelho conhecido, também httpOnly, por 365 dias", aparelho?.httpOnly === true && aparelho?.sameSite === "Lax" && aparelho?.path === "/" && Math.abs(aparelho.expires - (Date.now() / 1000 + 365 * 86_400)) < 120 && aparelho.value.startsWith("a1."));
  await criarParaEntrada({ placar, cenario })("a marca de aparelho sozinha não abre nada", "/", { headers: { cookie: `ev_aparelho=${aparelho?.value}; ev_sessao=${aparelho?.value}` } });
  confere("a senha digitada não fica guardada na tela de entrada, que o navegador mantém escondida", await pagina.evaluate(() => [...document.querySelectorAll("input[type=password]")].every((campo) => campo.value === "")));
  const lidoPeloScript = await pagina.evaluate(() => document.cookie);
  confere("o script da página não enxerga os cookies", !lidoPeloScript.includes("ev_sessao") && !lidoPeloScript.includes("ev_aparelho"), lidoPeloScript);
  return sessao?.value;
}

async function cerebroNoCelular({ placar, cenario, pagina, codigoDaSenha }) {
  const { confere } = placar;
  const { NOMES_TECNICOS } = cenario;
  placar.secao("5. Cérebro lendo o banco");
  await pagina.locator("[data-total-geral]").waitFor();
  const totalGeral = pagina.locator("[data-total-geral]").first();
  const textoTotal = (await totalGeral.textContent()) ?? "";
  confere("total geral é a soma do que está no banco", textoTotal.includes(comPontos(cenario.totalEsperado())), `${textoTotal} x ${comPontos(cenario.totalEsperado())}`);
  confere("e vem marcado como aproximado, porque inclui uma estimativa", (await totalGeral.getAttribute("data-aproximado")) !== null && textoTotal.includes("aproximadamente") && (await totalGeral.locator("svg.aprox").count()) === 1, textoTotal);
  confere("com tudo lido, não há aviso de tabela faltando", (await pagina.locator(".res-aviso").count()) === 0);
  confere("mostra a hora da leitura", /Lido às\s+\d{2}:\d{2}/.test(await pagina.locator("body").innerText()));
  for (const area of config.areas) {
    confere(`área ${area.nome} aparece`, (await pagina.locator(`[data-area="${area.id}"]`).count()) >= 1);
  }
  // A rede só aparece depois de medida no navegador; cada área tem de caber inteira na tela, sem sobra para os lados.
  await pagina.locator(".rede.pronta").waitFor();
  const foraDaTela = await pagina.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    return [...document.querySelectorAll(".rede .rotulo")].filter((r) => r.getBoundingClientRect().left < 0 || r.getBoundingClientRect().right > largura).map((r) => r.textContent);
  });
  confere("no celular, todos os nomes de área cabem na tela", foraDaTela.length === 0, foraDaTela.join(","));
  confere("no celular, a página não rola para os lados", await pagina.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  confere("cada área mostra o nome em português e o total", (await pagina.locator(`[data-area="${config.areas[0].id}"]`).first().innerText()).includes(config.areas[0].nome));
  await pagina.screenshot({ path: captura("3-cerebro-celular"), fullPage: true });

  const areaGrande = config.areas.find((a) => a.tabelas.some((t) => t.grande));
  const chaveGrande = `${areaGrande.id}:${areaGrande.tabelas.findIndex((t) => t.grande)}`;
  const noGrande = pagina.locator(`[data-area="${areaGrande.id}"]`).first();
  confere("antes do toque, nenhuma tabela está na tela", (await pagina.locator("[data-tabela]").count()) === 0);
  await noGrande.click();
  await abrirDetalhes(pagina);
  const linhaGrande = pagina.locator(`[data-tabela="${chaveGrande}"]`).first();
  await linhaGrande.waitFor();
  confere("tocar na área abre o painel com as tabelas dela", (await noGrande.getAttribute("aria-expanded")) === "true" && (await pagina.locator("[data-tabela]").count()) === areaGrande.tabelas.length);
  confere("o painel leva o nome da área", (await pagina.locator(".pn-titulo").innerText()).trim() === areaGrande.nome);
  const textoLinha = await linhaGrande.innerText();
  confere("tabela grande aparece com estimativa", textoLinha.includes(comPontos(240_100)), textoLinha);
  await pagina.waitForFunction((seletor) => !document.querySelector(seletor)?.textContent?.includes("lendo"), `[data-tabela="${chaveGrande}"]`, { timeout: 15_000 });
  confere("a data da tabela grande chega depois", /\d{1,2} [a-z]{3} \d{4}/.test(await linhaGrande.innerText()), await linhaGrande.innerText());
  const corpoCerebro = await pagina.content();
  const vazados = NOMES_TECNICOS.filter((t) => t.includes("_") && corpoCerebro.includes(t));
  confere("nenhum nome técnico de tabela chega ao navegador", vazados.length === 0, vazados.join(","));
  confere("a chave e o endereço do banco não chegam ao navegador", !corpoCerebro.includes(CHAVE_SECRETA_NOVA) && !corpoCerebro.includes(cenario.urlDoBanco) && !corpoCerebro.includes(codigoDaSenha));
  await dormir(600); // a folha termina de subir
  const folha = await pagina.locator(".painel").boundingBox();
  const noEscolhido = await noGrande.locator(".rotulo").boundingBox();
  confere("a folha sobe sem cobrir a área escolhida", folha !== null && noEscolhido !== null && noEscolhido.y + noEscolhido.height <= folha.y + 1 && noEscolhido.y >= 0, `rótulo até ${noEscolhido && Math.round(noEscolhido.y + noEscolhido.height)}, folha em ${folha && Math.round(folha.y)}`);
  await pagina.screenshot({ path: captura("3b-cerebro-celular-painel"), fullPage: true });
  await pagina.keyboard.press("Escape");
  await pagina.waitForFunction((id) => document.querySelector(`[data-area="${id}"]`)?.getAttribute("aria-expanded") === "false", areaGrande.id);
  confere("Esc fecha o painel e devolve o foco à área", await pagina.evaluate((id) => document.activeElement?.getAttribute("data-area") === id, areaGrande.id));
}

// Reabrir a tela depois de um tempo parado (Voltar do navegador, link) é a parte reabrir.mjs.
async function aoVivo({ placar, cenario, pagina }) {
  const { confere } = placar;
  const { BASE, banco, tabelas, POR_LEITURA } = cenario;
  const primeira = config.areas[0].tabelas[0].tabela;
  placar.secao("6. Ao vivo: cada abertura e cada 'Atualizar' leem o banco de novo");
  tabelas[primeira].linhas += 1000;
  let antes = banco.pedidos.length;
  await pagina.getByRole("button", { name: /Atualizar/ }).click();
  await esperarTotal(pagina, cenario.totalEsperado());
  confere("Atualizar mostra o número novo", true);
  confere("Atualizar releu todas as tabelas", banco.pedidos.length - antes >= POR_LEITURA - 1, `${banco.pedidos.length - antes} pedidos`);

  await dormir(300); // a data da tabela grande ainda pode estar saindo
  antes = banco.pedidos.length;
  await pagina.getByRole("link", { name: "Escritório" }).first().hover();
  await dormir(1200);
  confere("passar o dedo no link não lê o banco antes da hora", banco.pedidos.length === antes, `${banco.pedidos.length - antes} pedidos`);
  await irParaSalas(pagina);
  await pagina.waitForURL(BASE + "/salas");
  await pagina.locator("[data-sala]").first().waitFor();
  confere("Salas mostra as seis salas do banco", (await pagina.locator("[data-sala]").count()) === 6 && (await pagina.locator("body").innerText()).includes("Evoluze a empresa"));
  await pagina.screenshot({ path: captura("4-salas-celular"), fullPage: true });

  tabelas[primeira].linhas += 1000;
  antes = banco.pedidos.length;
  await pagina.getByRole("link", { name: "Cérebro" }).click();
  await pagina.waitForURL(BASE + "/");
  await esperarTotal(pagina, cenario.totalEsperado());
  confere("voltar ao Cérebro lê de novo e mostra o número novo", banco.pedidos.length - antes >= POR_LEITURA - 1, `${banco.pedidos.length - antes} pedidos`);

  tabelas[primeira].linhas += 1000;
  await pagina.reload();
  await esperarTotal(pagina, cenario.totalEsperado());
  confere("recarregar a página lê de novo", true);
}

async function noComputador({ placar, pagina, errosDeConsole }) {
  const { confere } = placar;
  placar.secao("7. Computador");
  await pagina.setViewportSize({ width: 1440, height: 900 });
  await pagina.reload();
  await pagina.locator("[data-total-geral]").first().waitFor();
  await pagina.locator(".rede.pronta").waitFor();
  await dormir(500);
  await pagina.screenshot({ path: captura("5-cerebro-computador"), fullPage: true });
  confere("no computador, a visão geral lista todas as áreas", (await pagina.locator(".res-area").count()) === config.areas.length);
  const sobrepostos = await pagina.evaluate(() => {
    const caixas = [...document.querySelectorAll(".rede .rotulo")].map((r) => ({ nome: r.textContent, c: r.getBoundingClientRect() }));
    const achados = [];
    for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
      const a = caixas[i].c, b = caixas[j].c;
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) achados.push(`${caixas[i].nome} x ${caixas[j].nome}`);
    }
    return achados;
  });
  confere("nenhum nome de área fica em cima de outro", sobrepostos.length === 0, sobrepostos.join(" | "));
  // Pela lista da visão geral: abre o painel da área na coluna ao lado.
  const penultima = config.areas[config.areas.length - 2];
  await pagina.locator(".res-area").nth(config.areas.length - 2).click();
  await abrirDetalhes(pagina);
  await pagina.locator(`[data-tabela="${penultima.id}:0"]`).first().waitFor();
  confere("a lista da visão geral abre o painel da área", (await pagina.locator(`[data-area="${penultima.id}"]`).first().getAttribute("aria-expanded")) === "true" && (await pagina.locator(".pn-titulo").innerText()).trim() === penultima.nome);
  await pagina.locator(`[data-tabela="${penultima.id}:0"]`).first().hover();
  confere("apontar uma tabela acende a ponta dela na rede", (await pagina.locator(".ponta.apontada").count()) === 1);
  await dormir(400);
  await pagina.screenshot({ path: captura("5b-cerebro-computador-painel"), fullPage: true });
  // Trocar de área com o painel aberto troca o conteúdo.
  await pagina.locator(`[data-area="${config.areas[0].id}"]`).first().click();
  await pagina.locator(`[data-tabela="${config.areas[0].id}:0"]`).first().waitFor();
  confere("tocar em outra área troca o painel", (await pagina.locator("[data-tabela]").count()) === config.areas[0].tabelas.length && (await pagina.locator(".pn-titulo").innerText()).trim() === config.areas[0].nome);
  await pagina.getByRole("button", { name: "Fechar o painel" }).click();
  await pagina.waitForFunction(() => !document.querySelector('[data-area][aria-expanded="true"]'));
  confere("o botão de fechar devolve a visão geral", await pagina.locator("[data-total-geral]").first().isVisible());
  // Tocar no palco, fora das áreas, também fecha.
  await pagina.locator(`[data-area="${config.areas[1].id}"]`).first().click();
  await pagina.waitForFunction(() => document.querySelector('[data-area][aria-expanded="true"]'));
  const palco = await pagina.locator(".palco").boundingBox();
  await pagina.mouse.click(palco.x + 6, palco.y + 6);
  await pagina.waitForFunction(() => !document.querySelector('[data-area][aria-expanded="true"]'));
  confere("tocar fora das áreas fecha o painel", true);
  // Pelo teclado: Enter na área abre o painel e leva o foco ao título dele.
  await pagina.locator(`[data-area="${config.areas[2].id}"]`).first().focus();
  await pagina.keyboard.press("Enter");
  await pagina.waitForFunction(() => document.activeElement?.classList.contains("pn-titulo"));
  confere("pelo teclado, abrir a área leva o foco ao título do painel", (await pagina.locator(".pn-titulo").innerText()).trim() === config.areas[2].nome);
  await pagina.keyboard.press("Escape");
  confere("sem erro no console do navegador", errosDeConsole.length === 0, errosDeConsole.slice(0, 3).join(" | "));
}

async function sessaoQueAcaba({ placar, cenario, contexto, pagina }) {
  const { confere } = placar;
  const { BASE } = cenario;
  placar.secao("7b. Sessão que acaba com a aba aberta");
  const cookiesDaSessao = await contexto.cookies();
  await contexto.clearCookies();
  await pagina.getByRole("button", { name: /Atualizar/ }).click();
  // A tela de entrada recarrega a página inteira quando chega por cima de outra.
  await esperarRecargaNaEntrada(pagina);
  confere("sem sessão, Atualizar leva à tela de entrada", new URL(pagina.url()).pathname === "/entrar");
  confere("e a tela que estava em uso não fica guardada na página", (await pagina.locator("[data-total-geral]").count()) === 0 && (await pagina.locator("[data-area]").count()) === 0);
  await contexto.addCookies(cookiesDaSessao);
  await pagina.goto(BASE + "/");
  await pagina.locator("[data-total-geral]").first().waitFor();
}

async function sair({ placar, cenario, contexto, pagina, tokenDaSessao }) {
  const { confere } = placar;
  const { BASE } = cenario;
  placar.secao("8. Sair");
  await pagina.getByRole("button", { name: "Sair" }).click();
  await esperarRecargaNaEntrada(pagina);
  const depoisDeSair = (await contexto.cookies()).map((c) => c.name);
  confere("sair apaga o cookie de sessão; fica só a marca de aparelho conhecido", depoisDeSair.join(",") === "ev_aparelho", depoisDeSair.join(","));
  confere("sair recarrega a página inteira, sem sobra da tela anterior na memória", (await pagina.locator("[data-total-geral]").count()) === 0);
  await pagina.goto(BASE + "/");
  confere("depois de sair, a página inicial volta para a entrada", new URL(pagina.url()).pathname === "/entrar");
  const comTokenAntigo = await cenario.semSeguir("/", { headers: { cookie: `ev_sessao=${tokenDaSessao}` } });
  placar.informa(`o token antigo ainda ${comTokenAntigo.status === 200 ? "vale" : "não vale"} até vencer, porque a sessão não fica guardada no servidor`);
}

function oQueOBancoRecebeu({ placar, cenario }) {
  const { confere } = placar;
  const { banco, NOMES_TECNICOS } = cenario;
  placar.secao("9. O que o banco recebeu");
  confere("o banco foi mesmo consultado", banco.pedidos.length > cenario.POR_LEITURA * 4, `${banco.pedidos.length} pedidos`);
  confere("nenhum pedido de escrita", banco.escritas().length === 0, JSON.stringify(banco.escritas().slice(0, 2)));
  confere("só GET e HEAD (este caminho só olha, não edita nada)", banco.pedidos.every((p) => p.metodo === "GET" || p.metodo === "HEAD"));
  confere("toda consulta levou a chave no cabeçalho apikey", banco.pedidos.every((p) => p.apikey === CHAVE_SECRETA_NOVA));
  const foraDaLista = [...new Set(banco.pedidos.map((p) => p.tabela))].filter((t) => !NOMES_TECNICOS.includes(t));
  confere("só tabelas do arquivo de áreas e a de salas", foraDaLista.length === 0, foraDaLista.join(","));
  confere("nenhuma consulta pediu todas as colunas com corpo", banco.pedidos.every((p) => p.metodo === "HEAD" || p.consulta.select !== "*"));
}

function arquivosPublicos({ placar, cenario }) {
  const { confere } = placar;
  placar.secao("10. O que vai para o navegador de qualquer visitante (/_next/static)");
  const arquivos = [];
  (function andar(pasta) {
    for (const nome of readdirSync(pasta)) {
      const caminho = path.join(pasta, nome);
      if (statSync(caminho).isDirectory()) andar(caminho);
      else if (/\.(js|css|json|html|txt|map)$/.test(nome)) arquivos.push(caminho);
    }
  })(path.join(RAIZ, ".next/static"));
  const proibidos = [...cenario.NOMES_TECNICOS.filter((t) => t.includes("_")), "rest/v1", "supabase.co", "apikey", "service_role"];
  const achados = [];
  for (const arquivo of arquivos) {
    const texto = readFileSync(arquivo, "utf8");
    for (const termo of proibidos) if (texto.includes(termo)) achados.push(`${termo} em ${path.relative(RAIZ, arquivo)}`);
  }
  confere(`nenhum nome de tabela, endereço ou chave nos ${arquivos.length} arquivos públicos`, arquivos.length > 0 && achados.length === 0, achados.slice(0, 5).join(" | "));
  confere("sem mapas de código-fonte publicados", !arquivos.some((a) => a.endsWith(".map")));
}
