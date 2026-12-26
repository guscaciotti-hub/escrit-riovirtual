/**
 * Senha única do escritório.
 *
 * A senha nunca é guardada. O que vai para a variável de ambiente
 * ESCRITORIO_SENHA_HASH é o resultado de PBKDF2-SHA256, no formato
 *
 *   pbkdf2-sha256.<iterações>.<sal em base64url>.<hash em base64url>
 *
 * O separador é ponto de propósito: o valor não tem cifrão, aspas nem espaço,
 * então pode ser colado em qualquer painel de variáveis sem ser alterado.
 *
 * Este módulo usa só WebCrypto, por isso roda igual no navegador (tela de
 * primeira configuração, onde o hash é gerado sem a senha sair do aparelho)
 * e no servidor (conferência no login).
 */
import { deBase64Url, iguaisEmTempoConstante, paraBase64Url } from "./base64url.ts";

export const PREFIXO_HASH = "pbkdf2-sha256";
export const ITERACOES_PADRAO = 600_000;
export const ITERACOES_MINIMAS = 100_000;
export const ITERACOES_MAXIMAS = 5_000_000;
export const TAMANHO_MINIMO_SENHA = 12;
export const TAMANHO_MAXIMO_SENHA = 256;

const BYTES_SAL = 16;
const BYTES_HASH = 32;

export interface HashSenha {
  iteracoes: number;
  sal: Uint8Array<ArrayBuffer>;
  hash: Uint8Array<ArrayBuffer>;
}

/** Tira espaços, quebras de linha e aspas que costumam vir junto ao colar um valor. */
export function limparValorColado(texto: string): string {
  let limpo = texto.trim();
  if (limpo.length >= 2) {
    const primeiro = limpo[0];
    const ultimo = limpo[limpo.length - 1];
    if ((primeiro === '"' || primeiro === "'") && ultimo === primeiro) limpo = limpo.slice(1, -1).trim();
  }
  return limpo;
}

/** Lê o valor de ESCRITORIO_SENHA_HASH. Devolve null se não estiver no formato esperado. */
export function lerHashSenha(texto: string): HashSenha | null {
  const partes = limparValorColado(texto).split(".");
  if (partes.length !== 4) return null;
  const [prefixo, textoIteracoes, textoSal, textoHash] = partes as [string, string, string, string];
  if (prefixo !== PREFIXO_HASH) return null;
  if (!/^[1-9]\d{0,7}$/.test(textoIteracoes)) return null;
  const iteracoes = Number(textoIteracoes);
  if (iteracoes < ITERACOES_MINIMAS || iteracoes > ITERACOES_MAXIMAS) return null;
  const sal = deBase64Url(textoSal);
  const hash = deBase64Url(textoHash);
  if (!sal || !hash || sal.length < BYTES_SAL || sal.length > 64 || hash.length !== BYTES_HASH) return null;
  return { iteracoes, sal, hash };
}

/** A mesma senha digitada em aparelhos diferentes precisa virar os mesmos bytes. */
function bytesDaSenha(senha: string): Uint8Array<ArrayBuffer> {
  const texto = new TextEncoder().encode(senha.normalize("NFKC"));
  const bytes = new Uint8Array(texto.length);
  bytes.set(texto);
  return bytes;
}

async function derivar(senha: string, sal: Uint8Array<ArrayBuffer>, iteracoes: number): Promise<Uint8Array<ArrayBuffer>> {
  const material = await crypto.subtle.importKey("raw", bytesDaSenha(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes },
    material,
    BYTES_HASH * 8,
  );
  return new Uint8Array(bits);
}

/** Motivo, em português, de uma senha não poder ser usada. null quando pode. */
export function problemaDaSenhaNova(senha: string): string | null {
  const tamanho = [...senha].length;
  if (tamanho < TAMANHO_MINIMO_SENHA) return `Use pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`;
  if (tamanho > TAMANHO_MAXIMO_SENHA) return `Use no máximo ${TAMANHO_MAXIMO_SENHA} caracteres.`;
  return null;
}

/** Gera o valor para ESCRITORIO_SENHA_HASH, com sal aleatório. */
export async function gerarHashSenha(senha: string, iteracoes: number = ITERACOES_PADRAO): Promise<string> {
  const problema = problemaDaSenhaNova(senha);
  if (problema) throw new Error(problema);
  if (!Number.isInteger(iteracoes) || iteracoes < ITERACOES_MINIMAS || iteracoes > ITERACOES_MAXIMAS) {
    throw new Error("Número de iterações fora do intervalo aceito.");
  }
  const sal = crypto.getRandomValues(new Uint8Array(BYTES_SAL));
  const hash = await derivar(senha, sal, iteracoes);
  return `${PREFIXO_HASH}.${iteracoes}.${paraBase64Url(sal)}.${paraBase64Url(hash)}`;
}

/** Confere a senha digitada contra o hash configurado. */
export async function conferirSenha(senha: string, alvo: HashSenha): Promise<boolean> {
  if (typeof senha !== "string" || senha.length === 0 || [...senha].length > TAMANHO_MAXIMO_SENHA) return false;
  const calculado = await derivar(senha, alvo.sal, alvo.iteracoes);
  return iguaisEmTempoConstante(calculado, alvo.hash);
}
