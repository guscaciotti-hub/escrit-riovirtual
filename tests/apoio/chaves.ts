/** Chaves de mentira para os testes. Montadas em tempo de execução: nada aqui abre banco nenhum. */

function b64url(texto: string): string {
  return Buffer.from(texto, "utf8").toString("base64url");
}

export function jwtFalso(corpo: Record<string, unknown>): string {
  return `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify(corpo))}.${b64url("assinatura-de-teste")}`;
}

export const CHAVE_SERVICO_ANTIGA = jwtFalso({ iss: "supabase", ref: "projeto-de-teste", role: "service_role" });
export const CHAVE_ANON = jwtFalso({ iss: "supabase", ref: "projeto-de-teste", role: "anon" });
export const CHAVE_SECRETA_NOVA = "sb_secret_chave_de_teste_0000";
export const CHAVE_PUBLICA_NOVA = "sb_publishable_chave_de_teste_0000";
