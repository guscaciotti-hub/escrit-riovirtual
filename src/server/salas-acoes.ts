"use server";

import { refresh } from "next/cache";
import { lerLinhas, type AcessoBanco } from "@/lib/postgrest";
import { alterar, apagar, inserir, type Escrita } from "@/lib/postgrest-escrita";
import { ESTADOS_SALA, ETAPAS, TIPOS_ITEM, TIPOS_LINK } from "@/lib/salas";
import type { TipoItem, TipoLink } from "@/lib/tipos";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * O que a página de uma sala grava no banco.
 *
 * Toda ação confere a sessão antes de qualquer coisa, confere cada valor que
 * chega do navegador e só grava nas tabelas do escritório (ver
 * lib/postgrest-escrita.ts). Depois de gravar, a página é lida de novo.
 */

export type Resultado = { ok: true } | { ok: false; erro: string };

/** Origem dos registros criados pela tela. */
const ORIGEM = "Escritório Virtual";
const LIMITE_TEXTO = 2000;

async function acesso(): Promise<AcessoBanco | string> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return "O escritório não está configurado.";
  return { url: amb.supabaseUrl, chave: amb.supabaseChave };
}

function id(valor: unknown): number | null {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0 ? valor : null;
}

function texto(valor: unknown, limite = LIMITE_TEXTO): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return limpo.length > 0 && limpo.length <= limite ? limpo : null;
}

function fim(escrita: Escrita): Resultado {
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/** Próximo número de ordem para pôr um item ou link no fim da lista. */
async function proximaOrdem(banco: AcessoBanco, tabela: "cerebro_itens" | "cerebro_links", salaId: number): Promise<number> {
  const lida = await lerLinhas(banco, tabela, { select: "ordem", filtros: { sala_id: `eq.${salaId}` }, order: "ordem.desc.nullslast", limit: 1 });
  const maior = lida.ok ? lida.valor[0]?.ordem : null;
  return typeof maior === "number" ? maior + 1 : 1;
}

export async function adicionarItem(salaId: number, tipo: TipoItem, valor: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const sala = id(salaId);
  const conteudo = texto(valor);
  if (!sala || !TIPOS_ITEM.includes(tipo) || !conteudo) return { ok: false, erro: "Escreva o texto do item." };
  const ordem = await proximaOrdem(banco, "cerebro_itens", sala);
  return fim(await inserir(banco, "cerebro_itens", { sala_id: sala, tipo, texto: conteudo, ordem, resolvido: false }));
}

export async function editarItem(itemId: number, valor: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const item = id(itemId);
  const conteudo = texto(valor);
  if (!item || !conteudo) return { ok: false, erro: "O item não pode ficar vazio." };
  return fim(await alterar(banco, "cerebro_itens", item, { texto: conteudo, updated_at: new Date().toISOString() }));
}

export async function apagarItem(itemId: number): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const item = id(itemId);
  if (!item) return { ok: false, erro: "Item inválido." };
  return fim(await apagar(banco, "cerebro_itens", item));
}

export async function marcarResolvido(itemId: number, resolvido: boolean): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const item = id(itemId);
  if (!item || typeof resolvido !== "boolean") return { ok: false, erro: "Item inválido." };
  return fim(await alterar(banco, "cerebro_itens", item, { resolvido, updated_at: new Date().toISOString() }));
}

/**
 * Registra a decisão de um item que faltava decidir: grava um registro do
 * tipo decisão na linha do tempo e passa o item para "já decidido", com a
 * decisão junto.
 */
export async function decidirItem(salaId: number, itemId: number, pergunta: string, valor: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const sala = id(salaId);
  const item = id(itemId);
  const questao = texto(pergunta);
  const decisao = texto(valor);
  if (!sala || !item || !questao || !decisao) return { ok: false, erro: "Escreva a decisão." };
  const registro = await inserir(banco, "cerebro_registros", { sala_id: sala, origem: ORIGEM, tipo: "decisao", texto: `${questao}: ${decisao}` });
  if (!registro.ok) return { ok: false, erro: registro.mensagem };
  const ordem = await proximaOrdem(banco, "cerebro_itens", sala);
  return fim(
    await alterar(banco, "cerebro_itens", item, {
      tipo: "definido",
      texto: `${questao}: ${decisao}`.slice(0, LIMITE_TEXTO),
      resolvido: true,
      ordem,
      updated_at: new Date().toISOString(),
    }),
  );
}

export async function mudarEstado(salaId: number, estado: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const sala = id(salaId);
  if (!sala || !(ESTADOS_SALA as readonly string[]).includes(estado)) return { ok: false, erro: "Estado inválido." };
  return fim(await alterar(banco, "cerebro_salas", sala, { estado, updated_at: new Date().toISOString() }));
}

export async function adicionarLink(salaId: number, titulo: string, url: string, tipo: TipoLink): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const sala = id(salaId);
  const nome = texto(titulo, 120);
  const endereco = texto(url, 2000);
  if (!sala || !nome) return { ok: false, erro: "Dê um nome ao link." };
  if (!endereco || !/^https?:\/\/[^\s]+$/i.test(endereco) || !URL.canParse(endereco)) return { ok: false, erro: "O endereço precisa começar com https://" };
  if (!TIPOS_LINK.includes(tipo)) return { ok: false, erro: "Tipo de link inválido." };
  const ordem = await proximaOrdem(banco, "cerebro_links", sala);
  return fim(await inserir(banco, "cerebro_links", { sala_id: sala, titulo: nome, url: endereco, tipo, ordem }));
}

export async function apagarLink(linkId: number): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const link = id(linkId);
  if (!link) return { ok: false, erro: "Link inválido." };
  return fim(await apagar(banco, "cerebro_links", link));
}

export async function mudarEtapa(salaId: number, etapa: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const sala = id(salaId);
  if (!sala || !(ETAPAS as readonly string[]).includes(etapa)) return { ok: false, erro: "Etapa inválida." };
  return fim(await alterar(banco, "cerebro_salas", sala, { etapa, updated_at: new Date().toISOString() }));
}
