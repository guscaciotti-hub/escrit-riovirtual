/**
 * Reconhece o tipo da chave do Supabase e monta os cabeçalhos certos para ela.
 *
 * O Supabase tem dois formatos de chave de servidor:
 * - a chave secreta nova, que começa com "sb_secret_": vai só no cabeçalho apikey;
 * - a chave service_role antiga, um JWT que começa com "eyJ": vai em apikey e em Authorization.
 *
 * As chaves públicas (anon e publishable) são recusadas: com elas o escritório
 * não enxergaria as tabelas protegidas, e elas não foram feitas para servidor.
 *
 * Nenhuma mensagem deste módulo contém a chave.
 */
import { deBase64Url } from "./base64url.ts";

export type TipoChave = "secreta-nova" | "service-role-antiga";

export type ChaveSupabase = { ok: true; tipo: TipoChave } | { ok: false; motivo: string };

function papelDoJwt(chave: string): string | null {
  const partes = chave.split(".");
  if (partes.length !== 3) return null;
  const corpo = deBase64Url(partes[1] ?? "");
  if (!corpo) return null;
  try {
    const dados: unknown = JSON.parse(new TextDecoder().decode(corpo));
    if (dados && typeof dados === "object" && "role" in dados && typeof dados.role === "string") return dados.role;
    return "";
  } catch {
    return null;
  }
}

export function classificarChaveSupabase(chave: string): ChaveSupabase {
  if (/^sb_secret_[A-Za-z0-9_-]{8,}$/.test(chave)) return { ok: true, tipo: "secreta-nova" };
  if (chave.startsWith("sb_publishable_")) {
    return { ok: false, motivo: "Esta é a chave pública (publishable). O escritório precisa da chave secreta, que começa com sb_secret_." };
  }
  if (chave.startsWith("sb_")) {
    return { ok: false, motivo: "Chave do Supabase em formato não reconhecido. Use a chave secreta, que começa com sb_secret_." };
  }
  const papel = papelDoJwt(chave);
  if (papel === "service_role") return { ok: true, tipo: "service-role-antiga" };
  if (papel === "anon") {
    return { ok: false, motivo: "Esta é a chave anon (pública). O escritório precisa da chave service_role ou de uma chave secreta." };
  }
  if (papel !== null) {
    return { ok: false, motivo: "Este token não é a chave service_role do projeto." };
  }
  return {
    ok: false,
    motivo: "Formato não reconhecido. Use a chave service_role (começa com eyJ) ou uma chave secreta (começa com sb_secret_).",
  };
}

/** Cabeçalhos de autenticação para a API do Supabase, conforme o tipo da chave. */
export function cabecalhosDaChave(chave: string): Record<string, string> {
  const tipo = classificarChaveSupabase(chave);
  if (!tipo.ok) throw new Error(tipo.motivo);
  if (tipo.tipo === "secreta-nova") return { apikey: chave };
  return { apikey: chave, Authorization: `Bearer ${chave}` };
}
