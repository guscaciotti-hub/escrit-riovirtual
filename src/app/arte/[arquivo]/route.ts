import { cabecalhosDaChave } from "@/lib/chave-supabase";
import { lerAmbiente } from "@/server/ambiente";
import { haSessao } from "@/server/sessao";

/**
 * Entrega uma imagem da arte do escritório (pacotes da LimeZu) ou o vídeo
 * do James (james.mp4, em pedaços, como o navegador pede para vídeo).
 *
 * A arte não fica no repositório nem em /public: a licença não deixa
 * distribuir os arquivos. Ela fica na pasta privada "escritorio-arte" do
 * Supabase e só sai daqui para quem entrou com a senha.
 */
const PASTA = "escritorio-arte";
const NOME_VALIDO = /^[A-Za-z0-9_-]{1,80}\.(png|mp4)$/;
const PEDACO = /^bytes=\d*-\d*$/;

export async function GET(pedido: Request, contexto: RouteContext<"/arte/[arquivo]">) {
  if (!(await haSessao())) return new Response(null, { status: 401 });
  const { arquivo } = await contexto.params;
  if (!NOME_VALIDO.test(arquivo)) return new Response(null, { status: 404 });
  const ambiente = lerAmbiente();
  if (!ambiente.ok) return new Response(null, { status: 503 });

  const video = arquivo.endsWith(".mp4");
  const faixa = pedido.headers.get("range");
  // o arquivo pode estar na raiz da pasta ou numa subpasta com o nome dele (james/james.mp4)
  const caminhos = [arquivo, `${arquivo.replace(/\.(png|mp4)$/, "")}/${arquivo}`];
  let resposta: Response | null = null;
  for (const caminho of caminhos) {
    try {
      resposta = await fetch(`${ambiente.supabaseUrl}/storage/v1/object/${PASTA}/${caminho}`, {
        headers: { ...cabecalhosDaChave(ambiente.supabaseChave), ...(video && faixa && PEDACO.test(faixa) ? { range: faixa } : {}) },
        redirect: "error",
        signal: AbortSignal.timeout(video ? 30_000 : 10_000),
        cache: "no-store",
      });
    } catch {
      return new Response(null, { status: 504 });
    }
    if (resposta.ok || (resposta.status !== 400 && resposta.status !== 404)) break;
  }
  if (!resposta) return new Response(null, { status: 404 });
  if (!resposta.ok || !resposta.body) return new Response(null, { status: resposta.status === 400 || resposta.status === 404 ? 404 : 502 });
  const repassar = video ? Object.fromEntries(["content-length", "content-range", "accept-ranges"].flatMap((k) => (resposta.headers.get(k) ? [[k, resposta.headers.get(k)!]] : []))) : {};
  return new Response(resposta.body, {
    status: video && resposta.status === 206 ? 206 : 200,
    headers: {
      ...repassar,
      "content-type": video ? "video/mp4" : "image/png",
      // fica no aparelho de quem entrou, nunca num cache compartilhado
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
