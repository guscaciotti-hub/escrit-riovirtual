"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { conferirSenha, TAMANHO_MAXIMO_SENHA } from "@/lib/senha";
import { chaveDeSessao, COOKIE_SEGURO, COOKIES_DE_SESSAO, nomeDoCookieParaGravar, pedidoEhHttps } from "@/lib/sessao-ambiente";
import { DURACAO_SESSAO_S, emitirToken } from "@/lib/sessao-token";
import { lerAmbiente } from "@/server/ambiente";
import { anotarConferencia, anotarFalha, limparFalhas, motivoParaEsperar } from "@/server/tentativas";

export type EstadoEntrar = { erro: string } | undefined;

/**
 * Confere a senha e abre a sessão.
 *
 * É a única ação que roda sem sessão. Devolve só um texto de erro: nunca o
 * hash, o token ou qualquer valor de configuração.
 */
export async function entrar(_anterior: EstadoEntrar, formData: FormData): Promise<EstadoEntrar> {
  const senha = formData.get("senha");
  if (typeof senha !== "string" || senha.length === 0) return { erro: "Digite a senha." };
  if ([...senha].length > TAMANHO_MAXIMO_SENHA) return { erro: "Senha incorreta." };

  const amb = lerAmbiente();
  if (!amb.ok) return { erro: "O escritório ainda não está configurado. Recarregue a página para ver o que falta." };

  const cabecalhos = await headers();
  const endereco = cabecalhos.get("x-real-ip")?.trim() || cabecalhos.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
  const agora = Date.now();

  const espera = motivoParaEsperar(endereco, agora);
  if (espera) return { erro: espera };

  anotarConferencia(agora);
  if (!(await conferirSenha(senha, amb.senha.hash))) {
    anotarFalha(endereco, agora);
    return { erro: "Senha incorreta." };
  }
  limparFalhas(endereco);

  const https = pedidoEhHttps(cabecalhos.get("x-forwarded-proto"));
  const chave = await chaveDeSessao(amb.supabaseChave, amb.senha.texto);
  const token = await emitirToken(chave, Math.floor(agora / 1000));
  const jarro = await cookies();
  jarro.set(nomeDoCookieParaGravar(https), token, {
    httpOnly: true,
    secure: https,
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });

  redirect("/");
}

/** Fecha a sessão neste aparelho. */
export async function sair(): Promise<void> {
  const jarro = await cookies();
  // Apaga gravando o cookie vencido com as mesmas marcas de quando foi criado.
  // O navegador recusa qualquer alteração no cookie de prefixo __Host- que não venha marcada como segura.
  for (const nome of COOKIES_DE_SESSAO) {
    jarro.set(nome, "", { httpOnly: true, secure: nome === COOKIE_SEGURO, sameSite: "lax", path: "/", maxAge: 0 });
  }
  redirect("/entrar");
}
