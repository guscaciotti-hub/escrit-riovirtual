import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { gerarHashSenha, ITERACOES_MINIMAS } from "@/lib/senha";
import {
  COOKIE_APARELHO_LOCAL,
  COOKIE_APARELHO_SEGURO,
  COOKIE_LOCAL,
  COOKIE_SEGURO,
  aparelhoConhecido,
  nomeDoCookieDeAparelho,
  nomeDoCookieParaGravar,
  pedidoEhHttps,
  temSessao,
} from "@/lib/sessao-ambiente";
import { DURACAO_SESSAO_S, derivarChaveSessao, emitirMarcaDeAparelho, emitirToken } from "@/lib/sessao-token";
import { config, proxy } from "@/proxy";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

const AGORA = Math.floor(Date.now() / 1000);
const BASE = "https://escritorio.exemplo";
let hash = "";
let outroHash = "";
let token = "";
let tokenVencido = "";
let tokenDeOutraSenha = "";
let tokenDeOutraChave = "";
let marca = "";
let chaveDoAmbiente: CryptoKey;

const ambiente = () => ({ SUPABASE_URL: "https://projeto-de-teste.supabase.co", SUPABASE_SERVICE_ROLE_KEY: CHAVE_SECRETA_NOVA, ESCRITORIO_SENHA_HASH: hash });

beforeAll(async () => {
  hash = await gerarHashSenha("senha de teste bem comprida 42", ITERACOES_MINIMAS);
  outroHash = await gerarHashSenha("outra senha bem comprida 4242", ITERACOES_MINIMAS);
  const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, hash);
  chaveDoAmbiente = chave;
  marca = await emitirMarcaDeAparelho(chave, AGORA);
  token = await emitirToken(chave, AGORA);
  tokenVencido = await emitirToken(chave, AGORA - DURACAO_SESSAO_S - 60);
  tokenDeOutraSenha = await emitirToken(await derivarChaveSessao(CHAVE_SECRETA_NOVA, outroHash), AGORA);
  tokenDeOutraChave = await emitirToken(await derivarChaveSessao("sb_secret_outra_chave_de_teste_0000", hash), AGORA);
});

const cookies = (mapa: Record<string, string>) => (nome: string) => mapa[nome];

describe("temSessao: a regra única de quem entra", () => {
  it("aceita um token válido em qualquer um dos dois cookies", async () => {
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: token }), AGORA)).toBe(true);
    expect(await temSessao(ambiente(), cookies({ [COOKIE_SEGURO]: token }), AGORA)).toBe(true);
  });

  it("recusa quem não traz cookie, traz lixo ou traz o token em cookie de outro nome", async () => {
    expect(await temSessao(ambiente(), cookies({}), AGORA)).toBe(false);
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: "lixo", [COOKIE_SEGURO]: "" }), AGORA)).toBe(false);
    expect(await temSessao(ambiente(), cookies({ sessao: token }), AGORA)).toBe(false);
  });

  it("recusa token vencido", async () => {
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: tokenVencido }), AGORA)).toBe(false);
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: token }), AGORA + DURACAO_SESSAO_S + 1)).toBe(false);
  });

  it("trocar a senha ou a chave do banco derruba as sessões antigas", async () => {
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: tokenDeOutraSenha }), AGORA)).toBe(false);
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: tokenDeOutraChave }), AGORA)).toBe(false);
    expect(await temSessao({ ...ambiente(), ESCRITORIO_SENHA_HASH: outroHash }, cookies({ [COOKIE_LOCAL]: token }), AGORA)).toBe(false);
  });

  it("sem as três variáveis ninguém tem sessão, nem com token válido", async () => {
    for (const falta of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ESCRITORIO_SENHA_HASH"] as const) {
      expect(await temSessao({ ...ambiente(), [falta]: undefined }, cookies({ [COOKIE_LOCAL]: token }), AGORA), falta).toBe(false);
      expect(await temSessao({ ...ambiente(), [falta]: "" }, cookies({ [COOKIE_LOCAL]: token }), AGORA), falta).toBe(false);
    }
    expect(await temSessao({ ...ambiente(), ESCRITORIO_SENHA_HASH: "qualquer coisa" }, cookies({ [COOKIE_LOCAL]: token }), AGORA)).toBe(false);
  });

  it("a marca de aparelho conhecido, sozinha, não abre nada", async () => {
    expect(await temSessao(ambiente(), cookies({ [COOKIE_APARELHO_LOCAL]: marca, [COOKIE_APARELHO_SEGURO]: marca }), AGORA)).toBe(false);
    // Nem colocada à mão no lugar do cookie de sessão.
    expect(await temSessao(ambiente(), cookies({ [COOKIE_LOCAL]: marca, [COOKIE_SEGURO]: marca }), AGORA)).toBe(false);
  });

  it("reconhece o aparelho pela marca, nos dois nomes de cookie, e só por ela", async () => {
    const id = marca.split(".")[2];
    expect(await aparelhoConhecido(chaveDoAmbiente, cookies({ [COOKIE_APARELHO_LOCAL]: marca }), AGORA)).toBe(id);
    expect(await aparelhoConhecido(chaveDoAmbiente, cookies({ [COOKIE_APARELHO_SEGURO]: marca }), AGORA)).toBe(id);
    expect(await aparelhoConhecido(chaveDoAmbiente, cookies({}), AGORA)).toBeNull();
    expect(await aparelhoConhecido(chaveDoAmbiente, cookies({ [COOKIE_APARELHO_LOCAL]: "lixo" }), AGORA)).toBeNull();
    // Uma sessão válida não faz o navegador contar como aparelho conhecido.
    expect(await aparelhoConhecido(chaveDoAmbiente, cookies({ [COOKIE_APARELHO_LOCAL]: token, [COOKIE_LOCAL]: token }), AGORA)).toBeNull();
    // Marca feita com a senha antiga deixa de valer quando a senha muda.
    const chaveNova = await derivarChaveSessao(CHAVE_SECRETA_NOVA, outroHash);
    expect(await aparelhoConhecido(chaveNova, cookies({ [COOKIE_APARELHO_LOCAL]: marca }), AGORA)).toBeNull();
    expect(nomeDoCookieDeAparelho(true)).toBe(COOKIE_APARELHO_SEGURO);
    expect(nomeDoCookieDeAparelho(false)).toBe(COOKIE_APARELHO_LOCAL);
  });

  it("grava o cookie de prefixo __Host- só quando o pedido chegou por https", () => {
    expect(nomeDoCookieParaGravar(true)).toBe(COOKIE_SEGURO);
    expect(nomeDoCookieParaGravar(false)).toBe(COOKIE_LOCAL);
    expect(pedidoEhHttps("https")).toBe(true);
    expect(pedidoEhHttps("HTTPS, http")).toBe(true);
    expect(pedidoEhHttps("http")).toBe(false);
    expect(pedidoEhHttps("http, https")).toBe(false);
    expect(pedidoEhHttps(null)).toBe(false);
  });
});

describe("proxy: a portaria", () => {
  const guardado = { ...process.env };
  beforeEach(() => Object.assign(process.env, ambiente()));
  afterEach(() => {
    for (const nome of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ESCRITORIO_SENHA_HASH"]) {
      if (guardado[nome] === undefined) delete process.env[nome];
      else process.env[nome] = guardado[nome];
    }
  });

  const pedir = (caminho: string, opcoes: { metodo?: string; cookie?: string } = {}) =>
    proxy(new NextRequest(BASE + caminho, { method: opcoes.metodo ?? "GET", headers: opcoes.cookie ? { cookie: opcoes.cookie } : undefined }));
  const passou = (r: Response) => r.headers.get("x-middleware-next") === "1";
  const destino = (r: Response) => (r.status === 307 ? new URL(r.headers.get("location") ?? "", BASE).pathname : null);
  const comSessao = () => `${COOKIE_SEGURO}=${token}`;

  it("sem sessão, toda leitura vai para a entrada", async () => {
    for (const caminho of ["/", "/salas", "/qualquer/coisa", "/salas.rsc", "/_next/image?url=%2Ficon.svg&w=64&q=75", "/_next/data/x.json", "/favicon.ico", "/apple-icon.png/x", "/icones/outro.png", "/api/qualquer"]) {
      const r = await pedir(caminho);
      expect(destino(r), caminho).toBe("/entrar");
      expect(passou(r), caminho).toBe(false);
    }
    expect(destino(await pedir("/", { metodo: "HEAD" }))).toBe("/entrar");
  });

  it("sem sessão, envio de dados é recusado sem redirecionar", async () => {
    for (const metodo of ["POST", "PUT", "PATCH", "DELETE"]) {
      const r = await pedir("/salas", { metodo });
      expect(r.status, metodo).toBe(401);
      expect(await r.text(), metodo).toBe("");
    }
  });

  it("sem sessão, passam só a tela de entrada (para ver e para enviar a senha) e o ícone", async () => {
    expect(passou(await pedir("/entrar"))).toBe(true);
    expect(passou(await pedir("/entrar", { metodo: "POST" }))).toBe(true);
    expect(passou(await pedir("/icon.svg"))).toBe(true);
    // o que o celular busca para instalar o app (nada disso tem dado do banco)
    for (const arquivo of ["/manifest.webmanifest", "/sw.js", "/apple-icon.png", "/icones/icone-192.png", "/icones/icone-512.png"]) expect(passou(await pedir(arquivo)), arquivo).toBe(true);
    expect(destino(await pedir("/entrar/outra"))).toBe("/entrar");
    expect(destino(await pedir("/icon.svg/x"))).toBe("/entrar");
  });

  it("com sessão, as páginas abrem e a tela de entrada manda para o início", async () => {
    expect(passou(await pedir("/", { cookie: comSessao() }))).toBe(true);
    expect(passou(await pedir("/salas", { cookie: comSessao() }))).toBe(true);
    expect(passou(await pedir("/salas", { metodo: "POST", cookie: comSessao() }))).toBe(true);
    expect(destino(await pedir("/entrar", { cookie: comSessao() }))).toBe("/");
    expect(passou(await pedir("/entrar", { metodo: "POST", cookie: comSessao() }))).toBe(true);
  });

  it("com sessão, HEAD é respondido na portaria, sem montar a página nem ler o banco", async () => {
    for (const caminho of ["/", "/salas", "/?_rsc=abc"]) {
      const r = await pedir(caminho, { metodo: "HEAD", cookie: comSessao() });
      expect(r.status, caminho).toBe(204);
      expect(passou(r), caminho).toBe(false);
    }
  });

  it("cookie com lixo, vencido, de outra senha ou só com a marca de aparelho não abre nada", async () => {
    expect(destino(await pedir("/", { cookie: `${COOKIE_APARELHO_LOCAL}=${marca}; ${COOKIE_APARELHO_SEGURO}=${marca}` }))).toBe("/entrar");
    for (const valor of ["lixo", tokenVencido, tokenDeOutraSenha, tokenDeOutraChave, marca]) {
      expect(destino(await pedir("/", { cookie: `${COOKIE_LOCAL}=${valor}; ${COOKIE_SEGURO}=${valor}` }))).toBe("/entrar");
    }
  });

  it("sem configuração o escritório fica fechado, mesmo para quem tem cookie válido", async () => {
    delete process.env.ESCRITORIO_SENHA_HASH;
    expect(destino(await pedir("/", { cookie: comSessao() }))).toBe("/entrar");
    expect(passou(await pedir("/entrar", { cookie: comSessao() }))).toBe(true);
    process.env.ESCRITORIO_SENHA_HASH = hash;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(destino(await pedir("/salas", { cookie: comSessao() }))).toBe("/entrar");
  });

  it("o filtro de endereços só deixa de fora os arquivos de /_next/static/", () => {
    expect(config.matcher).toEqual(["/((?!_next/static/).*)"]);
    const filtro = new RegExp(`^${config.matcher[0]}$`);
    for (const fora of ["/_next/static/chunks/a.js", "/_next/static/media/fonte.woff2"]) expect(filtro.test(fora), fora).toBe(false);
    for (const dentro of ["/", "/salas", "/entrar", "/_next/image", "/_next/data/x.json", "/_next/static", "/_next/staticx/a.js", "/x/_next/static/a.js", "/icon.svg"]) {
      expect(filtro.test(dentro), dentro).toBe(true);
    }
  });
});
