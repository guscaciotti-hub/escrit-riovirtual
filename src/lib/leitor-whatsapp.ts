/**
 * Leitor de WhatsApp (zona dos líderes da sala Clientes e Retenção). Só mostra; não grava nada.
 *
 * - Conexão: a hora da última mensagem que chegou em whatsapp_mensagens e quantas chegaram hoje
 *   (São Paulo). Sem mensagem há mais de 6 h: aviso amarelo "conexão parada?". Só a data de cada
 *   mensagem é lida, nunca o texto.
 * - Humor: as linhas de origem "Leitor de WhatsApp" no Cérebro que começam com "Saúde WhatsApp:",
 *   no formato "Saúde WhatsApp: [cliente] — VERDE|AMARELO|VERMELHO — [motivo]". A última leitura
 *   são as linhas gravadas até 3 h antes da mais nova; de cada cliente vale a mais nova.
 * - A última "Rodada automática: Leitor de WhatsApp".
 */

import { normalizarOrigem } from "./origem.ts";

export const ORIGEM_DO_LEITOR = "Leitor de WhatsApp";
export const PREFIXO_SAUDE_WHATSAPP = "Saúde WhatsApp:";
export const PREFIXO_RODADA_DO_LEITOR = "Rodada automática: Leitor de WhatsApp";
export const HORAS_ATE_CONEXAO_PARADA = 6;
/** Linhas de "Saúde WhatsApp:" gravadas até este tanto antes da mais nova contam na mesma leitura. */
export const HORAS_DA_MESMA_LEITURA = 3;

export type CorDoWhatsApp = "verde" | "amarelo" | "vermelho";

export interface SinalDoWhatsApp {
  cor: CorDoWhatsApp;
  motivo: string;
  /** "30/12 21:06" (São Paulo). */
  quando: string;
}

export interface LeitorDeWhatsApp {
  conexao:
    | {
        /** Hora da última mensagem que chegou ("31 dez 2026, 09:12"), ou null se nunca chegou nenhuma. */
        ultima: string | null;
        /** A mesma hora, curta: "09:12" se foi hoje, "30/12 21:06" se não. */
        ultimaCurta: string | null;
        /** Mensagens que chegaram hoje (São Paulo). */
        hoje: number;
        /** true se a leitura de hoje bateu no limite (o número é "pelo menos"). */
        hojeNoLimite: boolean;
        /** Última mensagem há mais de 6 h (ou nenhuma): "conexão parada?". */
        parada: boolean;
      }
    | { erro: string };
  /** A última leitura do humor; null enquanto não há nenhuma linha "Saúde WhatsApp:". */
  leitura: {
    verdes: number;
    amarelos: number;
    vermelhos: number;
    /** Hora da linha mais nova da leitura. */
    em: string;
    /** Clientes da leitura, os vermelhos primeiro. */
    clientes: { nome: string; clienteId: string | null; cor: CorDoWhatsApp; motivo: string }[];
  } | null;
  /** Hora da última "Rodada automática: Leitor de WhatsApp", ou null. */
  rodadaEm: string | null;
  rodadaCurta: string | null;
  /** Sem leitura nenhuma ainda: "conectado, aguardando 1º roda". */
  aguardando: boolean;
}

export interface EntradaDoLeitor {
  /** whatsapp_mensagens de hoje, só criado_em (os mais novos primeiro), ou null se não deu para ler. */
  mensagensDeHoje: Record<string, unknown>[] | null;
  /** O limite da leitura de hoje (para saber se bateu nele). */
  limiteDeHoje: number;
  /** A mensagem mais nova de todas (só criado_em), para quando hoje não chegou nenhuma. */
  ultimaMensagem: Record<string, unknown>[] | null;
  /** Registros do Cérebro: origem, texto, created_at (de qualquer origem; filtra aqui). */
  registros: { origem: string; texto: string; created_at: string }[];
  /** Clientes ativos: id e nome, para casar o nome escrito na linha. */
  clientes: { id: string; nome: string }[];
  agora: Date;
  formatarDataHora: (d: Date) => string;
  /** "09:12" se foi hoje (São Paulo), "30/12 21:06" se não. */
  formatarCurto: (d: Date) => string;
}

const data = (v: unknown) => {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && Number.isFinite(d.getTime()) ? d : null;
};
const chaveDoNome = (s: string) => normalizarOrigem(s).replace(/[^a-z0-9]+/g, " ").trim();

/** "Saúde WhatsApp: Cliente — VERMELHO — motivo" → { cliente, cor, motivo }; null fora do formato. */
export function lerLinhaDeSaude(texto: string): { cliente: string; cor: CorDoWhatsApp; motivo: string } | null {
  const t = texto.trim();
  if (!normalizarOrigem(t).startsWith(normalizarOrigem(PREFIXO_SAUDE_WHATSAPP))) return null;
  const resto = t.slice(t.indexOf(":") + 1);
  const m = /^\s*(.+?)\s+[—–-]+\s*(VERDE|AMARELO|AMARELA|VERMELHO|VERMELHA)\b\s*(?:[—–-]+\s*([\s\S]*))?$/i.exec(resto);
  if (!m) return null;
  const c = m[2]!.toLowerCase();
  const cor: CorDoWhatsApp = c.startsWith("verm") ? "vermelho" : c.startsWith("amar") ? "amarelo" : "verde";
  return { cliente: m[1]!.trim().replace(/^\[|\]$/g, ""), cor, motivo: (m[3] ?? "").trim().replace(/^\[|\]$/g, "") };
}

/** O cliente ativo com esse nome (sem acento, maiúscula ou pontuação); senão, o único que contém ou é contido. */
export function casarCliente(nome: string, clientes: { id: string; nome: string }[]): string | null {
  const k = chaveDoNome(nome);
  if (!k) return null;
  const igual = clientes.find((c) => chaveDoNome(c.nome) === k);
  if (igual) return igual.id;
  const parecidos = clientes.filter((c) => {
    const n = chaveDoNome(c.nome);
    return n.length >= 4 && k.length >= 4 && (n.includes(k) || k.includes(n));
  });
  return parecidos.length === 1 ? parecidos[0]!.id : null;
}

export function montarLeitor(e: EntradaDoLeitor): { leitor: LeitorDeWhatsApp; porCliente: Map<string, SinalDoWhatsApp> } {
  // conexão
  let conexao: LeitorDeWhatsApp["conexao"];
  if (e.mensagensDeHoje === null) conexao = { erro: "Não deu para ler as mensagens do WhatsApp." };
  else {
    const datas = [...e.mensagensDeHoje, ...(e.ultimaMensagem ?? [])].map((m) => data(m.criado_em)).filter((d): d is Date => !!d);
    const ultima = datas.length ? new Date(Math.max(...datas.map((d) => d.getTime()))) : null;
    conexao = {
      ultima: ultima ? e.formatarDataHora(ultima) : null,
      ultimaCurta: ultima ? e.formatarCurto(ultima) : null,
      hoje: e.mensagensDeHoje.length,
      hojeNoLimite: e.mensagensDeHoje.length >= e.limiteDeHoje,
      parada: !ultima || e.agora.getTime() - ultima.getTime() > HORAS_ATE_CONEXAO_PARADA * 3_600_000,
    };
  }
  // linhas do Leitor
  const doLeitor = e.registros.filter((r) => normalizarOrigem(r.origem) === normalizarOrigem(ORIGEM_DO_LEITOR));
  let rodada: Date | null = null;
  const saude: { d: Date; linha: NonNullable<ReturnType<typeof lerLinhaDeSaude>> }[] = [];
  for (const r of doLeitor) {
    const d = data(r.created_at);
    if (!d) continue;
    if (normalizarOrigem(r.texto).startsWith(normalizarOrigem(PREFIXO_RODADA_DO_LEITOR))) {
      if (!rodada || d > rodada) rodada = d;
      continue;
    }
    const linha = lerLinhaDeSaude(r.texto);
    if (linha) saude.push({ d, linha });
  }
  const porCliente = new Map<string, SinalDoWhatsApp>();
  let leitura: LeitorDeWhatsApp["leitura"] = null;
  if (saude.length) {
    const maisNova = Math.max(...saude.map((s) => s.d.getTime()));
    const daLeitura = saude.filter((s) => s.d.getTime() >= maisNova - HORAS_DA_MESMA_LEITURA * 3_600_000).sort((a, b) => b.d.getTime() - a.d.getTime());
    const vistos = new Set<string>();
    const clientes: NonNullable<LeitorDeWhatsApp["leitura"]>["clientes"] = [];
    for (const { d, linha } of daLeitura) {
      const clienteId = casarCliente(linha.cliente, e.clientes);
      const chave = clienteId ?? `nome:${chaveDoNome(linha.cliente)}`;
      if (vistos.has(chave)) continue; // de cada cliente vale a linha mais nova
      vistos.add(chave);
      clientes.push({ nome: linha.cliente, clienteId, cor: linha.cor, motivo: linha.motivo });
      if (clienteId) porCliente.set(clienteId, { cor: linha.cor, motivo: linha.motivo, quando: e.formatarDataHora(d) });
    }
    const ordem: CorDoWhatsApp[] = ["vermelho", "amarelo", "verde"];
    clientes.sort((a, b) => ordem.indexOf(a.cor) - ordem.indexOf(b.cor));
    leitura = {
      verdes: clientes.filter((c) => c.cor === "verde").length,
      amarelos: clientes.filter((c) => c.cor === "amarelo").length,
      vermelhos: clientes.filter((c) => c.cor === "vermelho").length,
      em: e.formatarDataHora(new Date(maisNova)),
      clientes,
    };
  }
  return {
    leitor: { conexao, leitura, rodadaEm: rodada ? e.formatarDataHora(rodada) : null, rodadaCurta: rodada ? e.formatarCurto(rodada) : null, aguardando: !leitura && !rodada },
    porCliente,
  };
}
