import { describe, expect, it } from "vitest";
import { deBase64Url, iguaisEmTempoConstante, paraBase64Url } from "@/lib/base64url";

describe("base64url", () => {
  it("vai e volta com qualquer tamanho de entrada", () => {
    for (let n = 0; n < 40; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n * 11) % 256);
      const texto = paraBase64Url(bytes);
      expect(texto).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(Buffer.from(texto, "base64url").equals(Buffer.from(bytes))).toBe(true);
      expect(Array.from(deBase64Url(texto) ?? [])).toEqual(Array.from(bytes));
    }
  });

  it("recusa texto fora do alfabeto ou com tamanho impossível", () => {
    expect(deBase64Url("abc+")).toBeNull();
    expect(deBase64Url("abc/")).toBeNull();
    expect(deBase64Url("abc=")).toBeNull();
    expect(deBase64Url("a b")).toBeNull();
    expect(deBase64Url("abcde")).toBeNull();
  });

  it("compara bytes sem aceitar tamanhos diferentes", () => {
    expect(iguaisEmTempoConstante(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(iguaisEmTempoConstante(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(iguaisEmTempoConstante(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2]))).toBe(false);
    expect(iguaisEmTempoConstante(new Uint8Array(), new Uint8Array())).toBe(true);
  });
});
