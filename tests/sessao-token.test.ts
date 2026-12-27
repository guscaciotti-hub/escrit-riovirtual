import { describe, expect, it } from "vitest";
import {
  DURACAO_APARELHO_S,
  DURACAO_SESSAO_S,
  conferirMarcaDeAparelho,
  conferirToken,
  derivarChaveSessao,
  emitirMarcaDeAparelho,
  emitirToken,
} from "@/lib/sessao-token";
import { CHAVE_SECRETA_NOVA, CHAVE_SERVICO_ANTIGA } from "./apoio/chaves";

const HASH = "pbkdf2-sha256.600000.c2FsLWRlLXRlc3RlLTAwMDA.aGFzaC1kZS10ZXN0ZS0wMDAwMDAwMDAwMDAwMDAwMDAwMDA";
const AGORA = 1_800_000_000;

describe("token de sessão", () => {
  it("vale logo depois de emitido e até o fim da duração", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const token = await emitirToken(chave, AGORA);
    expect(token).toMatch(/^v1\.\d{10}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);
    expect(await conferirToken(chave, token, AGORA)).toBe(true);
    expect(await conferirToken(chave, token, AGORA + DURACAO_SESSAO_S - 1)).toBe(true);
  });

  it("deixa de valer quando vence", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const token = await emitirToken(chave, AGORA);
    expect(await conferirToken(chave, token, AGORA + DURACAO_SESSAO_S)).toBe(false);
    expect(await conferirToken(chave, token, AGORA + DURACAO_SESSAO_S + 1000)).toBe(false);
  });

  it("recusa qualquer parte alterada", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const token = await emitirToken(chave, AGORA);
    const [v, validade, aleatorio, assinatura] = token.split(".") as [string, string, string, string];
    const trocar = (t: string) => (t.startsWith("A") ? "B" : "A") + t.slice(1);
    expect(await conferirToken(chave, ["v2", validade, aleatorio, assinatura].join("."), AGORA)).toBe(false);
    expect(await conferirToken(chave, [v, String(Number(validade) + 1), aleatorio, assinatura].join("."), AGORA)).toBe(false);
    expect(await conferirToken(chave, [v, validade, trocar(aleatorio), assinatura].join("."), AGORA)).toBe(false);
    expect(await conferirToken(chave, [v, validade, aleatorio, trocar(assinatura)].join("."), AGORA)).toBe(false);
    expect(await conferirToken(chave, [v, validade, aleatorio].join("."), AGORA)).toBe(false);
    expect(await conferirToken(chave, token + ".x", AGORA)).toBe(false);
  });

  it("recusa validade além da duração normal, mesmo com assinatura certa", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const eterno = await emitirToken(chave, AGORA, DURACAO_SESSAO_S * 100);
    expect(await conferirToken(chave, eterno, AGORA)).toBe(false);
  });

  it("recusa ausência de token e lixo", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    for (const lixo of [undefined, null, "", "abc", "v1...", "....", "v1.abc.def.ghi", "x".repeat(5000)]) {
      expect(await conferirToken(chave, lixo, AGORA)).toBe(false);
    }
  });

  it("trocar a senha ou a chave do Supabase invalida os tokens antigos", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const token = await emitirToken(chave, AGORA);
    const outraSenha = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH.replace("c2Fs", "c2Ft"));
    const outraChave = await derivarChaveSessao(CHAVE_SERVICO_ANTIGA, HASH);
    expect(await conferirToken(outraSenha, token, AGORA)).toBe(false);
    expect(await conferirToken(outraChave, token, AGORA)).toBe(false);
  });

  it("não deriva chave sem os dois segredos", async () => {
    await expect(derivarChaveSessao("", HASH)).rejects.toThrow();
    await expect(derivarChaveSessao(CHAVE_SECRETA_NOVA, "")).rejects.toThrow();
  });

  it("emite tokens diferentes no mesmo segundo", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    expect(await emitirToken(chave, AGORA)).not.toBe(await emitirToken(chave, AGORA));
  });
});

describe("marca de aparelho conhecido", () => {
  it("vale por 365 dias e devolve sempre o mesmo identificador", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const marca = await emitirMarcaDeAparelho(chave, AGORA);
    expect(marca).toMatch(/^a1\.\d{10}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);
    const id = await conferirMarcaDeAparelho(chave, marca, AGORA);
    expect(id).toBe(marca.split(".")[2]);
    expect(await conferirMarcaDeAparelho(chave, marca, AGORA + DURACAO_APARELHO_S - 1)).toBe(id);
    expect(await conferirMarcaDeAparelho(chave, marca, AGORA + DURACAO_APARELHO_S)).toBeNull();
  });

  it("cada marca emitida tem um identificador diferente", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const ids = await Promise.all(Array.from({ length: 20 }, async () => conferirMarcaDeAparelho(chave, await emitirMarcaDeAparelho(chave, AGORA), AGORA)));
    expect(new Set(ids).size).toBe(20);
  });

  it("não passa por sessão, nem a sessão por marca", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const marca = await emitirMarcaDeAparelho(chave, AGORA);
    const sessao = await emitirToken(chave, AGORA);
    expect(await conferirToken(chave, marca, AGORA)).toBe(false);
    expect(await conferirMarcaDeAparelho(chave, sessao, AGORA)).toBeNull();
    // Nem trocando o rótulo à mão: ele faz parte do texto assinado.
    const quaseVencendo = AGORA + DURACAO_APARELHO_S - 3600; // falta uma hora: caberia na duração de uma sessão
    expect(await conferirMarcaDeAparelho(chave, marca, quaseVencendo)).not.toBeNull();
    expect(await conferirToken(chave, marca.replace(/^a1\./, "v1."), quaseVencendo)).toBe(false);
    expect(await conferirMarcaDeAparelho(chave, sessao.replace(/^v1\./, "a1."), AGORA)).toBeNull();
  });

  it("recusa marca alterada, de outra senha, de outra chave ou com validade esticada", async () => {
    const chave = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH);
    const marca = await emitirMarcaDeAparelho(chave, AGORA);
    const [v, validade, aleatorio, assinatura] = marca.split(".") as [string, string, string, string];
    const trocar = (t: string) => (t.startsWith("A") ? "B" : "A") + t.slice(1);
    expect(await conferirMarcaDeAparelho(chave, [v, String(Number(validade) + 1), aleatorio, assinatura].join("."), AGORA)).toBeNull();
    expect(await conferirMarcaDeAparelho(chave, [v, validade, trocar(aleatorio), assinatura].join("."), AGORA)).toBeNull();
    expect(await conferirMarcaDeAparelho(chave, [v, validade, aleatorio, trocar(assinatura)].join("."), AGORA)).toBeNull();
    expect(await conferirMarcaDeAparelho(chave, "", AGORA)).toBeNull();
    expect(await conferirMarcaDeAparelho(chave, undefined, AGORA)).toBeNull();
    const outraSenha = await derivarChaveSessao(CHAVE_SECRETA_NOVA, HASH.replace("c2Fs", "c2Ft"));
    const outraChave = await derivarChaveSessao(CHAVE_SERVICO_ANTIGA, HASH);
    expect(await conferirMarcaDeAparelho(outraSenha, marca, AGORA)).toBeNull();
    expect(await conferirMarcaDeAparelho(outraChave, marca, AGORA)).toBeNull();
    // Emitida no futuro distante (relógio errado ou forjada com a chave): validade além de 365 dias é recusada.
    const doFuturo = await emitirMarcaDeAparelho(chave, AGORA + 86_400);
    expect(await conferirMarcaDeAparelho(chave, doFuturo, AGORA)).toBeNull();
  });
});
