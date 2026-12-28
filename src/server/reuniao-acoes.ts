"use server";

import { refresh } from "next/cache";
import { lerEscritorio } from "@/lib/escritorio";
import { formatarDataCurta, lerDataDoBanco } from "@/lib/formato";
import { normalizarOrigem, separarOrigens } from "@/lib/origem";
import { lerLinhas, type AcessoBanco } from "@/lib/postgrest";
import { alterar, inserir, inserirComId } from "@/lib/postgrest-escrita";
import {
  custoDaRodada,
  custoDeUmaFala,
  custoEstimadoDaReuniao,
  depoisDaFala,
  ESQUEMA_DO_FECHAMENTO,
  falantes,
  lerReuniao,
  passaDoTeto,
  pedidoDaFala,
  pedidoDoFechamento,
  podeFechar,
  proximoAFalar,
  responsavelDa,
  SISTEMA_DA_DIRECAO,
  SISTEMA_DO_REPRESENTANTE,
  textoDaDecisao,
  textoDaTranscricao,
  textoDoContexto,
  transcricaoNova,
  type Acao,
  type Participante,
  type Reuniao,
  type Transcricao,
} from "@/lib/reuniao";
import { lerAmbiente } from "./ambiente";
import { perguntarAoClaude, temChaveDoClaude } from "./claude";
import { exigirSessao } from "./sessao";

/**
 * A sala de Reunião. Cada ação faz uma coisa só e para: uma fala, uma pausa,
 * o fechamento, a sua decisão. O navegador nunca fala com o Claude; tudo passa por aqui.
 * Grava só em cerebro_reunioes e, quando você aprova, em cerebro_registros.
 */

export type ResultadoDaReuniao = { ok: true; reuniao: Reuniao } | { ok: false; erro: string } | { ok: false; erro: string; teto: { gasto: number; proximo: number } };

export interface SalaDeReuniao {
  temChave: boolean;
  tabelaPronta: boolean;
  reunioes: Reuniao[];
}

async function acesso(): Promise<AcessoBanco | string> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return "O escritório não está configurado.";
  return { url: amb.supabaseUrl, chave: amb.supabaseChave };
}

const COLUNAS = "id,pauta,participantes,transcricao,consideracoes,conclusao,status,custo_usd,criada_em";

async function lerUma(banco: AcessoBanco, id: number): Promise<Reuniao | null> {
  const r = await lerLinhas(banco, "cerebro_reunioes", { select: COLUNAS, order: "id.desc", limit: 1, filtros: { id: `eq.${id}` } });
  return r.ok && r.valor[0] ? lerReuniao(r.valor[0]) : null;
}

/** Abre a sala: se a chave existe e as reuniões passadas (até 30). */
export async function abrirSalaDeReuniao(): Promise<SalaDeReuniao | { erro: string }> {
  const banco = await acesso();
  if (typeof banco === "string") return { erro: banco };
  const r = await lerLinhas(banco, "cerebro_reunioes", { select: COLUNAS, order: "id.desc", limit: 30 });
  if (!r.ok) return { temChave: temChaveDoClaude(), tabelaPronta: r.erro.tipo !== "tabela-nao-encontrada", reunioes: [] };
  return { temChave: temChaveDoClaude(), tabelaPronta: true, reunioes: r.valor.flatMap((l) => lerReuniao(l) ?? []) };
}

/** O que cada participante sabe: os últimos 20 registros da origem dele e os itens do quadro da sala dele. */
async function montarContextos(banco: AcessoBanco, ids: number[]): Promise<{ participantes: Participante[]; contextos: Record<string, string> } | string> {
  const leitura = await lerEscritorio(banco, new Date());
  if (!leitura.ok) return "Não foi possível ler o escritório.";
  const direcao = leitura.bonecos.find((b) => b.sala === "Direção");
  const escolhidos = leitura.bonecos.filter((b) => ids.includes(b.id) && b.id !== direcao?.id && b.sala !== "CEO");
  if (escolhidos.length === 0) return "Escolha pelo menos um participante.";
  const todos = [...(direcao ? [direcao] : []), ...escolhidos];
  const registros = await lerLinhas(banco, "cerebro_registros", { select: "origem,tipo,texto,created_at", order: "created_at.desc,id.desc", limit: 5000 });
  if (!registros.ok) return "Não foi possível ler os registros.";
  const participantes: Participante[] = [];
  const contextos: Record<string, string> = {};
  for (const b of todos) {
    const meus = new Set(separarOrigens(b.origens.join(",")).map(normalizarOrigem).concat(normalizarOrigem(b.nome)));
    const deles = registros.valor
      .filter((l) => typeof l.origem === "string" && separarOrigens(l.origem).some((o) => meus.has(normalizarOrigem(o))))
      .slice(0, 20)
      .map((l) => ({ tipo: String(l.tipo ?? ""), texto: String(l.texto ?? "").slice(0, 600), quando: (() => { const d = lerDataDoBanco(l.created_at); return d ? formatarDataCurta(d) : "sem data"; })() }));
    const q = b.quadro;
    const itens = q ? [...q.dentro.map((t) => `dentro: ${t}`), ...q.definido.map((t) => `definido: ${t}`), ...q.falta.map((f) => `falta${f.resolvido ? " (resolvido)" : ""}: ${f.texto}`)] : [];
    const p: Participante = { id: b.id, nome: b.nome, sala: b.sala, origem: b.origens[0] ?? b.nome, moderadora: b.id === direcao?.id };
    participantes.push(p);
    contextos[String(b.id)] = textoDoContexto({ participante: p, registros: deles, itens });
  }
  return { participantes, contextos };
}

const pautaValida = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 2000) : "");
const idsValidos = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isSafeInteger(x) && x > 0))].slice(0, 20) : []);

/** O custo estimado antes de começar, com os contextos de verdade. */
export async function estimarReuniao(ids: number[], pauta: string): Promise<{ ok: true; custo: number } | { ok: false; erro: string }> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const c = await montarContextos(banco, idsValidos(ids));
  if (typeof c === "string") return { ok: false, erro: c };
  const tamanhos = falantes(c.participantes).map((p) => (c.contextos[String(p.id)] ?? "").length + 1200);
  return { ok: true, custo: custoEstimadoDaReuniao(tamanhos, pautaValida(pauta)) };
}

export async function iniciarReuniao(ids: number[], pauta: string): Promise<ResultadoDaReuniao> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  if (!temChaveDoClaude()) return { ok: false, erro: "A chave do Claude (ANTHROPIC_API_KEY) não está configurada na Vercel." };
  const texto = pautaValida(pauta);
  if (!texto) return { ok: false, erro: "Escreva a pauta." };
  const c = await montarContextos(banco, idsValidos(ids));
  if (typeof c === "string") return { ok: false, erro: c };
  const transcricao: Transcricao = { ...transcricaoNova(), contextos: c.contextos };
  const nova = await inserirComId(banco, "cerebro_reunioes", { pauta: texto, participantes: c.participantes, transcricao, status: "rodada", custo_usd: 0 });
  if (!nova.ok) return { ok: false, erro: nova.mensagem };
  const r = await lerUma(banco, nova.id);
  return r ? { ok: true, reuniao: r } : { ok: false, erro: "A reunião foi criada, mas não deu para lê-la de volta." };
}

async function guardar(banco: AcessoBanco, r: Reuniao, campos: Record<string, unknown> = {}): Promise<ResultadoDaReuniao> {
  const escrita = await alterar(banco, "cerebro_reunioes", r.id, {
    transcricao: r.transcricao,
    status: r.transcricao.etapa,
    custo_usd: Math.round(r.custo * 1_000_000) / 1_000_000,
    consideracoes: r.transcricao.consideracoes.map((c) => c.texto).join("\n\n") || null,
    ...campos,
  });
  if (!escrita.ok) return { ok: false, erro: escrita.mensagem };
  return { ok: true, reuniao: { ...r, status: r.transcricao.etapa } };
}

/**
 * O próximo passo que fala: um participante da rodada, ou o fechamento da Direção.
 * Antes de começar uma rodada (ou o fechamento) que passe do teto de US$ 1, para e pede confirmação.
 */
export async function falarProximo(id: number, aceitarTeto = false): Promise<ResultadoDaReuniao> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const r = await lerUma(banco, id);
  if (!r) return { ok: false, erro: "Reunião não encontrada." };
  const t = r.transcricao;
  const marca = t.etapa === "fechamento" ? 99 : t.rodada;
  const historico = textoDaTranscricao(r).length;

  if (t.etapa === "rodada") {
    const quem = proximoAFalar(r);
    if (!quem) return guardar(banco, { ...r, transcricao: { ...t, etapa: "pausa" } });
    const contexto = t.contextos[String(quem.id)] ?? "";
    const comecoDaRodada = !t.falas.some((f) => f.rodada === t.rodada);
    if (comecoDaRodada && t.tetoAceito !== marca) {
      const faltam = falantes(r.participantes).map((p) => (t.contextos[String(p.id)] ?? "").length + 1200);
      const proximo = custoDaRodada(faltam, historico);
      if (passaDoTeto(r.custo, proximo)) {
        if (!aceitarTeto) return { ok: false, erro: "A próxima rodada passa do teto de US$ 1.", teto: { gasto: r.custo, proximo } };
        t.tetoAceito = marca;
      }
    }
    const resposta = await perguntarAoClaude(`${SISTEMA_DO_REPRESENTANTE}\n\n${contexto}`, pedidoDaFala(r, quem), { maxTokens: 6000 });
    const custo = r.custo + resposta.custo;
    if (!resposta.ok) {
      await guardar(banco, { ...r, custo });
      return { ok: false, erro: resposta.erro };
    }
    const falas = [...t.falas, { rodada: t.rodada, quem: quem.id, nome: quem.nome, texto: resposta.texto, custo: resposta.custo }];
    const depois = { ...r, custo, transcricao: { ...t, falas } };
    return guardar(banco, { ...depois, transcricao: depoisDaFala(depois) });
  }

  if (t.etapa === "fechamento") {
    if (t.tetoAceito !== marca) {
      const proximo = custoDeUmaFala(historico + 1500, 2500);
      if (passaDoTeto(r.custo, proximo)) {
        if (!aceitarTeto) return { ok: false, erro: "O fechamento passa do teto de US$ 1.", teto: { gasto: r.custo, proximo } };
        t.tetoAceito = marca;
      }
    }
    const direcao = r.participantes.find((p) => p.moderadora);
    const contexto = direcao ? (t.contextos[String(direcao.id)] ?? "") : "";
    const resposta = await perguntarAoClaude(`${SISTEMA_DA_DIRECAO}\n\n${contexto}`, pedidoDoFechamento(r), { esquema: ESQUEMA_DO_FECHAMENTO, maxTokens: 8000 });
    const custo = r.custo + resposta.custo;
    if (!resposta.ok) {
      await guardar(banco, { ...r, custo });
      return { ok: false, erro: resposta.erro };
    }
    let dados: { resumo?: unknown; conclusao?: unknown; acoes?: unknown };
    try {
      dados = JSON.parse(resposta.texto) as typeof dados;
    } catch {
      await guardar(banco, { ...r, custo });
      return { ok: false, erro: "O fechamento não veio no formato esperado. Tente de novo." };
    }
    const acoes: Acao[] = Array.isArray(dados.acoes)
      ? dados.acoes.flatMap((a) => (a && typeof a === "object" && typeof (a as Acao).texto === "string" ? [{ responsavel: String((a as Acao).responsavel ?? ""), texto: (a as Acao).texto }] : []))
      : [];
    const fechamento = { resumo: String(dados.resumo ?? ""), conclusao: String(dados.conclusao ?? ""), acoes, custo: resposta.custo };
    return guardar(banco, { ...r, custo, transcricao: { ...t, etapa: "parecer", fechamento } });
  }
  return { ok: false, erro: "Nesta etapa a reunião espera você." };
}

/** Na pausa: guarda as suas considerações e segue para mais uma rodada ou para o fechamento. */
export async function seguirReuniao(id: number, consideracao: string, escolha: "rodada" | "fechar"): Promise<ResultadoDaReuniao> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const r = await lerUma(banco, id);
  if (!r) return { ok: false, erro: "Reunião não encontrada." };
  const t = r.transcricao;
  if (t.etapa !== "pausa") return { ok: false, erro: "A reunião não está na pausa." };
  if (escolha === "fechar" && !podeFechar(t)) return { ok: false, erro: "Depois da rodada 1 vem a réplica. Toque em Seguir." };
  const texto = typeof consideracao === "string" ? consideracao.trim().slice(0, 4000) : "";
  const consideracoes = texto ? [...t.consideracoes, { depoisDaRodada: t.rodada, texto }] : t.consideracoes;
  const proxima: Transcricao = escolha === "fechar" ? { ...t, consideracoes, etapa: "fechamento" } : { ...t, consideracoes, etapa: "rodada", rodada: t.rodada + 1 };
  return guardar(banco, { ...r, transcricao: proxima });
}

export interface Decisao {
  acao: "aprovar" | "descartar";
  conclusao: string;
  acoes: Acao[];
  parecer: string;
}

/** O seu parecer final. Aprovar grava a decisão e uma pendência por ação; descartar só fecha a reunião. */
export async function decidirReuniao(id: number, d: Decisao): Promise<ResultadoDaReuniao> {
  const banco = await acesso();
  if (typeof banco === "string") return { ok: false, erro: banco };
  const r = await lerUma(banco, id);
  if (!r) return { ok: false, erro: "Reunião não encontrada." };
  const t = r.transcricao;
  if (t.etapa !== "parecer" || !t.fechamento) return { ok: false, erro: "A reunião ainda não chegou ao seu parecer." };
  const parecer = typeof d.parecer === "string" ? d.parecer.trim().slice(0, 4000) : "";
  if (d.acao === "descartar") return guardar(banco, { ...r, transcricao: { ...t, etapa: "descartada", parecer: parecer || null } });

  const conclusao = (typeof d.conclusao === "string" ? d.conclusao.trim() : "").slice(0, 3000);
  if (!conclusao) return { ok: false, erro: "Escreva a conclusão antes de aprovar." };
  const acoes = (Array.isArray(d.acoes) ? d.acoes : [])
    .filter((a) => a && typeof a.texto === "string" && a.texto.trim())
    .slice(0, 20)
    .map((a) => ({ responsavel: String(a.responsavel ?? "").slice(0, 200), texto: a.texto.trim().slice(0, 1000) }));
  const decisao = await inserir(banco, "cerebro_registros", { origem: "Reunião", bloco: "Direção", tipo: "decisao", texto: textoDaDecisao(r, conclusao), sala_id: null });
  if (!decisao.ok) return { ok: false, erro: decisao.mensagem };
  for (const a of acoes) {
    const quem = responsavelDa(a, r.participantes);
    const p = await inserir(banco, "cerebro_registros", { origem: quem?.origem ?? "Direção", tipo: "pendencia", texto: `${a.texto} (da reunião: ${r.pauta.slice(0, 80)})`, sala_id: null });
    if (!p.ok) return { ok: false, erro: `A decisão foi gravada, mas uma pendência não: ${p.mensagem}` };
  }
  const fechamento = { ...t.fechamento, conclusao, acoes };
  const fim = await guardar(banco, { ...r, conclusao, transcricao: { ...t, etapa: "aprovada", parecer: parecer || null, fechamento } }, { conclusao });
  refresh();
  return fim;
}
