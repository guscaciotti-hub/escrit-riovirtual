/**
 * Token de sessão: um texto assinado que vai no cookie.
 *
 *   v1.<validade em segundos Unix>.<aleatório>.<assinatura HMAC-SHA256>
 *
 * Não guarda dado nenhum: só prova que foi emitido por este servidor e até
 * quando vale. A chave de assinatura não é mais uma variável para configurar:
 * ela é derivada da chave do Supabase e do hash da senha, que só o dono define.
 * Trocar a senha ou a chave do Supabase invalida todas as sessões abertas.
 *
 * O mesmo formato, com o rótulo "a1", serve de marca de aparelho conhecido:
 * um segundo cookie, gravado quando a senha certa entra, que só muda o freio
 * de tentativas da tela de entrada. O rótulo faz parte do texto assinado,
 * então a marca nunca passa por sessão, nem a sessão por marca.
 *
 * Só WebCrypto, para servir tanto ao proxy quanto às páginas.
 */
import { deBase64Url, paraBase64Url } from "./base64url.ts";

const VERSAO = "v1";
const VERSAO_APARELHO = "a1";
const ROTULO_DERIVACAO = "escritorio-sessao-v1:";
const BYTES_ALEATORIO = 16;
const BYTES_ASSINATURA = 32;
const FOLGA_RELOGIO_S = 60;

/** 1 ano: o escritório fica aberto no aparelho até alguém tocar em Sair. */
export const DURACAO_SESSAO_S = 60 * 60 * 24 * 365;
/** 365 dias. */
export const DURACAO_APARELHO_S = 60 * 60 * 24 * 365;

const HMAC = { name: "HMAC", hash: "SHA-256" } as const;

function utf8(texto: string): Uint8Array<ArrayBuffer> {
  const codificado = new TextEncoder().encode(texto);
  const bytes = new Uint8Array(codificado.length);
  bytes.set(codificado);
  return bytes;
}

/** Deriva a chave de assinatura dos dois segredos do ambiente. */
export async function derivarChaveSessao(chaveSupabase: string, senhaHashTexto: string): Promise<CryptoKey> {
  if (!chaveSupabase || !senhaHashTexto) throw new Error("Faltam os segredos para derivar a chave de sessão.");
  const base = await crypto.subtle.importKey("raw", utf8(chaveSupabase), HMAC, false, ["sign"]);
  const material = await crypto.subtle.sign("HMAC", base, utf8(ROTULO_DERIVACAO + senhaHashTexto));
  return crypto.subtle.importKey("raw", material, HMAC, false, ["sign", "verify"]);
}

async function emitir(versao: string, chave: CryptoKey, agoraS: number, duracaoS: number): Promise<string> {
  const validade = Math.floor(agoraS) + duracaoS;
  const aleatorio = paraBase64Url(crypto.getRandomValues(new Uint8Array(BYTES_ALEATORIO)));
  const corpo = `${versao}.${validade}.${aleatorio}`;
  const assinatura = new Uint8Array(await crypto.subtle.sign("HMAC", chave, utf8(corpo)));
  return `${corpo}.${paraBase64Url(assinatura)}`;
}

/** Devolve a parte aleatória do token se ele tem o rótulo e o formato certos, não venceu e a assinatura confere. */
async function conferir(
  versaoEsperada: string,
  duracaoMaximaS: number,
  chave: CryptoKey,
  token: string | null | undefined,
  agoraS: number,
): Promise<string | null> {
  if (typeof token !== "string" || token.length > 200) return null;
  const partes = token.split(".");
  if (partes.length !== 4) return null;
  const [versao, textoValidade, aleatorio, textoAssinatura] = partes as [string, string, string, string];
  if (versao !== versaoEsperada) return null;
  if (!/^[1-9]\d{9,10}$/.test(textoValidade)) return null;
  const validade = Number(textoValidade);
  if (validade <= agoraS) return null;
  // Nenhum token legítimo vale além da duração normal: recusa validade absurda.
  if (validade > agoraS + duracaoMaximaS + FOLGA_RELOGIO_S) return null;
  const bytesAleatorio = deBase64Url(aleatorio);
  const assinatura = deBase64Url(textoAssinatura);
  if (!bytesAleatorio || bytesAleatorio.length !== BYTES_ALEATORIO) return null;
  if (!assinatura || assinatura.length !== BYTES_ASSINATURA) return null;
  const confere = await crypto.subtle.verify("HMAC", chave, assinatura, utf8(`${versao}.${textoValidade}.${aleatorio}`));
  return confere ? aleatorio : null;
}

/** Emite um token de sessão válido por `duracaoS` segundos a partir de `agoraS`. */
export function emitirToken(chave: CryptoKey, agoraS: number, duracaoS: number = DURACAO_SESSAO_S): Promise<string> {
  return emitir(VERSAO, chave, agoraS, duracaoS);
}

/** true só se o token de sessão tem o formato certo, não venceu e a assinatura confere. */
export async function conferirToken(chave: CryptoKey, token: string | null | undefined, agoraS: number): Promise<boolean> {
  return (await conferir(VERSAO, DURACAO_SESSAO_S, chave, token, agoraS)) !== null;
}

/** Emite a marca de aparelho conhecido, válida por 365 dias. */
export function emitirMarcaDeAparelho(chave: CryptoKey, agoraS: number): Promise<string> {
  return emitir(VERSAO_APARELHO, chave, agoraS, DURACAO_APARELHO_S);
}

/** Devolve o identificador da marca de aparelho, ou null quando ela não vale. */
export function conferirMarcaDeAparelho(chave: CryptoKey, marca: string | null | undefined, agoraS: number): Promise<string | null> {
  return conferir(VERSAO_APARELHO, DURACAO_APARELHO_S, chave, marca, agoraS);
}
