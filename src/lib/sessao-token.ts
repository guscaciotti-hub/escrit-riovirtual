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
 * Só WebCrypto, para servir tanto ao proxy quanto às páginas.
 */
import { deBase64Url, paraBase64Url } from "./base64url.ts";

const VERSAO = "v1";
const ROTULO_DERIVACAO = "escritorio-sessao-v1:";
const BYTES_ALEATORIO = 16;
const BYTES_ASSINATURA = 32;
const FOLGA_RELOGIO_S = 60;

/** 30 dias. */
export const DURACAO_SESSAO_S = 60 * 60 * 24 * 30;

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

/** Emite um token válido por `duracaoS` segundos a partir de `agoraS`. */
export async function emitirToken(chave: CryptoKey, agoraS: number, duracaoS: number = DURACAO_SESSAO_S): Promise<string> {
  const validade = Math.floor(agoraS) + duracaoS;
  const aleatorio = paraBase64Url(crypto.getRandomValues(new Uint8Array(BYTES_ALEATORIO)));
  const corpo = `${VERSAO}.${validade}.${aleatorio}`;
  const assinatura = new Uint8Array(await crypto.subtle.sign("HMAC", chave, utf8(corpo)));
  return `${corpo}.${paraBase64Url(assinatura)}`;
}

/** true só se o token tem o formato certo, não venceu e a assinatura confere. */
export async function conferirToken(chave: CryptoKey, token: string | null | undefined, agoraS: number): Promise<boolean> {
  if (typeof token !== "string" || token.length > 200) return false;
  const partes = token.split(".");
  if (partes.length !== 4) return false;
  const [versao, textoValidade, aleatorio, textoAssinatura] = partes as [string, string, string, string];
  if (versao !== VERSAO) return false;
  if (!/^[1-9]\d{9,10}$/.test(textoValidade)) return false;
  const validade = Number(textoValidade);
  if (validade <= agoraS) return false;
  // Nenhum token legítimo vale além da duração normal: recusa validade absurda.
  if (validade > agoraS + DURACAO_SESSAO_S + FOLGA_RELOGIO_S) return false;
  const bytesAleatorio = deBase64Url(aleatorio);
  const assinatura = deBase64Url(textoAssinatura);
  if (!bytesAleatorio || bytesAleatorio.length !== BYTES_ALEATORIO) return false;
  if (!assinatura || assinatura.length !== BYTES_ASSINATURA) return false;
  return crypto.subtle.verify("HMAC", chave, assinatura, utf8(`${versao}.${textoValidade}.${aleatorio}`));
}
