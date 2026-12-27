/**
 * A regra única de "tem sessão ou não", usada tanto pelo proxy quanto pelas
 * páginas e ações. Os dois lados chamam esta mesma função, então nunca
 * discordam (se discordassem, um mandaria para a entrada e o outro de volta).
 *
 * Sem as três variáveis de ambiente corretas ninguém tem sessão: o escritório
 * fica fechado até ser configurado.
 */
import { interpretarAmbiente, type VariaveisDeAmbiente } from "./ambiente.ts";
import { conferirMarcaDeAparelho, conferirToken, derivarChaveSessao } from "./sessao-token.ts";

/** Com HTTPS o cookie usa o prefixo __Host-, que o navegador só aceita se for seguro e só deste endereço. */
export const COOKIE_SEGURO = "__Host-ev_sessao";
export const COOKIE_LOCAL = "ev_sessao";
export const COOKIES_DE_SESSAO = [COOKIE_SEGURO, COOKIE_LOCAL] as const;

export function nomeDoCookieParaGravar(https: boolean): string {
  return https ? COOKIE_SEGURO : COOKIE_LOCAL;
}

/**
 * Marca de aparelho conhecido: gravada quando a senha certa entra e mantida
 * depois de sair. Não abre nada: só faz o freio de tentativas contar este
 * navegador à parte dos desconhecidos (ver server/tentativas.ts).
 */
export const COOKIE_APARELHO_SEGURO = "__Host-ev_aparelho";
export const COOKIE_APARELHO_LOCAL = "ev_aparelho";
export const COOKIES_DE_APARELHO = [COOKIE_APARELHO_SEGURO, COOKIE_APARELHO_LOCAL] as const;

export function nomeDoCookieDeAparelho(https: boolean): string {
  return https ? COOKIE_APARELHO_SEGURO : COOKIE_APARELHO_LOCAL;
}

/** Lê o protocolo do cabeçalho x-forwarded-proto, que a hospedagem preenche. */
export function pedidoEhHttps(xForwardedProto: string | null | undefined): boolean {
  return (xForwardedProto ?? "").split(",")[0]?.trim().toLowerCase() === "https";
}

let memoria: { origem: string; chave: Promise<CryptoKey> } | null = null;

/** Chave de assinatura da sessão. Guarda a última derivada, para não refazer a conta a cada pedido. */
export function chaveDeSessao(supabaseChave: string, senhaHashTexto: string): Promise<CryptoKey> {
  const origem = `${supabaseChave}\n${senhaHashTexto}`;
  if (memoria?.origem !== origem) {
    const chave = derivarChaveSessao(supabaseChave, senhaHashTexto);
    chave.catch(() => {
      if (memoria?.chave === chave) memoria = null;
    });
    memoria = { origem, chave };
  }
  return memoria.chave;
}

/** true quando algum dos cookies de sessão traz um token válido para este ambiente. */
export async function temSessao(
  env: VariaveisDeAmbiente,
  lerCookie: (nome: string) => string | undefined,
  agoraS: number,
): Promise<boolean> {
  const amb = interpretarAmbiente(env);
  if (!amb.ok) return false;
  let chave: CryptoKey;
  try {
    chave = await chaveDeSessao(amb.supabaseChave, amb.senha.texto);
  } catch {
    return false;
  }
  for (const nome of COOKIES_DE_SESSAO) {
    const token = lerCookie(nome);
    if (token && (await conferirToken(chave, token, agoraS))) return true;
  }
  return false;
}

/** Identificador do aparelho conhecido que fez o pedido, ou null quando o navegador não traz uma marca válida. */
export async function aparelhoConhecido(
  chave: CryptoKey,
  lerCookie: (nome: string) => string | undefined,
  agoraS: number,
): Promise<string | null> {
  for (const nome of COOKIES_DE_APARELHO) {
    const marca = lerCookie(nome);
    const id = marca ? await conferirMarcaDeAparelho(chave, marca, agoraS) : null;
    if (id !== null) return id;
  }
  return null;
}
