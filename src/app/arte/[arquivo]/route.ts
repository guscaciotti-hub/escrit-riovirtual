import { cabecalhosDaChave } from "@/lib/chave-supabase";
import { lerAmbiente } from "@/server/ambiente";
import { haSessao } from "@/server/sessao";

/**
 * Entrega uma imagem da arte do escritório (pacotes da LimeZu).
 *
 * A arte não fica no repositório nem em /public: a licença não deixa
 * distribuir os arquivos. Ela fica na pasta privada "escritorio-arte" do
 * Supabase e só sai daqui para quem entrou com a senha.
 */
const PASTA = "escritorio-arte";
const NOME_VALIDO = /^[A-Za-z0-9_-]{1,80}\.png$/;

export async function GET(_pedido: Request, contexto: RouteContext<"/arte/[arquivo]">) {
  if (!(await haSessao())) return new Response(null, { status: 401 });
  const { arquivo } = await contexto.params;
  if (!NOME_VALIDO.test(arquivo)) return new Response(null, { status: 404 });
  const ambiente = lerAmbiente();
  if (!ambiente.ok) return new Response(null, { status: 503 });

  let resposta: Response;
  try {
    resposta = await fetch(`${ambiente.supabaseUrl}/storage/v1/object/${PASTA}/${arquivo}`, {
      headers: cabecalhosDaChave(ambiente.supabaseChave),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch {
    return new Response(null, { status: 504 });
  }
  if (!resposta.ok || !resposta.body) return new Response(null, { status: resposta.status === 400 || resposta.status === 404 ? 404 : 502 });
  return new Response(resposta.body, {
    headers: {
      "content-type": "image/png",
      // fica no aparelho de quem entrou, nunca num cache compartilhado
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
