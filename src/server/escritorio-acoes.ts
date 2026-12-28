"use server";

import { refresh } from "next/cache";
import { DESEMPENHOS, type Desempenho } from "@/lib/escritorio";
import { acrescentarOrigem } from "@/lib/origem";
import { lerLinhas, type AcessoBanco } from "@/lib/postgrest";
import { alterar } from "@/lib/postgrest-escrita";
import { ETAPAS } from "@/lib/salas";
import type { Etapa } from "@/lib/tipos";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * O que o escritório grava: só colunas de cerebro_participantes (etapa,
 * status, desempenho, motivo, link do chat e origem), sempre de um
 * participante pelo id. Toda ação confere a sessão e cada valor recebido.
 */

export type Resultado = { ok: true } | { ok: false; erro: string };

export interface MudancaDoBoneco {
  etapa: string;
  status: Etapa;
  desempenho: Desempenho | null;
  motivo: string;
  link: string;
}

async function acesso(): Promise<AcessoBanco | string> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return "O escritório não está configurado.";
  return { url: amb.supabaseUrl, chave: amb.supabaseChave };
}

const idValido = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const curto = (v: unknown, limite: number) => (typeof v === "string" ? v.trim().slice(0, limite) : "");

export async function salvarBoneco(id: number, mudanca: MudancaDoBoneco): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id) || typeof mudanca !== "object" || mudanca === null) return { ok: false, erro: "Boneco inválido." };
  if (!(ETAPAS as readonly unknown[]).includes(mudanca.status)) return { ok: false, erro: "Escolha o status." };
  if (mudanca.desempenho !== null && !(DESEMPENHOS as readonly unknown[]).includes(mudanca.desempenho)) return { ok: false, erro: "Desempenho inválido." };
  const link = curto(mudanca.link, 2000);
  if (link && !/^https?:\/\/[^\s]+$/i.test(link)) return { ok: false, erro: "O link do chat precisa começar com https://" };
  const escrita = await alterar(banco, "cerebro_participantes", id, {
    etapa: curto(mudanca.etapa, 200) || null,
    status: mudanca.status,
    desempenho: mudanca.desempenho,
    motivo_desempenho: curto(mudanca.motivo, 500) || null,
    url_chat: link || null,
    atualizado_em: new Date().toISOString(),
  });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/**
 * Dá dono a um registro da bandeja "Sem dono": acrescenta a origem dele na
 * coluna origem do participante escolhido, para os próximos caírem sozinhos.
 */
export async function darDono(participanteId: number, origem: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const nome = curto(origem, 200);
  if (!idValido(participanteId) || !nome || nome.includes(",")) return { ok: false, erro: "Origem inválida." };
  const lido = await lerLinhas(banco, "cerebro_participantes", { select: "id,origem", filtros: { id: `eq.${participanteId}` }, order: "id.asc", limit: 1 });
  const atual = lido.ok ? lido.valor[0] : undefined;
  if (!atual) return { ok: false, erro: "Não achei esse participante." };
  const escrita = await alterar(banco, "cerebro_participantes", participanteId, {
    origem: acrescentarOrigem(typeof atual.origem === "string" ? atual.origem : null, nome),
    atualizado_em: new Date().toISOString(),
  });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}
