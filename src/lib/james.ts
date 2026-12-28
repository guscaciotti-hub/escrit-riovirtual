/**
 * Leitura do James: os retratos (cerebro_james_retratos), as promessas
 * abertas (cerebro_james_promessas) e o link da conversa com ele
 * (cerebro_james_config). Quem grava retratos e promessas é o próprio James,
 * no projeto dele no Claude; o site só lê, e só grava o link.
 */
import { formatarDataCurta, formatarDataHora, formatarHora, hojeEmSaoPaulo, lerDataDoBanco } from "./formato.ts";
import { instrucoesComProjeto, projetoDoEndereco } from "./james-instrucoes.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";
import type { FalhaGeral } from "./tipos.ts";

export const PARTES = ["caixa", "retencao", "aquisicao", "execucao", "foco"] as const;
export type Parte = (typeof PARTES)[number];
export const NOME_DA_PARTE: Record<Parte, string> = { caixa: "Caixa", retencao: "Retenção", aquisicao: "Aquisição", execucao: "Execução", foco: "Foco" };

export const METRICAS = [
  ["mensalidade_ativa", "Mensalidade ativa", "dinheiro"],
  ["recebido_mes", "Recebido no mês", "dinheiro"],
  ["clientes_ativos", "Clientes ativos", "inteiro"],
  ["saidas_30d_valor", "Perdido com saídas (30 dias)", "dinheiro"],
  ["leads_30d", "Leads (30 dias)", "inteiro"],
  ["clientes_novos_30d", "Clientes novos (30 dias)", "inteiro"],
  ["frentes_em_teste", "Frentes em teste", "inteiro"],
  ["frentes_encerradas_30d", "Frentes encerradas (30 dias)", "inteiro"],
  ["pendencias_abertas", "Pendências abertas", "inteiro"],
  ["chats_parados", "Chats parados", "inteiro"],
] as const;
export type Metrica = (typeof METRICAS)[number][0];

export interface RetratoJames {
  id: number;
  quando: string;
  dia: string;
  nota: number | null;
  partes: Record<Parte, number | null>;
  metricas: Partial<Record<Metrica, number>>;
  resumo: string | null;
  previsao: string | null;
  pergunta: string | null;
  resposta: string | null;
}

export interface PromessaJames {
  id: number;
  texto: string;
  /** "28/12/2026", ou null sem prazo. */
  prazo: string | null;
  vencida: boolean;
}

export type LeituraJames =
  | {
      ok: true;
      /** Do mais novo para o mais velho. */
      retratos: RetratoJames[];
      promessas: PromessaJames[];
      link: string | null;
      /** As tabelas do James existem no banco. */
      tabelasProntas: boolean;
      /** As instruções do projeto James, prontas para copiar. */
      instrucoes: string;
      lidoEmHora: string;
    }
  | { ok: false; falha: FalhaGeral };

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
function numero(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

/** Só https: o link abre a conversa com o James no Claude. */
export function linkValido(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

export function lerRetrato(linha: Record<string, unknown>): RetratoJames | null {
  const quando = lerDataDoBanco(linha.criado_em);
  if (typeof linha.id !== "number" || !quando) return null;
  const partesBrutas = typeof linha.partes === "object" && linha.partes ? (linha.partes as Record<string, unknown>) : {};
  const metricasBrutas = typeof linha.metricas === "object" && linha.metricas ? (linha.metricas as Record<string, unknown>) : {};
  const metricas: Partial<Record<Metrica, number>> = {};
  for (const [chave] of METRICAS) {
    const n = numero(metricasBrutas[chave], -1e12, 1e12);
    if (n !== null) metricas[chave] = n;
  }
  return {
    id: linha.id,
    quando: formatarDataHora(quando),
    dia: formatarDataCurta(quando),
    nota: numero(linha.nota, 0, 100),
    partes: Object.fromEntries(PARTES.map((p) => [p, numero(partesBrutas[p], 0, 20)])) as Record<Parte, number | null>,
    metricas,
    resumo: texto(linha.resumo),
    previsao: texto(linha.previsao),
    pergunta: texto(linha.pergunta_semana),
    resposta: texto(linha.resposta_pergunta),
  };
}

/** Tabela que ainda não existe: o PostgREST responde 404. */
const tabelaAusente = (erro: { tipo: string }) => erro.tipo === "tabela-nao-encontrada";

export async function lerJames(acesso: AcessoBanco, agora: Date): Promise<LeituraJames> {
  const [retratos, promessas, config] = await Promise.all([
    lerLinhas(acesso, "cerebro_james_retratos", {
      select: "id,criado_em,nota,partes,metricas,resumo,previsao,pergunta_semana,resposta_pergunta",
      order: "criado_em.desc,id.desc",
      limit: 200,
    }),
    lerLinhas(acesso, "cerebro_james_promessas", { select: "id,texto,prazo,status", filtros: { status: "eq.aberta" }, order: "prazo.asc.nullslast,id.asc", limit: 200 }),
    lerLinhas(acesso, "cerebro_james_config", { select: "id,link_conversa", order: "id.asc", limit: 1 }),
  ]);
  const instrucoes = instrucoesComProjeto(projetoDoEndereco(acesso.url));
  if (!retratos.ok && !tabelaAusente(retratos.erro)) {
    const chave = retratos.erro.tipo === "chave-recusada";
    return {
      ok: false,
      falha: { tipo: chave ? "chave-recusada" : "sem-conexao", titulo: chave ? "O banco recusou a chave" : "Não deu para ler o James agora", detalhes: [retratos.erro.mensagem], tentadoEmHora: formatarHora(agora) },
    };
  }
  const hoje = hojeEmSaoPaulo(agora);
  const diaDeHoje = `${hoje.ano}-${String(hoje.mes).padStart(2, "0")}-${String(hoje.dia).padStart(2, "0")}`;
  const lista: PromessaJames[] = [];
  if (promessas.ok)
    for (const p of promessas.valor) {
      if (typeof p.id !== "number" || typeof p.texto !== "string" || !p.texto.trim()) continue;
      const prazo = typeof p.prazo === "string" && /^\d{4}-\d{2}-\d{2}/.test(p.prazo) ? p.prazo.slice(0, 10) : null;
      lista.push({ id: p.id, texto: p.texto.trim(), prazo: prazo ? prazo.split("-").reverse().join("/") : null, vencida: prazo !== null && prazo < diaDeHoje });
    }
  return {
    ok: true,
    retratos: retratos.ok ? retratos.valor.map(lerRetrato).filter((r): r is RetratoJames => r !== null) : [],
    promessas: lista,
    link: config.ok ? linkValido(config.valor[0]?.link_conversa) : null,
    tabelasProntas: retratos.ok && promessas.ok && config.ok,
    instrucoes,
    lidoEmHora: formatarHora(agora),
  };
}
