/**
 * Leitura do escritório em pixel art: um boneco por participante
 * (cerebro_participantes), com os registros que caem nele pela origem, o
 * sinal de dias parado, as ligações entre salas e a bandeja "Sem dono".
 * Só leitura; o que a tela grava fica em server/escritorio-acoes.ts.
 */
import { formatarDataHora, formatarHora, lerDataDoBanco } from "./formato.ts";
import { BLOCOS_DE_REGISTRO, normalizarOrigem, origensEscritas, separarOrigens } from "./origem.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";
import { ETAPAS, TIPOS_REGISTRO } from "./salas.ts";
import type { Etapa, FalhaGeral, TipoRegistro } from "./tipos.ts";

/** ok: registro nos últimos 7 dias; atencao: 7 a 13 dias sem registro; parado: 14 dias ou mais. */
export type Sinal = "ok" | "atencao" | "parado";
export type Desempenho = "bom" | "atencao" | "ruim";
export const DESEMPENHOS: readonly Desempenho[] = ["bom", "atencao", "ruim"];

/** As salas do escritório, na ordem do mapa (cerebro_participantes só aceita estas). */
export const SALAS_DO_ESCRITORIO = ["CEO", "Direção", "Financeiro", "Clientes", "Aquisição", "Conteúdo", "Incubadora", "Tecnologia"] as const;

export interface RegistroCurto {
  id: number;
  tipo: TipoRegistro;
  texto: string;
  origem: string;
  quando: string;
}

export interface Boneco {
  id: number;
  /** id em cerebro_blocos, ou null. */
  blocoId: number | null;
  nome: string;
  sala: string;
  mesa: string | null;
  /** Nome do bloco do participante (cerebro_blocos), ou null. */
  bloco: string | null;
  /** Os nomes pelos quais o participante responde (coluna origem), como estão escritos. */
  origens: string[];
  /** Texto livre: em que ponto o trabalho está. */
  etapa: string | null;
  status: Etapa | null;
  desempenho: Desempenho | null;
  motivo: string | null;
  link: string | null;
  /** Dias desde o último registro dele. null: nunca teve registro. */
  diasParado: number | null;
  sinal: Sinal | null;
  totalRegistros: number;
  totalPendencias: number;
  /** Os últimos registros, até 5, do mais novo para o mais velho. */
  ultimos: RegistroCurto[];
  /** As pendências, até 5, das mais novas para as mais velhas. */
  pendencias: RegistroCurto[];
}

/** Duas salas do escritório ligadas por registros que citam a outra (cerebro_conexoes). */
export interface LigacaoEntreSalas {
  de: string;
  para: string;
  registros: number;
}

export interface BlocoDoEscritorio {
  id: number;
  nome: string;
}

export type LeituraEscritorio =
  | { ok: true; bonecos: Boneco[]; blocos: BlocoDoEscritorio[]; semDono: RegistroCurto[]; ligacoes: LigacaoEntreSalas[]; lidoEmHora: string }
  | { ok: false; falha: FalhaGeral };

const DIA = 24 * 60 * 60 * 1000;
const NO_PAINEL = 5;

export function sinalDosDias(dias: number | null): Sinal | null {
  if (dias === null) return null;
  return dias >= 14 ? "parado" : dias >= 7 ? "atencao" : "ok";
}

function linkSeguro(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const endereco = new URL(url);
    return endereco.protocol === "https:" || endereco.protocol === "http:" ? endereco.href : null;
  } catch {
    return null;
  }
}

const PESO_DESEMPENHO: Record<Desempenho, number> = { ruim: 0, atencao: 2, bom: 4 };
const PESO_SINAL: Record<Sinal, number> = { parado: 0, atencao: 1, ok: 4 };

/** Quanto pior, menor: ruins e parados primeiro, depois quem nunca registrou, depois os em atenção. */
export function gravidade(b: Boneco): number {
  const d = b.desempenho ? PESO_DESEMPENHO[b.desempenho] : 3;
  const s = b.sinal ? PESO_SINAL[b.sinal] : 1.5;
  return Math.min(d, s) * 10 + Math.max(d, s);
}

export type OrdemDoPainel = "situacao" | "parado" | "registros" | "pendencias" | "nome" | "sala";

/** A ordem do painel geral. "situacao" (a padrão) põe parados e ruins no topo. */
export function ordenarBonecos(bonecos: Boneco[], ordem: OrdemDoPainel = "situacao"): Boneco[] {
  const nome = (a: Boneco, b: Boneco) => a.nome.localeCompare(b.nome, "pt-BR");
  const parado = (a: Boneco, b: Boneco) => (b.diasParado ?? Infinity) - (a.diasParado ?? Infinity);
  const comparar: Record<OrdemDoPainel, (a: Boneco, b: Boneco) => number> = {
    situacao: (a, b) => gravidade(a) - gravidade(b) || parado(a, b) || b.totalPendencias - a.totalPendencias || nome(a, b),
    parado: (a, b) => parado(a, b) || nome(a, b),
    registros: (a, b) => b.totalRegistros - a.totalRegistros || nome(a, b),
    pendencias: (a, b) => b.totalPendencias - a.totalPendencias || nome(a, b),
    nome,
    sala: (a, b) => SALAS_DO_ESCRITORIO.indexOf(a.sala as never) - SALAS_DO_ESCRITORIO.indexOf(b.sala as never) || nome(a, b),
  };
  return [...bonecos].sort(comparar[ordem]);
}

export async function lerEscritorio(acesso: AcessoBanco, agora: Date): Promise<LeituraEscritorio> {
  const [participantes, blocos, registros, conexoes] = await Promise.all([
    lerLinhas(acesso, "cerebro_participantes", {
      select: "id,nome,sala,mesa,bloco_id,origem,etapa,status,desempenho,motivo_desempenho,url_chat,ordem",
      order: "ordem.asc,id.asc",
      limit: 500,
    }),
    lerLinhas(acesso, "cerebro_blocos", { select: "id,nome", order: "id.asc", limit: 50 }),
    lerLinhas(acesso, "cerebro_registros", { select: "id,origem,bloco,tipo,texto,created_at", order: "created_at.desc,id.desc", limit: 5000 }),
    lerLinhas(acesso, "cerebro_conexoes", { select: "registro_id,sala_origem,sala_destino", order: "id.asc", limit: 2000 }),
  ]);
  if (!participantes.ok) {
    const chave = participantes.erro.tipo === "chave-recusada";
    return {
      ok: false,
      falha: {
        tipo: chave ? "chave-recusada" : "sem-conexao",
        titulo: chave ? "O banco recusou a chave" : "Não deu para ler o escritório agora",
        detalhes: [participantes.erro.mensagem],
        tentadoEmHora: formatarHora(agora),
      },
    };
  }

  const nomeDoBloco = new Map<number, string>();
  if (blocos.ok) for (const { id, nome } of blocos.valor) if (typeof id === "number" && typeof nome === "string") nomeDoBloco.set(id, nome);

  const bonecos: Boneco[] = [];
  const donos = new Map<string, Boneco[]>();
  const ultimoDe = new Map<number, number>();
  for (const p of participantes.valor) {
    if (typeof p.id !== "number" || typeof p.nome !== "string" || typeof p.sala !== "string") continue;
    const boneco: Boneco = {
      id: p.id,
      nome: p.nome,
      sala: p.sala,
      mesa: typeof p.mesa === "string" && p.mesa.trim() ? p.mesa.trim() : null,
      blocoId: typeof p.bloco_id === "number" ? p.bloco_id : null,
      bloco: typeof p.bloco_id === "number" ? (nomeDoBloco.get(p.bloco_id) ?? null) : null,
      origens: origensEscritas(p.origem),
      etapa: typeof p.etapa === "string" && p.etapa.trim() ? p.etapa.trim() : null,
      status: (ETAPAS as readonly unknown[]).includes(p.status) ? (p.status as Etapa) : null,
      desempenho: (DESEMPENHOS as readonly unknown[]).includes(p.desempenho) ? (p.desempenho as Desempenho) : null,
      motivo: typeof p.motivo_desempenho === "string" && p.motivo_desempenho.trim() ? p.motivo_desempenho.trim() : null,
      link: linkSeguro(p.url_chat),
      diasParado: null,
      sinal: null,
      totalRegistros: 0,
      totalPendencias: 0,
      ultimos: [],
      pendencias: [],
    };
    bonecos.push(boneco);
    for (const o of separarOrigens(p.origem)) donos.set(o, [...(donos.get(o) ?? []), boneco]);
  }

  const semDono: RegistroCurto[] = [];
  if (registros.ok)
    for (const { id, origem, bloco, tipo, texto, created_at } of registros.valor) {
      const quando = lerDataDoBanco(created_at);
      if (typeof id !== "number" || typeof texto !== "string" || !quando || !(TIPOS_REGISTRO as readonly unknown[]).includes(tipo)) continue;
      const origemTexto = typeof origem === "string" ? origem.trim() : "";
      const curto: RegistroCurto = { id, tipo: tipo as TipoRegistro, texto, origem: origemTexto, quando: formatarDataHora(quando) };
      const deles = origemTexto ? (donos.get(normalizarOrigem(origemTexto)) ?? []) : [];
      for (const b of deles) {
        b.totalRegistros++;
        if (!ultimoDe.has(b.id)) ultimoDe.set(b.id, quando.getTime());
        if (b.ultimos.length < NO_PAINEL) b.ultimos.push(curto);
        if (curto.tipo === "pendencia") {
          b.totalPendencias++;
          if (b.pendencias.length < NO_PAINEL) b.pendencias.push(curto);
        }
      }
      // sem dono: a origem não bate com ninguém e o registro não diz o bloco
      const temBloco = typeof bloco === "string" && (BLOCOS_DE_REGISTRO as readonly string[]).includes(bloco.trim());
      if (!deles.length && !temBloco) semDono.push(curto);
    }

  for (const b of bonecos) {
    const desde = ultimoDe.get(b.id);
    b.diasParado = desde === undefined ? null : Math.max(0, Math.floor((agora.getTime() - desde) / DIA));
    b.sinal = sinalDosDias(b.diasParado);
  }

  const ligacoes = new Map<string, LigacaoEntreSalas>();
  if (conexoes.ok)
    for (const { sala_origem, sala_destino } of conexoes.valor) {
      if (typeof sala_origem !== "string" || typeof sala_destino !== "string") continue;
      const [de, para] = [sala_origem.trim(), sala_destino.trim()];
      if (!de || !para || de === para) continue;
      const chave = [de, para].sort().join("→");
      const l = ligacoes.get(chave) ?? { de, para, registros: 0 };
      l.registros++;
      ligacoes.set(chave, l);
    }

  const listaDeBlocos = [...nomeDoBloco].map(([id, nome]) => ({ id, nome }));
  return { ok: true, bonecos, blocos: listaDeBlocos, semDono, ligacoes: [...ligacoes.values()], lidoEmHora: formatarHora(agora) };
}
