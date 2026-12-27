import { encerrarSessao } from "@/server/sessao";

/**
 * Fecha a sessão por um endereço que não muda de uma publicação para outra.
 *
 * O caminho normal é a ação `sair` (entrar/acoes.ts). O código que o Next dá a
 * ela pode mudar quando uma versão nova é publicada, e aí a página que estava
 * aberta não consegue mais chamá-la: o botão Sair usa este endereço.
 *
 * Só aceita POST, e só chega aqui quem tem sessão (a portaria recusa os outros).
 * Outro site não consegue chamar por conta própria: o cookie de sessão não
 * acompanha envios vindos de fora (`sameSite: "lax"`).
 */
export async function POST(): Promise<Response> {
  await encerrarSessao();
  return new Response(null, { status: 204 });
}
