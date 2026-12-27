"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { conferirSenha, TAMANHO_MAXIMO_SENHA } from "@/lib/senha";
import {
  aparelhoConhecido,
  chaveDeSessao,
  nomeDoCookieDeAparelho,
  nomeDoCookieParaGravar,
  pedidoEhHttps,
} from "@/lib/sessao-ambiente";
import { DURACAO_APARELHO_S, DURACAO_SESSAO_S, emitirMarcaDeAparelho, emitirToken } from "@/lib/sessao-token";
import { lerAmbiente } from "@/server/ambiente";
import { encerrarSessao } from "@/server/sessao";
import { anotarAcerto, pedirVez } from "@/server/tentativas";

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
  const jarro = await cookies();
  const endereco = cabecalhos.get("x-real-ip")?.trim() || cabecalhos.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
  const agora = Date.now();
  const agoraS = Math.floor(agora / 1000);
  const chave = await chaveDeSessao(amb.supabaseChave, amb.senha.texto);
  const aparelho = await aparelhoConhecido(chave, (nome) => jarro.get(nome)?.value, agoraS);

  // Daqui até a reserva da tentativa não há espera: o limite vale também para pedidos simultâneos.
  const espera = pedirVez(endereco, aparelho, agora);
  if (espera) return { erro: espera };

  if (!(await conferirSenha(senha, amb.senha.hash))) return { erro: "Senha incorreta." };
  anotarAcerto(endereco, aparelho);

  const https = pedidoEhHttps(cabecalhos.get("x-forwarded-proto"));
  const marcas = { httpOnly: true, secure: https, sameSite: "lax", path: "/" } as const;
  jarro.set(nomeDoCookieParaGravar(https), await emitirToken(chave, agoraS), { ...marcas, maxAge: DURACAO_SESSAO_S });
  // Marca de aparelho conhecido: não abre nada, só separa este navegador dos desconhecidos no freio de tentativas.
  jarro.set(nomeDoCookieDeAparelho(https), await emitirMarcaDeAparelho(chave, agoraS), { ...marcas, maxAge: DURACAO_APARELHO_S });

  redirect("/");
}

/** O botão Sair. Existe também num endereço fixo, para páginas de uma versão anterior: ver app/sair/route.ts. */
export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect("/entrar");
}
