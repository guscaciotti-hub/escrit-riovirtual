import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { custoDoUso, MODELO_DA_REUNIAO } from "@/lib/reuniao";

/**
 * A única porta para a API do Claude: só no servidor, com a chave em
 * ANTHROPIC_API_KEY (variável de ambiente da Vercel). Nada disto vai para o navegador.
 */

export const temChaveDoClaude = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

export type RespostaDoClaude = { ok: true; texto: string; custo: number } | { ok: false; erro: string; custo: number };

export async function perguntarAoClaude(sistema: string, pedido: string, opcoes: { esquema?: Record<string, unknown>; maxTokens?: number } = {}): Promise<RespostaDoClaude> {
  if (!temChaveDoClaude()) return { ok: false, erro: "A chave do Claude (ANTHROPIC_API_KEY) não está configurada na Vercel.", custo: 0 };
  const cliente = new Anthropic({ timeout: 120_000 });
  try {
    const resposta = await cliente.beta.messages.create({
      model: MODELO_DA_REUNIAO,
      max_tokens: opcoes.maxTokens ?? 8000,
      betas: ["server-side-fallback-2026-07-01"],
      // se o modelo recusar por segurança, a API tenta outro modelo na mesma chamada
      fallbacks: "default",
      output_config: { effort: "medium", ...(opcoes.esquema ? { format: { type: "json_schema", schema: opcoes.esquema } } : {}) },
      system: sistema,
      messages: [{ role: "user", content: pedido }],
    });
    const custo = custoDoUso(resposta.usage);
    if (resposta.stop_reason === "refusal") return { ok: false, erro: "O modelo recusou responder a esta pauta.", custo };
    if (resposta.stop_reason === "schema_enforcement_failed") return { ok: false, erro: "A resposta não veio no formato esperado. Tente de novo.", custo };
    const texto = resposta.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
    if (!texto) return { ok: false, erro: "O modelo não devolveu texto. Tente de novo.", custo };
    return { ok: true, texto, custo };
  } catch (erro) {
    if (erro instanceof Anthropic.AuthenticationError) return { ok: false, erro: "A chave do Claude foi recusada. Confira ANTHROPIC_API_KEY na Vercel.", custo: 0 };
    if (erro instanceof Anthropic.RateLimitError) return { ok: false, erro: "Limite de uso da API atingido. Espere um pouco e tente de novo.", custo: 0 };
    if (erro instanceof Anthropic.APIError) return { ok: false, erro: `A API do Claude respondeu com erro ${erro.status ?? ""}. Tente de novo.`.replace("  ", " "), custo: 0 };
    return { ok: false, erro: "Não foi possível falar com a API do Claude.", custo: 0 };
  }
}
