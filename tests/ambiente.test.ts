import { describe, expect, it } from "vitest";
import { interpretarAmbiente } from "@/lib/ambiente";
import { gerarHashSenha, ITERACOES_MINIMAS } from "@/lib/senha";
import { CHAVE_ANON, CHAVE_SECRETA_NOVA, CHAVE_SERVICO_ANTIGA } from "./apoio/chaves";

const hash = await gerarHashSenha("uma senha bem comprida 2026", ITERACOES_MINIMAS);
const completo = {
  SUPABASE_URL: "https://projeto-de-teste.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: CHAVE_SECRETA_NOVA,
  ESCRITORIO_SENHA_HASH: hash,
};

describe("variáveis de ambiente", () => {
  it("aceita o conjunto completo", () => {
    const amb = interpretarAmbiente(completo);
    expect(amb.ok).toBe(true);
    if (!amb.ok) return;
    expect(amb.supabaseUrl).toBe("https://projeto-de-teste.supabase.co");
    expect(amb.supabaseChave).toBe(CHAVE_SECRETA_NOVA);
    expect(amb.senha.texto).toBe(hash);
    expect(amb.senha.hash.iteracoes).toBe(ITERACOES_MINIMAS);
  });

  it("aceita a chave service_role antiga", () => {
    expect(interpretarAmbiente({ ...completo, SUPABASE_SERVICE_ROLE_KEY: CHAVE_SERVICO_ANTIGA }).ok).toBe(true);
  });

  it("limpa aspas, espaços, barra final e o caminho /rest/v1", () => {
    const amb = interpretarAmbiente({
      SUPABASE_URL: ' "https://projeto-de-teste.supabase.co/rest/v1/" \n',
      SUPABASE_SERVICE_ROLE_KEY: `  ${CHAVE_SECRETA_NOVA}\n`,
      ESCRITORIO_SENHA_HASH: `'${hash}'`,
    });
    expect(amb.ok).toBe(true);
    if (amb.ok) {
      expect(amb.supabaseUrl).toBe("https://projeto-de-teste.supabase.co");
      expect(amb.supabaseChave).toBe(CHAVE_SECRETA_NOVA);
      expect(amb.senha.texto).toBe(hash);
    }
  });

  it("lista tudo o que falta quando nada foi configurado", () => {
    const amb = interpretarAmbiente({});
    expect(amb.ok).toBe(false);
    if (amb.ok) return;
    expect(amb.problemas.map((p) => [p.nome, p.tipo])).toEqual([
      ["SUPABASE_URL", "ausente"],
      ["SUPABASE_SERVICE_ROLE_KEY", "ausente"],
      ["ESCRITORIO_SENHA_HASH", "ausente"],
    ]);
    expect(amb.senha).toBeNull();
  });

  it("informa a senha configurada mesmo quando falta o resto", () => {
    const amb = interpretarAmbiente({ ESCRITORIO_SENHA_HASH: hash });
    expect(amb.ok).toBe(false);
    if (amb.ok) return;
    expect(amb.senha?.texto).toBe(hash);
    expect(amb.problemas.map((p) => p.nome)).toEqual(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);
  });

  it("recusa endereço inválido", () => {
    const ruins = [
      "projeto-de-teste.supabase.co",
      "http://projeto-de-teste.supabase.co",
      "https://usuario:senha@projeto-de-teste.supabase.co",
      "https://projeto-de-teste.supabase.co/outra/coisa",
      "https://projeto-de-teste.supabase.co?x=1",
    ];
    for (const url of ruins) {
      const amb = interpretarAmbiente({ ...completo, SUPABASE_URL: url });
      expect(amb.ok, url).toBe(false);
      if (!amb.ok) expect(amb.problemas).toEqual([expect.objectContaining({ nome: "SUPABASE_URL", tipo: "invalida" })]);
    }
  });

  it("aceita http só para endereço local, usado nos testes", () => {
    const amb = interpretarAmbiente({ ...completo, SUPABASE_URL: "http://127.0.0.1:54399" });
    expect(amb.ok && amb.supabaseUrl).toBe("http://127.0.0.1:54399");
  });

  it("recusa a chave anon e o hash fora do formato, sem repetir os valores", () => {
    const amb = interpretarAmbiente({ ...completo, SUPABASE_SERVICE_ROLE_KEY: CHAVE_ANON, ESCRITORIO_SENHA_HASH: "minha-senha-em-texto-puro" });
    expect(amb.ok).toBe(false);
    if (amb.ok) return;
    expect(amb.problemas.map((p) => [p.nome, p.tipo])).toEqual([
      ["SUPABASE_SERVICE_ROLE_KEY", "invalida"],
      ["ESCRITORIO_SENHA_HASH", "invalida"],
    ]);
    const texto = JSON.stringify(amb.problemas);
    expect(texto).not.toContain(CHAVE_ANON);
    expect(texto).not.toContain("minha-senha-em-texto-puro");
    expect(amb.senha).toBeNull();
  });
});
