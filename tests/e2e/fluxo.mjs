// Teste de ponta a ponta do Escritório Virtual.
//
// Sobe o site já compilado (`next build` antes) contra um banco de mentira e
// percorre, com navegador de verdade, o caminho inteiro: primeira
// configuração da senha, portaria, entrada, Cérebro, Salas, atualizar, sair.
// Nenhum dado real é usado: todos os números daqui são exemplos ilustrativos.
//
// Uso:  npm run build && npm run test:e2e
// Precisa do Playwright com Chromium instalado na máquina.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { criarBancoFalso } from "../apoio/banco-falso.ts";
import { CHAVE_SECRETA_NOVA } from "../apoio/chaves.ts";
import { conferirSenha, lerHashSenha } from "../../src/lib/senha.ts";
import { derivarChaveSessao, emitirToken } from "../../src/lib/sessao-token.ts";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SENHA = "senha de teste bem comprida 42";
const PORTA = 4310;
const PORTA_TLS = 4311;
const CAPTURAS = process.env.E2E_CAPTURAS ?? path.join(tmpdir(), "escritorio-e2e");
mkdirSync(CAPTURAS, { recursive: true });

let passou = 0;
const falhas = [];
function confere(nome, condicao, detalhe = "") {
  if (condicao) {
    passou++;
    console.log(`  ok  ${nome}`);
  } else {
    falhas.push(nome);
    console.log(`  FALHOU  ${nome}${detalhe ? `  → ${detalhe}` : ""}`);
  }
}
const dormir = (ms) => new Promise((pronto) => setTimeout(pronto, ms));

// ---------- banco falso com a estrutura do arquivo de áreas real ----------
const config = JSON.parse(readFileSync(path.join(RAIZ, "config/cerebro-areas.json"), "utf8"));
const AGORA = Date.now();
const tabelas = {};
let n = 0;
for (const area of config.areas) {
  for (const t of area.tabelas) {
    n++;
    const linhas = n % 9 === 0 ? 0 : n * 13 + 5;
    const diasAtras = n % 3 === 0 ? 2 : 40 + n;
    const data = new Date(AGORA - diasAtras * 86_400_000).toISOString().replace("Z", "+00:00");
    tabelas[t.tabela] = t.grande
      ? { linhas: 241_000, estimativa: 240_100, datas: { [t.data]: data }, atrasoDataMs: 1500 }
      : t.data
        ? { linhas, datas: { [t.data]: linhas === 0 ? null : data } }
        : { linhas };
  }
}
tabelas.cerebro_salas = {
  linhas: 6,
  registros: ["Teste Odonto", "Evoluze Local", "EUA", "SaaS", "Evoluze a empresa", "Base"].map((nome, i) => ({
    id: i + 1, nome, estado: "aberta", canal: null, ordem: i + 1, arquivada: false,
  })),
};
const NOMES_TECNICOS = Object.keys(tabelas);
const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
const servidorBanco = await banco.servir();

function totalEsperado() {
  let soma = 0;
  for (const area of config.areas) for (const t of area.tabelas) soma += t.grande ? tabelas[t.tabela].estimativa : tabelas[t.tabela].linhas;
  return soma;
}
const comPontos = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// ---------- servidor do site ----------
async function subirSite(env) {
  const processo = spawn(process.execPath, [path.join(RAIZ, "node_modules/next/dist/bin/next"), "start", "-p", String(PORTA), "-H", "127.0.0.1"], {
    cwd: RAIZ,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let saida = "";
  processo.stdout.on("data", (d) => (saida += d));
  processo.stderr.on("data", (d) => (saida += d));
  for (let i = 0; i < 100; i++) {
    if (processo.exitCode !== null) throw new Error(`o site não subiu:\n${saida}`);
    try {
      await fetch(`http://127.0.0.1:${PORTA}/icon.svg`);
      return { parar: () => new Promise((pronto) => (processo.once("exit", pronto), processo.kill("SIGTERM"))), saida: () => saida };
    } catch {
      await dormir(150);
    }
  }
  processo.kill("SIGKILL");
  throw new Error(`o site não respondeu:\n${saida}`);
}

const BASE = `http://127.0.0.1:${PORTA}`;
const semSeguir = (caminho, opcoes = {}) => fetch(BASE + caminho, { redirect: "manual", ...opcoes });

if (!existsSync(path.join(RAIZ, ".next/BUILD_ID"))) {
  console.error("Rode `npm run build` antes deste teste.");
  process.exit(2);
}
const navegador = await chromium.launch();
let codigoDaSenha = "";

try {
  // =====================================================================
  console.log("\n1. Sem senha definida: o escritório fica fechado e mostra a primeira configuração");
  {
    const site = await subirSite({ SUPABASE_URL: servidorBanco.url, SUPABASE_SERVICE_ROLE_KEY: CHAVE_SECRETA_NOVA });
    try {
      const r = await semSeguir("/");
      confere("a página inicial manda para a entrada", r.status === 307 && new URL(r.headers.get("location"), BASE).pathname === "/entrar", `${r.status} ${r.headers.get("location")}`);

      const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
      const pagina = await contexto.newPage();
      const pedidos = [];
      pagina.on("request", (pedido) => pedidos.push(`${pedido.method()} ${pedido.url()} ${pedido.postData() ?? ""}`));
      const errosDeConsole = [];
      pagina.on("console", (m) => m.type() === "error" && errosDeConsole.push(m.text()));
      pagina.on("pageerror", (e) => errosDeConsole.push(String(e)));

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
      codigoDaSenha = (await pagina.locator("[data-codigo]").innerText()).trim();
      const lido = lerHashSenha(codigoDaSenha);
      confere("o código gerado tem o formato da variável", lido !== null && lido.iteracoes >= 600_000, codigoDaSenha.slice(0, 30));
      confere("o código confere com a senha digitada", lido !== null && (await conferirSenha(SENHA, lido)));
      confere("o código não contém a senha", !codigoDaSenha.includes(SENHA));
      const vazou = pedidos.filter((p) => p.includes(SENHA) || p.includes(encodeURIComponent(SENHA)) || p.includes(SENHA.replaceAll(" ", "+")));
      confere("a senha nunca saiu do navegador", vazou.length === 0, vazou.join(" | "));
      confere("nenhum pedido de envio (POST) foi feito na configuração", !pedidos.some((p) => p.startsWith("POST")));
      confere("sem erro no console do navegador", errosDeConsole.length === 0, errosDeConsole.join(" | "));
      await pagina.screenshot({ path: path.join(CAPTURAS, "1-primeira-configuracao.png"), fullPage: true });
      await contexto.close();
    } finally {
      await site.parar();
    }
  }

  // =====================================================================
  console.log("\n2. Faltando a chave do banco: avisa o que falta, só pelo nome");
  {
    const site = await subirSite({ SUPABASE_URL: servidorBanco.url, ESCRITORIO_SENHA_HASH: codigoDaSenha });
    try {
      const html = await (await fetch(BASE + "/entrar")).text();
      confere("a tela cita a variável que falta", html.includes("SUPABASE_SERVICE_ROLE_KEY"));
      confere("a tela não mostra o código da senha", !html.includes(codigoDaSenha));
      const r = await semSeguir("/");
      confere("continua fechado", r.status === 307);
    } finally {
      await site.parar();
    }
  }

  // =====================================================================
  console.log("\n3. Configurado: portaria");
  const ambiente = { SUPABASE_URL: servidorBanco.url, SUPABASE_SERVICE_ROLE_KEY: CHAVE_SECRETA_NOVA, ESCRITORIO_SENHA_HASH: codigoDaSenha };
  const site = await subirSite(ambiente);
  try {
    const paraEntrada = async (nome, caminho, opcoes) => {
      const r = await semSeguir(caminho, opcoes);
      const corpo = await r.text();
      confere(nome, r.status === 307 && new URL(r.headers.get("location"), BASE).pathname === "/entrar" && corpo.length < 200, `${r.status} ${r.headers.get("location")} corpo=${corpo.length}`);
    };
    await paraEntrada("página inicial sem sessão", "/");
    await paraEntrada("salas sem sessão", "/salas");
    await paraEntrada("endereço que não existe", "/qualquer/coisa");
    await paraEntrada("pedido de dados da navegação (RSC)", "/", { headers: { RSC: "1" } });
    await paraEntrada("pedido de pré-carregamento", "/salas", { headers: { RSC: "1", "Next-Router-Prefetch": "1" } });
    await paraEntrada("forma .rsc do endereço", "/salas.rsc");
    await paraEntrada("otimizador de imagens", "/_next/image?url=%2Ficon.svg&w=64&q=75");
    await paraEntrada("favicon", "/favicon.ico");
    await paraEntrada("ícone que não existe", "/apple-icon.png");
    await paraEntrada("cookie com lixo", "/", { headers: { cookie: "ev_sessao=lixo; __Host-ev_sessao=lixo" } });

    const outraChave = await derivarChaveSessao("sb_secret_outra_chave_0000", codigoDaSenha);
    const tokenDeOutraChave = await emitirToken(outraChave, Math.floor(Date.now() / 1000));
    await paraEntrada("token assinado com outra chave", "/", { headers: { cookie: `ev_sessao=${tokenDeOutraChave}` } });
    const chaveCerta = await derivarChaveSessao(CHAVE_SECRETA_NOVA, codigoDaSenha);
    const tokenVencido = await emitirToken(chaveCerta, Math.floor(Date.now() / 1000) - 40 * 86_400);
    await paraEntrada("token vencido", "/", { headers: { cookie: `ev_sessao=${tokenVencido}` } });

    for (const [nome, caminho, cabecalhos] of [
      ["envio de dados sem sessão", "/", {}],
      ["chamada de ação sem sessão", "/salas", { "next-action": "0000000000000000000000000000000000000000", "content-type": "text/plain;charset=UTF-8" }],
    ]) {
      const r = await semSeguir(caminho, { method: "POST", headers: cabecalhos, body: "[]" });
      confere(`${nome} recebe 401`, r.status === 401 && (await r.text()) === "", String(r.status));
    }

    const antesDoLogin = banco.pedidos.length;
    const entrada = await fetch(BASE + "/entrar");
    const htmlEntrada = await entrada.text();
    confere("a tela de entrada abre sem sessão", entrada.status === 200 && htmlEntrada.includes("Senha"));
    const csp = entrada.headers.get("content-security-policy") ?? "";
    confere("política de conteúdo presente e sem liberar endereço de fora", csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'") && !/https?:/.test(csp), csp);
    confere("demais cabeçalhos de segurança", entrada.headers.get("x-content-type-options") === "nosniff" && entrada.headers.get("x-frame-options") === "DENY" && entrada.headers.get("referrer-policy") === "same-origin" && (entrada.headers.get("strict-transport-security") ?? "").includes("max-age") && entrada.headers.get("x-powered-by") === null);
    confere("fora de buscador", (entrada.headers.get("x-robots-tag") ?? "").includes("noindex") && /<meta name="robots" content="noindex/.test(htmlEntrada));
    const nomesDeArea = config.areas.map((a) => a.nome).filter((nome) => htmlEntrada.includes(`>${nome}<`));
    confere("a tela de entrada não traz nome de área nem de tabela", nomesDeArea.length === 0 && !NOMES_TECNICOS.some((t) => htmlEntrada.includes(t)), nomesDeArea.join(","));
    confere("o ícone abre sem sessão", (await fetch(BASE + "/icon.svg")).status === 200);
    const arquivoEstatico = /\/_next\/static\/[^"']+\.(?:js|css)/.exec(htmlEntrada)?.[0];
    confere("os arquivos estáticos abrem sem sessão", arquivoEstatico !== undefined && (await fetch(BASE + arquivoEstatico)).status === 200, arquivoEstatico);
    confere("nada disso tocou no banco", banco.pedidos.length === antesDoLogin, `${banco.pedidos.length - antesDoLogin} pedidos`);

    // =====================================================================
    console.log("\n4. Entrada com senha, no celular");
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    const pagina = await contexto.newPage();
    const errosDeConsole = [];
    pagina.on("console", (m) => m.type() === "error" && errosDeConsole.push(m.text()));
    pagina.on("pageerror", (e) => errosDeConsole.push(String(e)));

    await pagina.goto(BASE + "/salas");
    await pagina.getByLabel("Senha", { exact: true }).waitFor();
    confere("pedir uma página protegida leva à entrada", new URL(pagina.url()).pathname === "/entrar");
    await pagina.getByLabel("Senha", { exact: true }).fill("senha errada de propósito");
    await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
    await pagina.getByText("Senha incorreta.").waitFor();
    confere("senha errada não entra", new URL(pagina.url()).pathname === "/entrar" && (await contexto.cookies()).length === 0);
    await pagina.screenshot({ path: path.join(CAPTURAS, "2-senha-incorreta.png"), fullPage: true });

    await pagina.getByLabel("Senha", { exact: true }).fill(SENHA);
    await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
    await pagina.waitForURL(BASE + "/");
    const cookies = await contexto.cookies();
    const sessao = cookies.find((c) => c.name === "ev_sessao");
    const aparelho = cookies.find((c) => c.name === "ev_aparelho");
    confere("senha certa abre a sessão", sessao !== undefined && cookies.length === 2, cookies.map((c) => c.name).join(","));
    confere("o cookie é httpOnly, SameSite=Lax, só deste endereço e dura 30 dias", sessao?.httpOnly === true && sessao?.sameSite === "Lax" && sessao?.path === "/" && Math.abs(sessao.expires - (Date.now() / 1000 + 30 * 86_400)) < 120);
    confere("junto vai a marca de aparelho conhecido, também httpOnly, por 365 dias", aparelho?.httpOnly === true && aparelho?.sameSite === "Lax" && aparelho?.path === "/" && Math.abs(aparelho.expires - (Date.now() / 1000 + 365 * 86_400)) < 120 && aparelho.value.startsWith("a1."));
    await paraEntrada("a marca de aparelho sozinha não abre nada", "/", { headers: { cookie: `ev_aparelho=${aparelho?.value}; ev_sessao=${aparelho?.value}` } });
    confere("a senha digitada não fica guardada na tela de entrada, que o navegador mantém escondida", await pagina.evaluate(() => [...document.querySelectorAll("input[type=password]")].every((campo) => campo.value === "")));
    const lidoPeloScript = await pagina.evaluate(() => document.cookie);
    confere("o script da página não enxerga os cookies", !lidoPeloScript.includes("ev_sessao") && !lidoPeloScript.includes("ev_aparelho"), lidoPeloScript);

    // =====================================================================
    console.log("\n5. Cérebro lendo o banco");
    await pagina.locator("[data-total-geral]").waitFor();
    const totalGeral = pagina.locator("[data-total-geral]").first();
    const textoTotal = (await totalGeral.textContent()) ?? "";
    confere("total geral é a soma do que está no banco", textoTotal.includes(comPontos(totalEsperado())), `${textoTotal} x ${comPontos(totalEsperado())}`);
    confere("e vem marcado como aproximado, porque inclui uma estimativa", (await totalGeral.getAttribute("data-aproximado")) !== null && textoTotal.includes("aproximadamente") && (await totalGeral.locator("svg.aprox").count()) === 1, textoTotal);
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
    await pagina.screenshot({ path: path.join(CAPTURAS, "3-cerebro-celular.png"), fullPage: true });

    const idGrande = config.areas.find((a) => a.tabelas.some((t) => t.grande));
    const indiceGrande = idGrande.tabelas.findIndex((t) => t.grande);
    const noGrande = pagina.locator(`[data-area="${idGrande.id}"]`).first();
    confere("antes do toque, nenhuma tabela está na tela", (await pagina.locator("[data-tabela]").count()) === 0);
    await noGrande.click();
    const linhaGrande = pagina.locator(`[data-tabela="${idGrande.id}:${indiceGrande}"]`).first();
    await linhaGrande.waitFor();
    confere("tocar na área abre o painel com as tabelas dela", (await noGrande.getAttribute("aria-expanded")) === "true" && (await pagina.locator("[data-tabela]").count()) === idGrande.tabelas.length);
    confere("o painel leva o nome da área", (await pagina.locator(".pn-titulo").innerText()).trim() === idGrande.nome);
    const textoLinha = await linhaGrande.innerText();
    confere("tabela grande aparece com estimativa", textoLinha.includes(comPontos(240_100)), textoLinha);
    await pagina.waitForFunction((seletor) => !document.querySelector(seletor)?.textContent?.includes("lendo"), `[data-tabela="${idGrande.id}:${indiceGrande}"]`, { timeout: 15_000 });
    confere("a data da tabela grande chega depois", /\d{1,2} [a-z]{3} \d{4}/.test(await linhaGrande.innerText()), await linhaGrande.innerText());
    const corpoCerebro = await pagina.content();
    const vazados = NOMES_TECNICOS.filter((t) => t.includes("_") && corpoCerebro.includes(t));
    confere("nenhum nome técnico de tabela chega ao navegador", vazados.length === 0, vazados.join(","));
    confere("a chave e o endereço do banco não chegam ao navegador", !corpoCerebro.includes(CHAVE_SECRETA_NOVA) && !corpoCerebro.includes(servidorBanco.url) && !corpoCerebro.includes(codigoDaSenha));
    await dormir(600); // a folha termina de subir
    const folha = await pagina.locator(".painel").boundingBox();
    const noEscolhido = await noGrande.locator(".rotulo").boundingBox();
    confere("a folha sobe sem cobrir a área escolhida", folha !== null && noEscolhido !== null && noEscolhido.y + noEscolhido.height <= folha.y + 1 && noEscolhido.y >= 0, `rótulo até ${noEscolhido && Math.round(noEscolhido.y + noEscolhido.height)}, folha em ${folha && Math.round(folha.y)}`);
    await pagina.screenshot({ path: path.join(CAPTURAS, "3b-cerebro-celular-painel.png"), fullPage: true });
    await pagina.keyboard.press("Escape");
    await pagina.waitForFunction((id) => document.querySelector(`[data-area="${id}"]`)?.getAttribute("aria-expanded") === "false", idGrande.id);
    confere("Esc fecha o painel e devolve o foco à área", await pagina.evaluate((id) => document.activeElement?.getAttribute("data-area") === id, idGrande.id));

    console.log("\n6. Ao vivo: cada abertura e cada 'Atualizar' leem o banco de novo");
    const primeira = config.areas[0].tabelas[0].tabela;
    tabelas[primeira].linhas += 1000;
    let antes = banco.pedidos.length;
    await pagina.getByRole("button", { name: /Atualizar/ }).click();
    await pagina.waitForFunction((esperado) => document.querySelector("[data-total-geral]")?.textContent?.includes(esperado), comPontos(totalEsperado()), { timeout: 15_000 });
    confere("Atualizar mostra o número novo", true);
    confere("Atualizar releu todas as tabelas", banco.pedidos.length - antes >= NOMES_TECNICOS.length - 1, `${banco.pedidos.length - antes} pedidos`);

    antes = banco.pedidos.length;
    await pagina.getByRole("link", { name: "Salas" }).hover();
    await dormir(1200);
    confere("passar o dedo no link não lê o banco antes da hora", banco.pedidos.length === antes, `${banco.pedidos.length - antes} pedidos`);
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.waitForURL(BASE + "/salas");
    await pagina.locator("[data-sala]").first().waitFor();
    confere("Salas mostra as seis salas do banco", (await pagina.locator("[data-sala]").count()) === 6 && (await pagina.locator("body").innerText()).includes("Evoluze a empresa"));
    await pagina.screenshot({ path: path.join(CAPTURAS, "4-salas-celular.png"), fullPage: true });

    tabelas[primeira].linhas += 1000;
    antes = banco.pedidos.length;
    await pagina.getByRole("link", { name: "Cérebro" }).click();
    await pagina.waitForURL(BASE + "/");
    await pagina.waitForFunction((esperado) => [...document.querySelectorAll("[data-total-geral]")].some((e) => e.textContent?.includes(esperado)), comPontos(totalEsperado()), { timeout: 15_000 });
    confere("voltar ao Cérebro lê de novo e mostra o número novo", banco.pedidos.length - antes >= NOMES_TECNICOS.length - 1, `${banco.pedidos.length - antes} pedidos`);

    // Voltar/Avançar do navegador mostram a tela guardada sem pedir nada ao servidor.
    // A própria tela percebe que reapareceu com uma leitura antiga e lê de novo.
    const POR_LEITURA = NOMES_TECNICOS.length; // 48 tabelas com 1 consulta + a grande com 2 = 50; a de salas fica de fora
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.waitForURL(BASE + "/salas");
    await pagina.locator("[data-sala]").first().waitFor();
    await dormir(11_000);
    tabelas[primeira].linhas += 1000;
    antes = banco.pedidos.length;
    await pagina.goBack();
    await pagina.waitForURL(BASE + "/");
    await pagina.waitForFunction((esperado) => [...document.querySelectorAll("[data-total-geral]")].some((e) => e.textContent?.includes(esperado)), comPontos(totalEsperado()), { timeout: 15_000 });
    await dormir(2500);
    confere("o botão Voltar do navegador também lê de novo", banco.pedidos.length - antes >= POR_LEITURA, `${banco.pedidos.length - antes} pedidos`);
    confere("e lê uma vez só", banco.pedidos.length - antes === POR_LEITURA, `${banco.pedidos.length - antes} pedidos`);

    // Pelo link, depois de um tempo parado: uma leitura só, sem dobrar.
    await pagina.getByRole("link", { name: "Salas" }).click();
    await pagina.waitForURL(BASE + "/salas");
    await dormir(11_000);
    tabelas[primeira].linhas += 1000;
    antes = banco.pedidos.length;
    await pagina.getByRole("link", { name: "Cérebro" }).click();
    await pagina.waitForURL(BASE + "/");
    await pagina.waitForFunction((esperado) => [...document.querySelectorAll("[data-total-geral]")].some((e) => e.textContent?.includes(esperado)), comPontos(totalEsperado()), { timeout: 15_000 });
    await dormir(2500);
    const pelaVolta = banco.pedidos.length - antes;
    confere("pelo link, depois de um tempo parado, lê de novo", pelaVolta >= POR_LEITURA, `${pelaVolta} pedidos`);
    console.log(`  (informativo: ${pelaVolta} consultas nessa volta; uma leitura completa são ${POR_LEITURA})`);

    tabelas[primeira].linhas += 1000;
    await pagina.reload();
    await pagina.waitForFunction((esperado) => document.querySelector("[data-total-geral]")?.textContent?.includes(esperado), comPontos(totalEsperado()), { timeout: 15_000 });
    confere("recarregar a página lê de novo", true);

    console.log("\n7. Computador");
    await pagina.setViewportSize({ width: 1440, height: 900 });
    await pagina.reload();
    await pagina.locator("[data-total-geral]").first().waitFor();
    await pagina.locator(".rede.pronta").waitFor();
    await dormir(500);
    await pagina.screenshot({ path: path.join(CAPTURAS, "5-cerebro-computador.png"), fullPage: true });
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
    const ultima = config.areas[config.areas.length - 2];
    await pagina.locator(".res-area").nth(config.areas.length - 2).click();
    await pagina.locator(`[data-tabela="${ultima.id}:0"]`).first().waitFor();
    confere("a lista da visão geral abre o painel da área", (await pagina.locator(`[data-area="${ultima.id}"]`).first().getAttribute("aria-expanded")) === "true" && (await pagina.locator(".pn-titulo").innerText()).trim() === ultima.nome);
    await pagina.locator(`[data-tabela="${ultima.id}:0"]`).first().hover();
    confere("apontar uma tabela acende a ponta dela na rede", (await pagina.locator(".ponta.apontada").count()) === 1);
    await dormir(400);
    await pagina.screenshot({ path: path.join(CAPTURAS, "5b-cerebro-computador-painel.png"), fullPage: true });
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

    console.log("\n7b. Sessão que acaba com a aba aberta");
    const cookiesDaSessao = await contexto.cookies();
    await contexto.clearCookies();
    await pagina.getByRole("button", { name: /Atualizar/ }).click();
    await pagina.waitForURL(BASE + "/entrar", { timeout: 15_000 });
    // A tela de entrada recarrega a página inteira quando chega por cima de outra; espera essa recarga acabar.
    await pagina.waitForFunction(() => performance.getEntriesByType("navigation")[0]?.name.endsWith("/entrar"), null, { timeout: 15_000 });
    await pagina.getByLabel("Senha", { exact: true }).waitFor();
    confere("sem sessão, Atualizar leva à tela de entrada", new URL(pagina.url()).pathname === "/entrar");
    confere("e a tela que estava em uso não fica guardada na página", (await pagina.locator("[data-total-geral]").count()) === 0 && (await pagina.locator("[data-area]").count()) === 0);
    await contexto.addCookies(cookiesDaSessao);
    await pagina.goto(BASE + "/");
    await pagina.locator("[data-total-geral]").first().waitFor();

    console.log("\n8. Sair");
    await pagina.getByRole("button", { name: "Sair" }).click();
    await pagina.waitForURL(BASE + "/entrar");
    // Sair termina com uma recarga completa da tela de entrada; espera essa recarga acabar.
    await pagina.waitForFunction(() => performance.getEntriesByType("navigation")[0]?.name.endsWith("/entrar"), null, { timeout: 15_000 });
    await pagina.getByLabel("Senha", { exact: true }).waitFor();
    const depoisDeSair = (await contexto.cookies()).map((c) => c.name);
    confere("sair apaga o cookie de sessão; fica só a marca de aparelho conhecido", depoisDeSair.join(",") === "ev_aparelho", depoisDeSair.join(","));
    confere("sair recarrega a página inteira, sem sobra da tela anterior na memória", (await pagina.locator("[data-total-geral]").count()) === 0);
    await pagina.goto(BASE + "/");
    confere("depois de sair, a página inicial volta para a entrada", new URL(pagina.url()).pathname === "/entrar");
    const comTokenAntigo = await semSeguir("/", { headers: { cookie: `ev_sessao=${sessao.value}` } });
    console.log(`  (informativo: o token antigo ainda ${comTokenAntigo.status === 200 ? "vale" : "não vale"} até vencer, porque a sessão não fica guardada no servidor)`);
    await contexto.close();

    console.log("\n9. O que o banco recebeu");
    confere("nenhum pedido de escrita", banco.escritas().length === 0, JSON.stringify(banco.escritas().slice(0, 2)));
    confere("só GET e HEAD", banco.pedidos.every((p) => p.metodo === "GET" || p.metodo === "HEAD"));
    confere("toda consulta levou a chave no cabeçalho apikey", banco.pedidos.every((p) => p.apikey === CHAVE_SECRETA_NOVA));
    const foraDaLista = [...new Set(banco.pedidos.map((p) => p.tabela))].filter((t) => !NOMES_TECNICOS.includes(t));
    confere("só tabelas do arquivo de áreas e a de salas", foraDaLista.length === 0, foraDaLista.join(","));
    confere("nenhuma consulta pediu todas as colunas com corpo", banco.pedidos.every((p) => p.metodo === "HEAD" || p.consulta.select !== "*"));

    // =====================================================================
    console.log("\n10. Com HTTPS: cookie de prefixo __Host-");
    const pasta = mkdtempSync(path.join(tmpdir(), "escritorio-tls-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", path.join(pasta, "k.pem"), "-out", path.join(pasta, "c.pem")], { stdio: "ignore" });
    const tls = https.createServer({ key: readFileSync(path.join(pasta, "k.pem")), cert: readFileSync(path.join(pasta, "c.pem")) }, (req, res) => {
      const repasse = http.request({ host: "127.0.0.1", port: PORTA, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https" } }, (resposta) => {
        res.writeHead(resposta.statusCode ?? 502, resposta.headers);
        resposta.pipe(res);
      });
      repasse.on("error", () => res.writeHead(502).end());
      req.pipe(repasse);
    });
    await new Promise((pronto) => tls.listen(PORTA_TLS, "127.0.0.1", pronto));
    try {
      const BASE_TLS = `https://127.0.0.1:${PORTA_TLS}`;
      const contextoTls = await navegador.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
      const paginaTls = await contextoTls.newPage();
      await paginaTls.goto(BASE_TLS + "/");
      await paginaTls.getByLabel("Senha", { exact: true }).fill(SENHA);
      await paginaTls.getByRole("button", { name: "Entrar", exact: true }).click();
      await paginaTls.waitForURL(BASE_TLS + "/");
      await paginaTls.locator("[data-total-geral]").first().waitFor();
      const cookiesTls = await contextoTls.cookies();
      const seguro = cookiesTls.find((c) => c.name === "__Host-ev_sessao");
      const marcaSegura = cookiesTls.find((c) => c.name === "__Host-ev_aparelho");
      confere("o cookie com HTTPS chama __Host-ev_sessao e é Secure e httpOnly", seguro?.secure === true && seguro?.httpOnly === true && cookiesTls.length === 2, cookiesTls.map((c) => `${c.name}:${c.secure}`).join(","));
      confere("a marca de aparelho com HTTPS chama __Host-ev_aparelho e é Secure e httpOnly", marcaSegura?.secure === true && marcaSegura?.httpOnly === true);
      await paginaTls.getByRole("button", { name: "Sair" }).click();
      await paginaTls.waitForURL(BASE_TLS + "/entrar");
      const depoisDeSairTls = (await contextoTls.cookies()).map((c) => c.name).join(",");
      confere("sair apaga também o cookie de sessão __Host-", depoisDeSairTls === "__Host-ev_aparelho", depoisDeSairTls);
      await contextoTls.close();
    } finally {
      await new Promise((pronto) => tls.close(pronto));
    }

    // =====================================================================
    console.log("\n11. Freio de tentativas");
    {
      const contextoFreio = await navegador.newContext();
      const paginaFreio = await contextoFreio.newPage();
      await paginaFreio.goto(BASE + "/entrar");
      // Envia uma senha e espera a resposta do servidor e o formulário voltar a ficar livre.
      const tentar = async (senha) => {
        await paginaFreio.getByLabel("Senha", { exact: true }).fill(senha);
        await Promise.all([
          paginaFreio.waitForResponse((r) => r.request().method() === "POST"),
          paginaFreio.getByRole("button", { name: "Entrar", exact: true }).click(),
        ]);
        await paginaFreio.getByRole("button", { name: "Entrar", exact: true }).and(paginaFreio.locator(":enabled")).waitFor();
        return (await paginaFreio.locator('[role="alert"]').allInnerTexts()).join(" ");
      };
      const mensagens = [];
      for (let i = 0; i < 6; i++) mensagens.push(await tentar(`tentativa errada numero ${i}`));
      confere("as cinco primeiras recebem 'Senha incorreta'", mensagens.slice(0, 5).every((m) => m.includes("Senha incorreta")), mensagens.join(" | "));
      confere("depois de cinco erros, pede para esperar", (mensagens[5] ?? "").includes("Muitas tentativas"), mensagens[5]);
      const comSenhaCerta = await tentar(SENHA);
      confere("durante a espera nem a senha certa entra", comSenhaCerta.includes("Muitas tentativas") && new URL(paginaFreio.url()).pathname === "/entrar" && (await contextoFreio.cookies()).length === 0, comSenhaCerta);
      await contextoFreio.close();
    }

    // =====================================================================
    console.log("\n11b. Teto geral cheio por gente de fora: o aparelho conhecido ainda entra");
    {
      // Abre a tela de entrada vindo de um endereço (cabeçalho que a hospedagem preenche; aqui o teste escolhe).
      const abrir = async (endereco, cookiesIniciais = []) => {
        const ctx = await navegador.newContext({ extraHTTPHeaders: { "x-real-ip": endereco } });
        if (cookiesIniciais.length > 0) await ctx.addCookies(cookiesIniciais);
        const pg = await ctx.newPage();
        await pg.goto(BASE + "/entrar");
        return { ctx, pg };
      };
      // Envia a senha e devolve o aviso que voltou, ou "" se entrou.
      const enviar = async (pg, senha) => {
        await pg.getByLabel("Senha", { exact: true }).fill(senha);
        await Promise.all([pg.waitForResponse((r) => r.request().method() === "POST"), pg.getByRole("button", { name: "Entrar", exact: true }).click()]);
        await Promise.race([
          pg.waitForURL(BASE + "/", { timeout: 10_000 }).catch(() => {}),
          pg.getByRole("button", { name: "Entrar", exact: true }).and(pg.locator(":enabled")).waitFor({ timeout: 10_000 }).catch(() => {}),
        ]);
        if (new URL(pg.url()).pathname === "/") return "";
        return (await pg.locator('[role="alert"]').allInnerTexts()).join(" ");
      };

      // Gente de fora, um endereço por tentativa, até o teto geral encher.
      const deFora = await abrir("10.9.0.0");
      const avisos = [];
      for (let i = 0; i < 24 && !(avisos.at(-1) ?? "").includes("um minuto"); i++) {
        await deFora.pg.setExtraHTTPHeaders({ "x-real-ip": `10.9.0.${i}` });
        avisos.push(await enviar(deFora.pg, `senha errada de fora ${i}`));
      }
      const incorretas = avisos.filter((a) => a.includes("Senha incorreta")).length;
      confere("endereços diferentes erram até o teto geral encher, e aí todos esperam um minuto", (avisos.at(-1) ?? "").includes("Aguarde um minuto") && incorretas === avisos.length - 1 && incorretas >= 5 && incorretas <= 20, `${incorretas} incorretas, último: ${avisos.at(-1)}`);
      await deFora.ctx.close();

      const novo = await abrir("10.9.1.1");
      const avisoDoNovo = await enviar(novo.pg, SENHA);
      confere("navegador desconhecido, de endereço limpo e com a senha certa, espera junto", avisoDoNovo.includes("Aguarde um minuto") && (await novo.ctx.cookies()).length === 0, avisoDoNovo || "entrou");
      await novo.ctx.close();

      const conhecido = await abrir("10.9.1.2", [{ name: "ev_aparelho", value: aparelho.value, url: BASE, httpOnly: true, sameSite: "Lax" }]);
      const avisoErrado = await enviar(conhecido.pg, "senha errada no aparelho conhecido");
      confere("o aparelho conhecido não espera: a senha errada dele é conferida", avisoErrado.includes("Senha incorreta"), avisoErrado || "entrou");
      const avisoDoConhecido = await enviar(conhecido.pg, SENHA);
      const cookiesDoConhecido = (await conhecido.ctx.cookies()).map((c) => c.name).sort().join(",");
      confere("e com a senha certa ele entra", avisoDoConhecido === "" && cookiesDoConhecido === "ev_aparelho,ev_sessao", `${avisoDoConhecido} ${cookiesDoConhecido}`);
      await conhecido.ctx.close();

      const marcaFalsa = await abrir("10.9.1.3", [{ name: "ev_aparelho", value: aparelho.value.replace(/\.(.)([^.]*)$/, (_, primeiro, resto) => `.${primeiro === "A" ? "B" : "A"}${resto}`), url: BASE, httpOnly: true, sameSite: "Lax" }]);
      const avisoDaFalsa = await enviar(marcaFalsa.pg, SENHA);
      confere("marca de aparelho adulterada não vale: espera como qualquer desconhecido", avisoDaFalsa.includes("Aguarde um minuto"), avisoDaFalsa || "entrou");
      await marcaFalsa.ctx.close();
    }
  } finally {
    await site.parar();
  }

  // =====================================================================
  console.log("\n12. O que vai para o navegador de qualquer visitante (/_next/static)");
  {
    const arquivos = [];
    (function andar(pasta) {
      for (const nome of readdirSync(pasta)) {
        const caminho = path.join(pasta, nome);
        if (statSync(caminho).isDirectory()) andar(caminho);
        else if (/\.(js|css|json|html|txt|map)$/.test(nome)) arquivos.push(caminho);
      }
    })(path.join(RAIZ, ".next/static"));
    const proibidos = [...NOMES_TECNICOS.filter((t) => t.includes("_")), "rest/v1", "supabase.co", "apikey", "service_role"];
    const achados = [];
    for (const arquivo of arquivos) {
      const texto = readFileSync(arquivo, "utf8");
      for (const termo of proibidos) if (texto.includes(termo)) achados.push(`${termo} em ${path.relative(RAIZ, arquivo)}`);
    }
    confere(`nenhum nome de tabela, endereço ou chave nos ${arquivos.length} arquivos públicos`, achados.length === 0, achados.slice(0, 5).join(" | "));
    confere("sem mapas de código-fonte publicados", !arquivos.some((a) => a.endsWith(".map")));
  }
} finally {
  await navegador.close();
  await servidorBanco.fechar();
}

console.log(`\n${passou} conferências passaram, ${falhas.length} falharam. Capturas em ${CAPTURAS}`);
if (falhas.length > 0) {
  console.log("Falharam:\n  - " + falhas.join("\n  - "));
  process.exit(1);
}
