"use server";

import { refresh } from "next/cache";
import { linkValido } from "@/lib/james";
import { lerLinhas } from "@/lib/postgrest";
import { alterar, inserir } from "@/lib/postgrest-escrita";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

export type Resultado = { ok: true } | { ok: false; erro: string };

/** Guarda o link do projeto James no Claude (uma linha só em cerebro_james_config). */
export async function salvarLinkDoJames(link: string): Promise<Resultado> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, erro: "Falta configurar o escritório." };
  const banco = { url: amb.supabaseUrl, chave: amb.supabaseChave };
  const valido = linkValido(link);
  if (!valido || valido.length > 500) return { ok: false, erro: "Cole um link que comece com https://." };
  const lido = await lerLinhas(banco, "cerebro_james_config", { select: "id", order: "id.asc", limit: 1 });
  if (!lido.ok) return { ok: false, erro: lido.erro.tipo === "tabela-nao-encontrada" ? "As tabelas do James ainda não foram criadas no banco." : lido.erro.mensagem };
  const campos = { link_conversa: valido, atualizado_em: new Date().toISOString() };
  const atual = lido.valor[0]?.id;
  const escrita = typeof atual === "number" ? await alterar(banco, "cerebro_james_config", atual, campos) : await inserir(banco, "cerebro_james_config", campos);
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}
