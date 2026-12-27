// A entrada em detalhe: cookies com HTTPS e o freio de tentativas de senha.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { SENHA, captura, comSitePronto, entrar, esperarRecargaNaEntrada } from "./apoio.mjs";

export const entrada = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async ({ BASE }) => {
    await comHttps({ navegador, placar, porta });

    // A marca de aparelho conhecido, como sobra num navegador que já entrou uma vez.
    const contexto = await navegador.newContext();
    await entrar(await contexto.newPage(), BASE);
    const marca = (await contexto.cookies()).find((c) => c.name === "ev_aparelho")?.value ?? "";
    await contexto.close();

    await errarDuasVezes({ navegador, placar, BASE });
    await paginaDeVersaoAntiga({ navegador, placar, BASE });
    await freioPorEndereco({ navegador, placar, BASE });
    await freioGeral({ navegador, placar, BASE, marca });
  });

async function comHttps({ navegador, placar, porta }) {
  const { confere } = placar;
  placar.secao("1. Com HTTPS: cookies de prefixo __Host-");
  // Uma ponte com certificado de teste na frente do site, como faz a hospedagem.
  const pasta = mkdtempSync(path.join(tmpdir(), "escritorio-tls-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", path.join(pasta, "k.pem"), "-out", path.join(pasta, "c.pem")], { stdio: "ignore" });
  const tls = https.createServer({ key: readFileSync(path.join(pasta, "k.pem")), cert: readFileSync(path.join(pasta, "c.pem")) }, (req, res) => {
    const repasse = http.request({ host: "127.0.0.1", port: porta, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https" } }, (resposta) => {
      res.writeHead(resposta.statusCode ?? 502, resposta.headers);
      resposta.pipe(res);
    });
    repasse.on("error", () => res.writeHead(502).end());
    req.pipe(repasse);
  });
  await new Promise((pronto) => tls.listen(porta + 1, "127.0.0.1", pronto));
  try {
    const BASE_TLS = `https://127.0.0.1:${porta + 1}`;
    const contexto = await navegador.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
    const pagina = await contexto.newPage();
    await pagina.goto(BASE_TLS + "/");
    await pagina.getByLabel("Senha", { exact: true }).fill(SENHA);
    await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
    await pagina.waitForURL(BASE_TLS + "/");
    await pagina.locator("[data-total-geral]").first().waitFor();
    const cookies = await contexto.cookies();
    const sessao = cookies.find((c) => c.name === "__Host-ev_sessao");
    const marca = cookies.find((c) => c.name === "__Host-ev_aparelho");
    confere("o cookie com HTTPS chama __Host-ev_sessao e é Secure e httpOnly", sessao?.secure === true && sessao?.httpOnly === true && cookies.length === 2, cookies.map((c) => `${c.name}:${c.secure}`).join(","));
    confere("a marca de aparelho com HTTPS chama __Host-ev_aparelho e é Secure e httpOnly", marca?.secure === true && marca?.httpOnly === true);
    await pagina.getByRole("button", { name: "Sair" }).click();
    await pagina.waitForURL(BASE_TLS + "/entrar");
    const depoisDeSair = (await contexto.cookies()).map((c) => c.name).join(",");
    confere("sair apaga também o cookie de sessão __Host-", depoisDeSair === "__Host-ev_aparelho", depoisDeSair);
    await contexto.close();
  } finally {
    tls.closeAllConnections();
    await new Promise((pronto) => tls.close(pronto));
  }
}

/** Abre a tela de entrada vindo de um endereço (cabeçalho que a hospedagem preenche; aqui o teste escolhe). */
async function abrir(navegador, BASE, endereco, marca) {
  const contexto = await navegador.newContext({ extraHTTPHeaders: { "x-real-ip": endereco } });
  if (marca) await contexto.addCookies([{ name: "ev_aparelho", value: marca, url: BASE, httpOnly: true, sameSite: "Lax" }]);
  const pagina = await contexto.newPage();
  await pagina.goto(BASE + "/entrar");
  return { contexto, pagina };
}

/** Envia uma senha, espera a resposta e devolve o aviso que voltou, ou "" se entrou. */
async function enviar(pagina, BASE, senha) {
  const botao = pagina.getByRole("button", { name: "Entrar", exact: true });
  await pagina.getByLabel("Senha", { exact: true }).fill(senha);
  await Promise.all([pagina.waitForResponse((r) => r.request().method() === "POST"), botao.click()]);
  await Promise.race([
    pagina.waitForURL(BASE + "/", { timeout: 10_000 }).catch(() => {}),
    botao.and(pagina.locator(":enabled")).waitFor({ timeout: 10_000 }).catch(() => {}),
  ]);
  if (new URL(pagina.url()).pathname === "/") return "";
  return (await pagina.locator('[role="alert"]').allInnerTexts()).join(" ");
}

async function errarDuasVezes({ navegador, placar, BASE }) {
  placar.secao("2. Errar duas vezes seguidas: cada erro é um aviso novo");
  const { contexto, pagina } = await abrir(navegador, BASE, "10.7.0.1");
  await pagina.evaluate(() => {
    window.avisosNovos = 0;
    new MutationObserver((mudancas) => {
      if (mudancas.some((m) => m.addedNodes.length > 0)) window.avisosNovos++;
    }).observe(document.querySelector('[role="alert"]'), { childList: true, subtree: true });
  });
  for (const vez of ["primeira", "segunda"]) {
    await pagina.evaluate(() => (window.avisosNovos = 0));
    const aviso = await enviar(pagina, BASE, `senha errada na ${vez} vez`);
    const cursorNoCampo = await pagina.waitForFunction(() => document.activeElement?.getAttribute("name") === "senha", null, { timeout: 3000 }).then(() => true, () => false);
    const novos = await pagina.evaluate(() => window.avisosNovos);
    placar.confere(`na ${vez} vez, o aviso entra de novo e o cursor volta para o campo`, aviso.includes("Senha incorreta") && novos === 1 && cursorNoCampo, `${aviso} | ${novos} avisos novos | cursor no campo: ${cursorNoCampo}`);
  }
  await contexto.close();
}

/** A tela de entrada ficou aberta enquanto o escritório era publicado de novo: o servidor não reconhece mais o envio dela. */
async function paginaDeVersaoAntiga({ navegador, placar, BASE }) {
  placar.secao("3. Tela de entrada aberta desde antes de uma publicação");
  const { contexto, pagina } = await abrir(navegador, BASE, "10.7.0.2");
  await pagina.route(BASE + "/entrar", (rota) => (rota.request().method() === "POST" ? rota.continue({ headers: { ...rota.request().headers(), "next-action": "0".repeat(42) } }) : rota.continue()));
  await pagina.getByLabel("Senha", { exact: true }).fill(SENHA);
  await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
  const recarregar = pagina.getByRole("button", { name: "Recarregar" });
  await recarregar.waitFor();
  placar.confere("a tela explica em português e oferece recarregar", (await pagina.locator('[role="alert"]').allInnerTexts()).join(" ").includes("Não deu para continuar"));
  await pagina.screenshot({ path: captura("2b-entrada-de-versao-antiga") });
  await pagina.unroute(BASE + "/entrar");
  await recarregar.click();
  await pagina.getByLabel("Senha", { exact: true }).waitFor();
  placar.confere("recarregada, a entrada funciona", (await enviar(pagina, BASE, SENHA)) === "");

  const temSessao = async () => (await contexto.cookies()).some((c) => c.name === "ev_sessao");
  await pagina.locator("[data-total-geral]").first().waitFor();
  const comSessao = { cookie: (await contexto.cookies()).map((c) => `${c.name}=${c.value}`).join("; ") };
  const pedir = (method, headers = {}) => fetch(BASE + "/sair", { method, headers, redirect: "manual" });
  placar.confere("o endereço da saída recusa quem não entrou", (await pedir("POST")).status === 401 && (await pedir("GET")).status === 307);
  const soVisita = await pedir("GET", comSessao);
  placar.confere("visitar o endereço não encerra a sessão: só o envio encerra", soVisita.status === 405 && soVisita.headers.getSetCookie().length === 0, `${soVisita.status} ${soVisita.headers.getSetCookie()}`);
  await pagina.route(BASE + "/", (rota) => (rota.request().method() === "POST" ? rota.continue({ headers: { ...rota.request().headers(), "next-action": "0".repeat(42) } }) : rota.continue()));
  await pagina.getByRole("button", { name: "Sair" }).click();
  await esperarRecargaNaEntrada(pagina);
  placar.confere("Sair funciona mesmo numa página de antes da publicação", !(await temSessao()));
  await contexto.close();
}

async function freioPorEndereco({ navegador, placar, BASE }) {
  const { confere } = placar;
  placar.secao("4. Freio de tentativas por endereço");
  const { contexto, pagina } = await abrir(navegador, BASE, "10.8.0.1");
  const avisos = [];
  for (let i = 0; i < 6; i++) avisos.push(await enviar(pagina, BASE, `tentativa errada numero ${i}`));
  confere("as cinco primeiras recebem 'Senha incorreta'", avisos.slice(0, 5).every((a) => a.includes("Senha incorreta")), avisos.join(" | "));
  confere("depois de cinco erros, pede para esperar", (avisos[5] ?? "").includes("Aguarde 15 minutos"), avisos[5]);
  const comSenhaCerta = await enviar(pagina, BASE, SENHA);
  confere("durante a espera nem a senha certa entra", comSenhaCerta.includes("Aguarde 15 minutos") && new URL(pagina.url()).pathname === "/entrar" && (await contexto.cookies()).length === 0, comSenhaCerta || "entrou");
  await contexto.close();
}

async function freioGeral({ navegador, placar, BASE, marca }) {
  const { confere } = placar;
  placar.secao("5. Teto geral cheio por gente de fora: o aparelho conhecido ainda entra");
  // Gente de fora, um endereço por tentativa, até o teto geral encher.
  const deFora = await abrir(navegador, BASE, "10.9.0.0");
  const avisos = [];
  for (let i = 0; i < 24 && !(avisos.at(-1) ?? "").includes("um minuto"); i++) {
    await deFora.pagina.setExtraHTTPHeaders({ "x-real-ip": `10.9.0.${i}` });
    avisos.push(await enviar(deFora.pagina, BASE, `senha errada de fora ${i}`));
  }
  const incorretas = avisos.filter((a) => a.includes("Senha incorreta")).length;
  confere("endereços diferentes erram até o teto geral encher, e aí todos esperam um minuto", (avisos.at(-1) ?? "").includes("Aguarde um minuto") && incorretas === avisos.length - 1 && incorretas >= 5 && incorretas <= 20, `${incorretas} incorretas, último: ${avisos.at(-1)}`);
  await deFora.contexto.close();

  const novo = await abrir(navegador, BASE, "10.9.1.1");
  const avisoDoNovo = await enviar(novo.pagina, BASE, SENHA);
  confere("navegador desconhecido, de endereço limpo e com a senha certa, espera junto", avisoDoNovo.includes("Aguarde um minuto") && (await novo.contexto.cookies()).length === 0, avisoDoNovo || "entrou");
  await novo.contexto.close();

  const conhecido = await abrir(navegador, BASE, "10.9.1.2", marca);
  const avisoErrado = await enviar(conhecido.pagina, BASE, "senha errada no aparelho conhecido");
  confere("o aparelho conhecido não espera: a senha errada dele é conferida", avisoErrado.includes("Senha incorreta"), avisoErrado || "entrou");
  const avisoDoConhecido = await enviar(conhecido.pagina, BASE, SENHA);
  const cookiesDoConhecido = (await conhecido.contexto.cookies()).map((c) => c.name).sort().join(",");
  confere("e com a senha certa ele entra", avisoDoConhecido === "" && cookiesDoConhecido === "ev_aparelho,ev_sessao", `${avisoDoConhecido} ${cookiesDoConhecido}`);
  await conhecido.contexto.close();

  // Troca a primeira letra da assinatura. (A última guarda bits que não contam, e trocá-la poderia não mudar nada.)
  const adulterada = marca.replace(/\.(.)([^.]*)$/, (_, primeira, resto) => `.${primeira === "A" ? "B" : "A"}${resto}`);
  const falsa = await abrir(navegador, BASE, "10.9.1.3", adulterada);
  const avisoDaFalsa = await enviar(falsa.pagina, BASE, SENHA);
  confere("marca de aparelho adulterada não vale: espera como qualquer desconhecido", adulterada !== marca && avisoDaFalsa.includes("Aguarde um minuto"), avisoDaFalsa || "entrou");
  await falsa.contexto.close();
}
