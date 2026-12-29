/**
 * Porteiro do escritório: roda antes de qualquer página.
 *
 * Sem sessão válida, tudo é mandado para a tela de entrada. Ficam de fora só
 * os arquivos de /_next/static (CSS, JavaScript e fontes, que a tela de
 * entrada precisa carregar) e o ícone do site.
 *
 * Esta é a primeira barreira, não a única: cada leitura do banco confere a
 * sessão de novo antes de começar.
 */
import { NextResponse, type NextRequest } from "next/server";
import { temSessao } from "./lib/sessao-ambiente.ts";

const ENTRADA = "/entrar";
// Só o que existe de verdade (src/app e public): um caminho liberado sem arquivo cairia na página de "não existe" sem passar pela portaria.
// O manifest, o service worker e os ícones do app ficam abertos: o celular os busca para instalar, e nenhum tem dado do banco.
const ICONES = new Set(["/icon.svg", "/apple-icon.png", "/manifest.webmanifest", "/sw.js", "/icones/icone-192.png", "/icones/icone-512.png"]);

function variaveis() {
  return {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ESCRITORIO_SENHA_HASH: process.env.ESCRITORIO_SENHA_HASH,
  };
}

export async function proxy(request: NextRequest) {
  const caminho = request.nextUrl.pathname;
  if (ICONES.has(caminho)) return NextResponse.next();

  // Só no `next dev`: as rotas internas de desenvolvimento não passam pela portaria.
  if (process.env.NODE_ENV === "development" && (caminho.startsWith("/_next/") || caminho.startsWith("/__nextjs"))) {
    return NextResponse.next();
  }

  const leitura = request.method === "GET" || request.method === "HEAD";
  const logado = await temSessao(variaveis(), (nome) => request.cookies.get(nome)?.value, Math.floor(Date.now() / 1000));

  if (caminho === ENTRADA) {
    // Quem já entrou não precisa ver a tela de entrada. O envio da senha (POST) sempre passa.
    if (logado && leitura) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }

  if (logado) {
    // HEAD só pergunta se o site responde: é como o Next descobre que a internet
    // voltou (`useOffline` em next.config.ts). Montar a página para isso leria o
    // banco inteiro e jogaria a resposta fora.
    return request.method === "HEAD" ? new NextResponse(null, { status: 204 }) : NextResponse.next();
  }
  if (leitura) return NextResponse.redirect(new URL(ENTRADA, request.url));
  // Envio de dados sem sessão: recusa sem redirecionar, para o pedido não ser repetido em outra rota.
  return new NextResponse(null, { status: 401 });
}

// Precisa ser texto fixo: o Next lê este valor no build.
export const config = { matcher: ["/((?!_next/static/).*)"] };
