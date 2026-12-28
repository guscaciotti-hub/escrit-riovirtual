"use server";

import { buscarNoCerebro, lerConteudoDaArea, limparTermo } from "@/lib/conteudo-areas";
import type { LeituraReator } from "@/lib/reator";
import type { ConteudoArea } from "@/lib/tipos";
import { lerReator } from "./dados";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * Leituras do Cérebro pedidas pela tela depois que ela abre: o conteúdo de
 * uma área quando ela é tocada, e a busca. Só leem; cada uma confere a sessão
 * antes de tocar no banco.
 */

/** Os blocos do Reator, lidos só quando a vista Reator está na tela. */
export async function lerBlocosDoReator(): Promise<LeituraReator> {
  return lerReator();
}

export async function lerArea(areaId: string): Promise<ConteudoArea> {
  await exigirSessao();
  if (typeof areaId !== "string" || !/^[a-z]{1,30}$/.test(areaId)) return { ok: false, mensagem: "Área desconhecida." };
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, mensagem: "O escritório não está configurado." };
  return lerConteudoDaArea({ url: amb.supabaseUrl, chave: amb.supabaseChave }, areaId, new Date());
}

export async function buscar(termo: string): Promise<ConteudoArea> {
  await exigirSessao();
  const limpo = limparTermo(termo);
  if (!limpo) return { ok: false, mensagem: "Digite pelo menos 2 letras." };
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, mensagem: "O escritório não está configurado." };
  return buscarNoCerebro({ url: amb.supabaseUrl, chave: amb.supabaseChave }, limpo, new Date());
}
