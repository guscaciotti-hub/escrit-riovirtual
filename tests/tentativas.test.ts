import { beforeEach, describe, expect, it, vi } from "vitest";

type Freio = typeof import("@/server/tentativas");
let freio: Freio;

// O freio guarda a contagem na memória do módulo: cada teste começa com uma cópia nova.
beforeEach(async () => {
  vi.resetModules();
  freio = await import("@/server/tentativas");
});

const T0 = 1_800_000_000_000;
const MINUTO = 60_000;
const QUINZE = 15 * MINUTO;

/** Uma tentativa com senha errada: pede a vez e, se passou, não confirma acerto. */
const errada = (endereco: string, aparelho: string | null, agora: number) => freio.pedirVez(endereco, aparelho, agora);
/** Uma tentativa com a senha certa: pede a vez e confirma o acerto. true quando entrou. */
function certa(endereco: string, aparelho: string | null, agora: number): boolean {
  if (freio.pedirVez(endereco, aparelho, agora) !== null) return false;
  freio.anotarAcerto(endereco, aparelho);
  return true;
}

describe("freio de tentativas: navegador desconhecido", () => {
  it("cinco senhas erradas do mesmo endereço e a sexta espera 15 minutos", () => {
    for (let i = 0; i < 5; i++) expect(errada("10.0.0.1", null, T0 + i * 1000), `tentativa ${i + 1}`).toBeNull();
    expect(errada("10.0.0.1", null, T0 + 6000)).toMatch(/15 minutos/);
    expect(certa("10.0.0.1", null, T0 + 7000)).toBe(false);
    expect(errada("10.0.0.1", null, T0 + QUINZE - 1)).toMatch(/15 minutos/);
    // Quinze minutos depois da primeira errada ela sai da conta e abre uma vaga.
    expect(certa("10.0.0.1", null, T0 + QUINZE)).toBe(true);
  });

  it("pedidos simultâneos não passam juntos pelo limite do endereço", () => {
    // Vinte e cinco pedidos chegam antes de qualquer conferência de senha terminar.
    const respostas = Array.from({ length: 25 }, () => errada("10.0.0.2", null, T0));
    expect(respostas.filter((r) => r === null)).toHaveLength(5);
    expect(respostas.slice(5).every((r) => /15 minutos/.test(r ?? ""))).toBe(true);
  });

  it("a senha certa zera a conta do endereço", () => {
    for (let i = 0; i < 4; i++) expect(errada("10.0.0.3", null, T0 + i)).toBeNull();
    expect(certa("10.0.0.3", null, T0 + 10)).toBe(true);
    for (let i = 0; i < 5; i++) expect(errada("10.0.0.3", null, T0 + 20 + i)).toBeNull();
    expect(errada("10.0.0.3", null, T0 + 30)).toMatch(/15 minutos/);
  });

  it("um endereço parado não segura os outros", () => {
    for (let i = 0; i < 6; i++) errada("10.0.0.4", null, T0 + i);
    expect(certa("10.0.0.5", null, T0 + 10)).toBe(true);
  });

  it("teto geral: vinte conferências por minuto somando todos os desconhecidos", () => {
    for (let i = 0; i < 20; i++) expect(errada(`10.1.0.${i}`, null, T0 + i * 100), `endereço ${i}`).toBeNull();
    expect(errada("10.2.0.1", null, T0 + 5000)).toMatch(/um minuto/);
    expect(certa("10.2.0.2", null, T0 + 5000)).toBe(false);
    // Um minuto depois da primeira conferência abre uma vaga, e só uma.
    expect(certa("10.2.0.2", null, T0 + MINUTO)).toBe(true);
    expect(errada("10.2.0.3", null, T0 + MINUTO + 50)).toMatch(/um minuto/);
  });

  it("pedido recusado pelo teto geral não gasta a conta do endereço", () => {
    for (let i = 0; i < 20; i++) errada(`10.3.0.${i}`, null, T0);
    for (let i = 0; i < 30; i++) expect(errada("10.4.0.1", null, T0 + 1000 + i)).toMatch(/um minuto/);
    // Passado o minuto, o endereço que só foi recusado ainda tem as cinco tentativas.
    for (let i = 0; i < 5; i++) expect(errada("10.4.0.1", null, T0 + 2 * MINUTO + i), `tentativa ${i + 1}`).toBeNull();
    expect(errada("10.4.0.1", null, T0 + 2 * MINUTO + 10)).toMatch(/15 minutos/);
  });
});

describe("freio de tentativas: aparelho conhecido", () => {
  it("entra mesmo com o teto geral cheio por gente de fora", () => {
    // Sessenta minutos de ataque: a cada minuto, vinte endereços novos enchem o teto.
    for (let minuto = 0; minuto < 60; minuto++) {
      const agora = T0 + minuto * MINUTO;
      for (let i = 0; i < 25; i++) errada(`172.16.${minuto}.${i}`, null, agora + i);
      expect(certa("192.168.0.9", null, agora + 30_000), `desconhecido no minuto ${minuto}`).toBe(false);
      expect(certa("192.168.0.9", "marca-do-dono", agora + 30_000), `conhecido no minuto ${minuto}`).toBe(true);
    }
  });

  it("não depende da conta do endereço, que pode ser compartilhado", () => {
    for (let i = 0; i < 6; i++) errada("200.1.1.1", null, T0 + i);
    expect(certa("200.1.1.1", null, T0 + 100)).toBe(false);
    expect(certa("200.1.1.1", "marca-do-dono", T0 + 100)).toBe(true);
    // E o acerto do aparelho conhecido não perdoa as erradas do endereço.
    expect(errada("200.1.1.1", null, T0 + 200)).toMatch(/15 minutos/);
  });

  it("não gasta o teto geral", () => {
    for (let i = 0; i < 4; i++) errada("200.2.2.2", "marca-a", T0 + i);
    for (let i = 0; i < 4; i++) errada("200.2.2.2", "marca-b", T0 + i);
    for (let i = 0; i < 20; i++) expect(errada(`10.5.0.${i}`, null, T0 + 100 + i), `endereço ${i}`).toBeNull();
    expect(errada("10.5.1.1", null, T0 + 200)).toMatch(/um minuto/);
  });

  it("tem a própria conta: cinco erradas e a marca espera, em qualquer endereço", () => {
    for (let i = 0; i < 5; i++) expect(errada(`201.0.0.${i}`, "marca-copiada", T0 + i), `tentativa ${i + 1}`).toBeNull();
    expect(errada("201.0.0.99", "marca-copiada", T0 + 10)).toMatch(/15 minutos/);
    expect(certa("201.0.0.98", "marca-copiada", T0 + 20)).toBe(false);
    // Outra marca e os desconhecidos seguem normalmente.
    expect(certa("201.0.0.99", "marca-do-dono", T0 + 30)).toBe(true);
    expect(certa("201.0.0.99", null, T0 + 30)).toBe(true);
    expect(certa("201.0.0.98", "marca-copiada", T0 + QUINZE + 5)).toBe(true);
  });

  it("pedidos simultâneos com a mesma marca também não passam juntos", () => {
    const respostas = Array.from({ length: 25 }, (_, i) => errada(`202.0.0.${i}`, "marca-copiada", T0));
    expect(respostas.filter((r) => r === null)).toHaveLength(5);
  });

  it("um endereço que se chame como uma marca não cai na conta dela", () => {
    for (let i = 0; i < 6; i++) errada("aparelho:marca-do-dono", null, T0 + i);
    expect(certa("203.0.0.1", "marca-do-dono", T0 + 10)).toBe(true);
  });
});

describe("freio de tentativas: memória", () => {
  it("segue funcionando depois de milhares de endereços diferentes", () => {
    for (let i = 0; i < 12_000; i++) errada(`e${i}`, null, T0 + i * 3001);
    const agora = T0 + 12_000 * 3001;
    expect(certa("endereco-novo", null, agora)).toBe(true);
    for (let i = 0; i < 5; i++) expect(errada("outro-endereco", null, agora + MINUTO * (i + 1))).toBeNull();
    expect(errada("outro-endereco", null, agora + MINUTO * 7)).toMatch(/15 minutos/);
  });
});
