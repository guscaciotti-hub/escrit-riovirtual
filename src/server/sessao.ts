import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SEGURO, COOKIES_DE_SESSAO, temSessao } from "@/lib/sessao-ambiente";

function variaveis() {
  return {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ESCRITORIO_SENHA_HASH: process.env.ESCRITORIO_SENHA_HASH,
  };
}

/** true quando o pedido atual traz uma sessão válida. */
export async function haSessao(): Promise<boolean> {
  const jarro = await cookies();
  return temSessao(variaveis(), (nome) => jarro.get(nome)?.value, Math.floor(Date.now() / 1000));
}

/**
 * Confere a sessão e manda para a tela de entrada quem não tem.
 *
 * É a primeira linha de toda leitura do banco e de toda ação que não seja
 * entrar ou sair. Tem de ficar fora de try/catch, porque o redirecionamento é
 * feito lançando uma exceção.
 *
 * O `await io()` garante que nada daqui para baixo roda quando o Next
 * prepara a página com antecedência (no build ou ao pré-carregar um link):
 * só um pedido de verdade chega à conferência e à leitura do banco.
 */
export const exigirSessao = cache(async (): Promise<void> => {
  await io();
  if (!(await haSessao())) redirect("/entrar");
});

/** Fecha a sessão neste aparelho. A marca de aparelho conhecido fica: ela não abre nada. */
export async function encerrarSessao(): Promise<void> {
  const jarro = await cookies();
  // Apaga gravando o cookie vencido com as mesmas marcas de quando foi criado.
  // O navegador recusa qualquer alteração no cookie de prefixo __Host- que não venha marcada como segura.
  for (const nome of COOKIES_DE_SESSAO) {
    jarro.set(nome, "", { httpOnly: true, secure: nome === COOKIE_SEGURO, sameSite: "lax", path: "/", maxAge: 0 });
  }
}
