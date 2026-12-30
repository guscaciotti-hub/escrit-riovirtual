"use server";

import { refresh } from "next/cache";
import { eUuid, faixaDoValor, logoSeguro, posicaoNaSala, SALAS_DO_ESCRITORIO, sentarPorFaixa, type Faixa } from "@/lib/escritorio";
import { acrescentarOrigem, origensEscritas } from "@/lib/origem";
import { lerLinhas, type AcessoBanco } from "@/lib/postgrest";
import { alterar, apagar, apagarPorCliente, gravarPorCliente, inserir } from "@/lib/postgrest-escrita";
import { ETAPAS } from "@/lib/salas";
import type { Etapa } from "@/lib/tipos";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * O que o escritório grava: cerebro_participantes (a lista de bonecos,
 * tabela do próprio escritório), e, da sala Clientes, a cadeira e o logo de
 * cada cliente (cerebro_cadeiras_clientes e cerebro_logos_clientes) e, da
 * Retenção, a marcação manual de saúde (cerebro_marcacoes_clientes). A tabela
 * clientes é só lida. Toda ação confere a sessão e cada valor
 * recebido; alterar e apagar são sempre de um participante pelo id.
 */

export type Resultado = { ok: true } | { ok: false; erro: string };

async function acesso(): Promise<AcessoBanco | string> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return "O escritório não está configurado.";
  return { url: amb.supabaseUrl, chave: amb.supabaseChave };
}

const idValido = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const curto = (v: unknown, limite: number) => (typeof v === "string" ? v.trim().slice(0, limite) : "");

/** Guarda só o link do chat de um boneco (o painel é só leitura; etapa e desempenho quem grava é o James). */
export async function salvarLinkDoChat(id: number, endereco: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!idValido(id)) return { ok: false, erro: "Boneco inválido." };
  const link = curto(endereco, 2000);
  if (!/^https?:\/\/[^\s]+$/i.test(link)) return { ok: false, erro: "O link do chat precisa começar com https://" };
  const escrita = await alterar(banco, "cerebro_participantes", id, { url_chat: link, atualizado_em: new Date().toISOString() });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  refresh();
  return { ok: true };
}

/** Os clientes ativos (só o id) e as cadeiras salvas, para mexer nas posições. */
async function lerCadeiras(banco: AcessoBanco) {
  const [ativos, salvas] = await Promise.all([
    lerLinhas(banco, "clientes", { select: "id,valor_mensal", filtros: { status: "eq.ativo" }, order: "created_at.asc,id.asc", limit: 2000 }),
    lerLinhas(banco, "cerebro_cadeiras_clientes", { select: "cliente_id,posicao", order: "posicao.asc", limit: 500 }),
  ]);
  if (!ativos.ok || !salvas.ok) return null;
  const clientes = ativos.valor
    .filter((c) => eUuid(c.id))
    .map((c) => {
      const v = c.valor_mensal === null || c.valor_mensal === undefined ? null : Number(c.valor_mensal);
      return { id: c.id as string, faixa: faixaDoValor(v === null || Number.isFinite(v) ? v : 0).faixa };
    });
  const mapa = new Map<string, number>();
  for (const { cliente_id, posicao } of salvas.valor) if (eUuid(cliente_id) && typeof posicao === "number") mapa.set(cliente_id, posicao);
  return { clientes, salvas: mapa };
}

/**
 * Leva um cliente para outra cadeira da sala Clientes, dentro da faixa dele
 * (A, B ou C). Se a cadeira tem alguém, os dois trocam de lugar. Grava o
 * lugar de cada um dentro da faixa, a sala inteira de novo, para ninguém
 * mudar de lugar sem querer.
 */
export async function moverCliente(clienteId: string, posicao: number): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!eUuid(clienteId) || !Number.isSafeInteger(posicao) || posicao < 1 || posicao > 200) return { ok: false, erro: "Cadeira inválida." };
  const lido = await lerCadeiras(banco);
  if (!lido) return { ok: false, erro: "Não deu para ler a sala Clientes agora." };
  const eu = lido.clientes.find((c) => c.id === clienteId);
  if (!eu) return { ok: false, erro: "Esse cliente não está ativo." };
  const atual = sentarPorFaixa(lido.clientes, lido.salvas);
  const naSala = (c: { id: string; faixa: Faixa }) => posicaoNaSala(c.faixa, atual.naFaixa.get(c.id)!, atual.lugares);
  const de = naSala(eu);
  if (de === posicao) return { ok: true };
  const inicio = posicaoNaSala(eu.faixa, 0, atual.lugares);
  if (posicao <= inicio || posicao > inicio + atual.lugares[eu.faixa]) return { ok: false, erro: `Arraste só dentro da faixa ${eu.faixa}: a faixa muda sozinha pelo valor mensal.` };
  const nova = new Map(atual.naFaixa);
  for (const c of lido.clientes) if (c.faixa === eu.faixa && naSala(c) === posicao) nova.set(c.id, de - inicio);
  nova.set(clienteId, posicao - inicio);
  const agora = new Date().toISOString();
  const antigas = [...lido.salvas.keys()];
  if (antigas.length) {
    const apagou = await apagarPorCliente(banco, "cerebro_cadeiras_clientes", antigas);
    if (!apagou.ok) return { ok: false, erro: apagou.mensagem };
  }
  const gravou = await gravarPorCliente(banco, "cerebro_cadeiras_clientes", [...nova].map(([cliente_id, p]) => ({ cliente_id, posicao: p, atualizado_em: agora })));
  if (!gravou.ok) return { ok: false, erro: gravou.mensagem };
  refresh();
  return { ok: true };
}

/** Guarda o logo de um cliente (link https ou imagem já reduzida); vazio tira o logo. */
export async function salvarLogoDoCliente(clienteId: string, logo: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!eUuid(clienteId)) return { ok: false, erro: "Cliente inválido." };
  if (typeof logo === "string" && logo.trim() === "") {
    const apagou = await apagarPorCliente(banco, "cerebro_logos_clientes", [clienteId]);
    if (!apagou.ok) return { ok: false, erro: apagou.mensagem };
    refresh();
    return { ok: true };
  }
  const seguro = logoSeguro(logo);
  if (!seguro) return { ok: false, erro: "Cole um link que comece com https:// ou uma imagem (PNG, JPG ou WebP)." };
  const gravou = await gravarPorCliente(banco, "cerebro_logos_clientes", [{ cliente_id: clienteId, logo_url: seguro, atualizado_em: new Date().toISOString() }]);
  if (!gravou.ok) return { ok: false, erro: gravou.mensagem };
  refresh();
  return { ok: true };
}

/**
 * Marca à mão a saúde de um cliente (sala Retenção): verde, amarelo ou
 * vermelho, com motivo. Vale acima do automático até ser tirada (cor null).
 */
export async function marcarSaudeDoCliente(clienteId: string, cor: string | null, motivo: string): Promise<Resultado> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!eUuid(clienteId)) return { ok: false, erro: "Cliente inválido." };
  if (cor === null) {
    const apagou = await apagarPorCliente(banco, "cerebro_marcacoes_clientes", [clienteId]);
    if (!apagou.ok) return { ok: false, erro: apagou.mensagem };
    refresh();
    return { ok: true };
  }
  if (cor !== "verde" && cor !== "amarelo" && cor !== "vermelho") return { ok: false, erro: "Escolha verde, amarelo ou vermelho." };
  const gravou = await gravarPorCliente(banco, "cerebro_marcacoes_clientes", [{ cliente_id: clienteId, cor, motivo: curto(motivo, 200), atualizado_em: new Date().toISOString() }]);
  if (!gravou.ok) return { ok: false, erro: gravou.mensagem.includes("cerebro_marcacoes_clientes") || /relation|schema cache/i.test(gravou.mensagem) ? "A tabela de marcações ainda não existe no banco (falta rodar o SQL)." : gravou.mensagem };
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
