import { describe, expect, it } from "vitest";
import { cabecalhosDaChave, classificarChaveSupabase } from "@/lib/chave-supabase";
import { CHAVE_ANON, CHAVE_PUBLICA_NOVA, CHAVE_SECRETA_NOVA, CHAVE_SERVICO_ANTIGA, jwtFalso } from "./apoio/chaves";

describe("chave do Supabase", () => {
  it("aceita a chave secreta nova e manda só em apikey", () => {
    expect(classificarChaveSupabase(CHAVE_SECRETA_NOVA)).toEqual({ ok: true, tipo: "secreta-nova" });
    expect(cabecalhosDaChave(CHAVE_SECRETA_NOVA)).toEqual({ apikey: CHAVE_SECRETA_NOVA });
  });

  it("aceita a service_role antiga e manda em apikey e Authorization", () => {
    expect(classificarChaveSupabase(CHAVE_SERVICO_ANTIGA)).toEqual({ ok: true, tipo: "service-role-antiga" });
    expect(cabecalhosDaChave(CHAVE_SERVICO_ANTIGA)).toEqual({
      apikey: CHAVE_SERVICO_ANTIGA,
      Authorization: `Bearer ${CHAVE_SERVICO_ANTIGA}`,
    });
  });

  it("recusa as chaves públicas e explica qual usar", () => {
    const anon = classificarChaveSupabase(CHAVE_ANON);
    expect(anon.ok).toBe(false);
    expect(!anon.ok && anon.motivo).toMatch(/anon/);
    const publica = classificarChaveSupabase(CHAVE_PUBLICA_NOVA);
    expect(publica.ok).toBe(false);
    expect(!publica.ok && publica.motivo).toMatch(/publishable/);
    expect(() => cabecalhosDaChave(CHAVE_ANON)).toThrow();
  });

  it("recusa formatos estranhos sem repetir a chave na mensagem", () => {
    const casos = ["", "qualquer coisa", "sb_outro_tipo_123456", "sb_secret_abc", "a.b.c", jwtFalso({ sub: "alguem" }), jwtFalso({ role: "authenticated" })];
    for (const caso of casos) {
      const r = classificarChaveSupabase(caso);
      expect(r.ok).toBe(false);
      if (!r.ok && caso.length > 6) expect(r.motivo).not.toContain(caso);
    }
  });
});
