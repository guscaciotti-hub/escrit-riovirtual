import { pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ITERACOES_MINIMAS,
  ITERACOES_PADRAO,
  conferirSenha,
  gerarHashSenha,
  lerHashSenha,
  limparValorColado,
  problemaDaSenhaNova,
} from "@/lib/senha";

const SENHA = "uma senha bem comprida 2026";
// Os testes usam o mínimo de iterações para rodar rápido. A produção usa o padrão.
const RAPIDO = ITERACOES_MINIMAS;

describe("senha", () => {
  it("usa pelo menos 600 mil iterações por padrão", () => {
    expect(ITERACOES_PADRAO).toBeGreaterThanOrEqual(600_000);
  });

  it("gera um hash no formato esperado e confere a senha certa", async () => {
    const texto = await gerarHashSenha(SENHA, RAPIDO);
    expect(texto).toMatch(/^pbkdf2-sha256\.100000\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);
    const hash = lerHashSenha(texto);
    expect(hash).not.toBeNull();
    expect(await conferirSenha(SENHA, hash!)).toBe(true);
  });

  it("recusa senha errada, vazia ou grande demais", async () => {
    const hash = lerHashSenha(await gerarHashSenha(SENHA, RAPIDO))!;
    expect(await conferirSenha(SENHA + " ", hash)).toBe(false);
    expect(await conferirSenha(SENHA.toUpperCase(), hash)).toBe(false);
    expect(await conferirSenha("", hash)).toBe(false);
    expect(await conferirSenha("x".repeat(257), hash)).toBe(false);
  });

  it("gera sal novo a cada vez", async () => {
    const a = await gerarHashSenha(SENHA, RAPIDO);
    const b = await gerarHashSenha(SENHA, RAPIDO);
    expect(a).not.toBe(b);
    expect(await conferirSenha(SENHA, lerHashSenha(a)!)).toBe(true);
    expect(await conferirSenha(SENHA, lerHashSenha(b)!)).toBe(true);
  });

  it("bate com o PBKDF2 padrão do Node", async () => {
    const hash = lerHashSenha(await gerarHashSenha(SENHA, RAPIDO))!;
    const esperado = pbkdf2Sync(SENHA.normalize("NFKC"), hash.sal, hash.iteracoes, 32, "sha256");
    expect(Buffer.from(hash.hash).equals(esperado)).toBe(true);
  });

  it("trata do mesmo jeito a mesma senha escrita com acento composto ou decomposto", async () => {
    const composta = "coração de leão 12";
    const decomposta = composta.normalize("NFD");
    expect(decomposta).not.toBe(composta);
    const hash = lerHashSenha(await gerarHashSenha(composta, RAPIDO))!;
    expect(await conferirSenha(decomposta, hash)).toBe(true);
  });

  it("exige tamanho mínimo e máximo na senha nova", async () => {
    expect(problemaDaSenhaNova("curta")).toMatch(/pelo menos 12/);
    expect(problemaDaSenhaNova("x".repeat(11))).not.toBeNull();
    expect(problemaDaSenhaNova("x".repeat(12))).toBeNull();
    expect(problemaDaSenhaNova("x".repeat(257))).toMatch(/no máximo/);
    await expect(gerarHashSenha("curta", RAPIDO)).rejects.toThrow(/pelo menos 12/);
    await expect(gerarHashSenha(SENHA, 1000)).rejects.toThrow(/iterações/);
  });

  it("recusa valor de variável fora do formato", async () => {
    const bom = await gerarHashSenha(SENHA, RAPIDO);
    const [, , sal, hash] = bom.split(".");
    expect(lerHashSenha("")).toBeNull();
    expect(lerHashSenha("minha-senha-em-texto")).toBeNull();
    expect(lerHashSenha(`sha256.100000.${sal}.${hash}`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.999.${sal}.${hash}`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.99999999.${sal}.${hash}`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.0100000.${sal}.${hash}`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.100000.abc.${hash}`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.100000.${sal}.${hash!.slice(2)}`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.100000.${sal}.${hash}.sobra`)).toBeNull();
    expect(lerHashSenha(`pbkdf2-sha256.100000.${sal}+.${hash}`)).toBeNull();
  });

  it("aceita o valor colado com espaços, quebra de linha ou aspas em volta", async () => {
    const bom = await gerarHashSenha(SENHA, RAPIDO);
    expect(limparValorColado(`  ${bom}\n`)).toBe(bom);
    expect(limparValorColado(`"${bom}"`)).toBe(bom);
    expect(limparValorColado(`'${bom}'`)).toBe(bom);
    expect(lerHashSenha(` "${bom}" \n`)).not.toBeNull();
  });
});
