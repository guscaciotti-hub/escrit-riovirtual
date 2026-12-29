"use server";

import { refresh } from "next/cache";
import { DESEMPENHOS, SALAS_DO_ESCRITORIO, type Desempenho } from "@/lib/escritorio";
import { acrescentarOrigem, origensEscritas } from "@/lib/origem";
import { lerLinhas, type AcessoBanco } from "@/lib/postgrest";
import { alterar, apagar, inserir } from "@/lib/postgrest-escrita";
import { ETAPAS } from "@/lib/salas";
import type { Etapa } from "@/lib/tipos";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * O que o escritório grava: só cerebro_participantes (a lista de bonecos,
 * tabela do próprio escritório). Toda ação confere a sessão e cada valor
 * recebido; alterar e apagar são sempre de um participante pelo id.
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

/** Nome, sala, mesa, bloco e os nomes de origem de um boneco. */
export interface CadastroDoBoneco {
  nome: string;
  sala: string;
  mesa: string;
  blocoId: number | null;
  /** Os nomes de origem, separados por vírgula. */
  origem: string;
  /** Só ao criar: o link do chat e o status inicial (padrão: ideia). */
  link?: string;
  status?: Etapa;
}

function conferirCadastro(c: CadastroDoBoneco): { erro: string } | { linha: Record<string, unknown> } {
  if (typeof c !== "object" || c === null) return { erro: "Cadastro inválido." };
  const nome = curto(c.nome, 120);
  if (!nome) return { erro: "Dê um nome ao boneco." };
  if (!(SALAS_DO_ESCRITORIO as readonly unknown[]).includes(c.sala)) return { erro: "Escolha a sala." };
  if (c.blocoId !== null && !idValido(c.blocoId)) return { erro: "Bloco inválido." };
  // a origem sempre inclui o próprio nome, para o boneco receber o que for gravado com ele
  const origens = origensEscritas(typeof c.origem === "string" ? c.origem : "");
  const origem = [nome, ...origens].reduce<string>((todas, o) => acrescentarOrigem(todas, o.slice(0, 200)), "");
  return { linha: { nome, sala: c.sala, mesa: curto(c.mesa, 120) || null, bloco_id: c.blocoId, origem } };
}

async function proximaOrdem(banco: AcessoBanco, sala: string): Promise<number> {
  const lido = await lerLinhas(banco, "cerebro_participantes", { select: "ordem", filtros: { sala: `eq.${sala}` }, order: "ordem.desc", limit: 1 });
  const ultima = lido.ok ? lido.valor[0]?.ordem : undefined;
  return (typeof ultima === "number" ? ultima : 0) + 1;
}

export async function criarBoneco(cadastro: CadastroDoBoneco): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const conferido = conferirCadastro(cadastro);
  if ("erro" in conferido) return { ok: false, erro: conferido.erro };
  const link = curto(cadastro.link, 2000);
  if (link && !/^https?:\/\/[^\s]+$/i.test(link)) return { ok: false, erro: "O link do chat precisa começar com https://" };
  const status = cadastro.status === undefined ? "ideia" : cadastro.status;
  if (!(ETAPAS as readonly unknown[]).includes(status)) return { ok: false, erro: "Escolha o status." };
  const ordem = await proximaOrdem(banco, String(conferido.linha.sala));
  const escrita = await inserir(banco, "cerebro_participantes", { ...conferido.linha, ordem, status, url_chat: link || null, atualizado_em: new Date().toISOString() });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

export async function salvarCadastro(id: number, cadastro: CadastroDoBoneco): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id)) return { ok: false, erro: "Boneco inválido." };
  const conferido = conferirCadastro(cadastro);
  if ("erro" in conferido) return { ok: false, erro: conferido.erro };
  const lido = await lerLinhas(banco, "cerebro_participantes", { select: "id,sala", filtros: { id: `eq.${id}` }, order: "id.asc", limit: 1 });
  const atual = lido.ok ? lido.valor[0] : undefined;
  if (!atual) return { ok: false, erro: "Não achei esse boneco." };
  // mudou de sala: vai para a última mesa da sala nova
  const mudou = atual.sala !== conferido.linha.sala;
  const escrita = await alterar(banco, "cerebro_participantes", id, {
    ...conferido.linha,
    ...(mudou ? { ordem: await proximaOrdem(banco, String(conferido.linha.sala)) } : {}),
    atualizado_em: new Date().toISOString(),
  });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/** Tira o boneco do escritório. Os registros dele continuam no banco; com a origem sem dono, vão para a bandeja Sem dono. */
export async function tirarBoneco(id: number): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id)) return { ok: false, erro: "Boneco inválido." };
  const escrita = await apagar(banco, "cerebro_participantes", id);
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

const salaValida = (v: unknown): v is string => (SALAS_DO_ESCRITORIO as readonly unknown[]).includes(v);

async function lerSalas(banco: AcessoBanco, id: number): Promise<{ sala: string; convidado: string[] } | null> {
  const lido = await lerLinhas(banco, "cerebro_participantes", { select: "id,sala,salas_convidado", filtros: { id: `eq.${id}` }, order: "id.asc", limit: 1 });
  const p = lido.ok ? lido.valor[0] : undefined;
  if (!p || typeof p.sala !== "string") return null;
  const convidado = Array.isArray(p.salas_convidado) ? p.salas_convidado.filter((x): x is string => typeof x === "string") : [];
  return { sala: p.sala, convidado };
}

/** Senta o boneco também nesta sala, como convidado. Os registros continuam contando só na sala principal. */
export async function convidarParaSala(id: number, sala: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id) || !salaValida(sala)) return { ok: false, erro: "Sala inválida." };
  const atual = await lerSalas(banco, id);
  if (!atual) return { ok: false, erro: "Não achei esse boneco." };
  if (atual.sala === sala) return { ok: false, erro: "Esta já é a sala principal dele." };
  if (atual.convidado.includes(sala)) return { ok: true };
  const escrita = await alterar(banco, "cerebro_participantes", id, { salas_convidado: [...atual.convidado, sala], atualizado_em: new Date().toISOString() });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/** Tira o convidado desta sala. Na sala principal não se tira: muda de sala ou arquiva. */
export async function tirarDaSala(id: number, sala: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id) || !salaValida(sala)) return { ok: false, erro: "Sala inválida." };
  const atual = await lerSalas(banco, id);
  if (!atual) return { ok: false, erro: "Não achei esse boneco." };
  if (atual.sala === sala) return { ok: false, erro: "Esta é a sala principal dele: mova para outra sala ou arquive." };
  const escrita = await alterar(banco, "cerebro_participantes", id, { salas_convidado: atual.convidado.filter((s) => s !== sala), atualizado_em: new Date().toISOString() });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/** Muda a sala principal; se ele era convidado na sala nova, deixa de ser. Vai para a última mesa. */
export async function moverParaSala(id: number, sala: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id) || !salaValida(sala)) return { ok: false, erro: "Sala inválida." };
  const atual = await lerSalas(banco, id);
  if (!atual) return { ok: false, erro: "Não achei esse boneco." };
  if (atual.sala === sala) return { ok: true };
  const escrita = await alterar(banco, "cerebro_participantes", id, {
    sala,
    ordem: await proximaOrdem(banco, sala),
    salas_convidado: atual.convidado.filter((s) => s !== sala),
    atualizado_em: new Date().toISOString(),
  });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/** Arquiva (some do mapa e das contas, os registros continuam dele) ou restaura. */
export async function arquivarBoneco(id: number, arquivado: boolean): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id) || typeof arquivado !== "boolean") return { ok: false, erro: "Boneco inválido." };
  const escrita = await alterar(banco, "cerebro_participantes", id, { arquivado, atualizado_em: new Date().toISOString() });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

export interface MudancaDaMeta {
  valorMeta: number;
  ativa: boolean;
  subidaMensal: number | null;
  teto: number | null;
}

const valorOk = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e9;

/** Muda o valor, a subida, o teto ou se a meta está ativa. Sala e indicador não mudam pela tela. */
export async function salvarMeta(id: number, m: MudancaDaMeta): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id) || typeof m !== "object" || m === null || typeof m.ativa !== "boolean") return { ok: false, erro: "Meta inválida." };
  if (!valorOk(m.valorMeta)) return { ok: false, erro: "O valor da meta precisa ser um número de 0 para cima." };
  if ((m.subidaMensal !== null && !valorOk(m.subidaMensal)) || (m.teto !== null && !valorOk(m.teto))) return { ok: false, erro: "Subida e teto precisam ser números de 0 para cima." };
  const escrita = await alterar(banco, "cerebro_metas", id, { valor_meta: m.valorMeta, ativa: m.ativa, subida_mensal: m.subidaMensal, teto: m.teto });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}
