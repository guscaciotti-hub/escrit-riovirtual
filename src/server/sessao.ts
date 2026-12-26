import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { temSessao } from "@/lib/sessao-ambiente";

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
 * É a primeira linha de toda página protegida, de toda leitura do banco e de
 * toda ação. Tem de ficar fora de try/catch, porque o redirecionamento é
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
