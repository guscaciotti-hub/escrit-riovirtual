import { describe, expect, it } from "vitest";
import { lerRetrato, linkValido } from "@/lib/james";
import { INSTRUCOES_DO_JAMES, instrucoesComProjeto, projetoDoEndereco } from "@/lib/james-instrucoes";
import { textoParaOuvir } from "@/components/james/tela-james";

describe("James", () => {
  it("as instruções saem com o projeto tirado do endereço do banco, que não fica no código", () => {
    expect(INSTRUCOES_DO_JAMES).toContain("{{PROJETO}}");
    const projeto = projetoDoEndereco("https://abcdefghijklmnop.supabase.co");
    expect(projeto).toBe("abcdefghijklmnop");
    const texto = instrucoesComProjeto(projeto);
    expect(texto).toContain('projeto "Claude" (abcdefghijklmnop)');
    expect(texto.startsWith("Você é o James, a inteligência geral do Gustavo Scaciotti.")).toBe(true);
    expect(texto.endsWith("Nunca grave senha, cartão ou documento de cliente.")).toBe(true);
    expect(projetoDoEndereco("https://exemplo.com")).toBeNull();
  });

  it("lê o retrato com partes de 0 a 20 e nota de 0 a 100", () => {
    const r = lerRetrato({ id: 1, criado_em: "2026-12-20T12:00:00Z", nota: 130, partes: { caixa: 25, retencao: "12", foco: null }, metricas: { leads_30d: 4, outra: 9 }, resumo: " ok ", previsao: "", pergunta_semana: "E agora?" })!;
    expect(r.nota).toBe(100);
    expect(r.partes).toEqual({ caixa: 20, retencao: 12, aquisicao: null, execucao: null, foco: null });
    expect(r.metricas).toEqual({ leads_30d: 4 });
    expect([r.resumo, r.previsao, r.pergunta]).toEqual(["ok", null, "E agora?"]);
    expect(textoParaOuvir(r)).toBe("Gustavo, sua nota agora é 100 de 100. ok E a pergunta da semana. E agora?");
  });

  it("o link da conversa só aceita https", () => {
    expect(linkValido("https://claude.ai/project/x")).toBe("https://claude.ai/project/x");
    expect(linkValido("javascript:alert(1)")).toBeNull();
    expect(linkValido("http://claude.ai")).toBeNull();
  });
});
