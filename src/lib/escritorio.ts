/**
 * Leitura do escritório em pixel art: um boneco por participante
 * (cerebro_participantes), com os registros que caem nele pela origem, o
 * sinal de dias parado, as ligações entre salas e a bandeja "Sem dono".
 * Só leitura; o que a tela grava fica em server/escritorio-acoes.ts.
 */
import { lerStatusDaConexao, type LeituraDoStatus } from "./status-whatsapp.ts";
import { lerFinanceiroDoMes, type FinanceiroDoMes } from "./financeiro.ts";
import { visaoMaisRecente, type VisaoDaDirecao } from "./visao-direcao.ts";
import { agruparClientes, saudeDoGrupo, type MembroDoGrupo } from "./grupos-clientes.ts";
import { LEITOR_DE_REUNIOES, montarLeitorDeReunioes, type LeitorDeReunioes } from "./leitor-reunioes.ts";
import { montarSaude, type ResumoDaSaude, type SaudeDoCliente } from "./saude-clientes.ts";
import { humorDosClientes, montarLeitor, type HumorDoCliente, type LeitorDeWhatsApp } from "./leitor-whatsapp.ts";
import { montarVigia, desdeQuandoLerGastos, ehVigiaDeGasto, type VigiaDeGasto } from "./vigia-gasto.ts";
/** Metas antigas de teto do Vigia (não valem mais: o teto vem do cadastro do painel); ficam fora da cor da sala. */
const PREFIXO_TETO_ANTIGO = "teto_gasto:";
import { medirMeta, lerMeta, textoDaMeta, type Meta, type MetaMedida, type ValoresDasMetas } from "./metas.ts";
import { dataIsoEmSaoPaulo, formatarDataHora, formatarDiaMes, formatarDinheiro, formatarHora, formatarInteiro, hojeEmSaoPaulo, horaEmSaoPaulo, lerDataDoBanco } from "./formato.ts";
import { BLOCOS_DE_REGISTRO, normalizarOrigem, origensEscritas, separarOrigens } from "./origem.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";
import { inicioDoMes } from "./reator.ts";
import { ETAPAS, TIPOS_REGISTRO } from "./salas.ts";
import type { Etapa, FalhaGeral, TipoRegistro } from "./tipos.ts";

/** ok: registro nos últimos 7 dias; atencao: 7 a 13 dias sem registro; parado: 14 dias ou mais. */
export type Sinal = "ok" | "atencao" | "parado";
export type Desempenho = "bom" | "atencao" | "ruim";
export const DESEMPENHOS: readonly Desempenho[] = ["bom", "atencao", "ruim"];

/** As salas do escritório, na ordem do mapa (cerebro_participantes só aceita estas). */
export const SALAS_DO_ESCRITORIO = ["CEO", "Direção", "Financeiro", "Aquisição", "Retenção", "Clientes", "Conteúdo", "Incubadora", "Tecnologia"] as const;

/** A meta de carteira: a sala Clientes sempre mostra pelo menos estes lugares. */
export const LUGARES_DA_CARTEIRA = 25;
/** Cadeiras livres na faixa A: poucas, para a sala não crescer à toa (entra pouco cliente de uma vez). */
export const LIVRES_NA_FAIXA_A = 3;

/** Um cliente ativo (tabela clientes, só leitura) sentado na sala Clientes. */
export interface ClienteNaSala {
  id: string;
  nome: string;
  /** Até duas letras, para quando não há logo. */
  iniciais: string;
  mensalidade: number | null;
  /** data_entrada, já escrita (dd/mm/aaaa), ou null. */
  desde: string | null;
  /** Há quanto tempo é cliente ("há 1 ano e 2 meses"), ou null sem data de entrada. */
  tempo: string | null;
  origem: string | null;
  logo: string | null;
  /** O lugar dele na sala, a partir de 1 (as cadeiras da faixa A primeiro, depois B e C). */
  posicao: number;
  /** A faixa da curva ABC, pelo valor mensal. */
  faixa: Faixa;
  /** Valor mensal 0 (ou sem valor): fica na faixa B com o selo "pré-pago". */
  prePago: boolean;
  /** O lugar dele dentro da faixa, a partir de 1 (é o que fica gravado). */
  posicaoNaFaixa: number;
  /** Os últimos registros do Cérebro sobre ele, do mais novo para o mais velho. */
  ultimos: RegistroCurto[];
  totalRegistros: number;
  /** O semáforo de saúde (sala Retenção). */
  saude?: SaudeDoCliente;
  /** A barrinha de humor no WhatsApp: a cor de cada um dos últimos 7 dias e a tendência. */
  humor?: HumorDoCliente;
  /** Um grupo de clientes num boneco só (só na visualização): os clientes dele. */
  grupo?: { membros: MembroDoGrupo[] };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const eUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Logo aceito: link https ou imagem png, jpeg ou webp em base64, até 200 mil caracteres. */
export function logoSeguro(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (t.length === 0 || t.length >= 200_000) return null;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t)) return t;
  try {
    const u = new URL(t);
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

export function iniciaisDe(nome: string): string {
  const palavras = nome.normalize("NFD").replace(/\p{M}/gu, "").replace(/\([^)]*\)/g, " ").split(/[^A-Za-z0-9]+/).filter(Boolean);
  const letras = palavras.length >= 2 ? palavras[0]![0]! + palavras[1]![0]! : (palavras[0] ?? "?").slice(0, 2);
  return letras.toUpperCase();
}

/** "há 3 meses", "há 1 ano e 2 meses"; null sem data. */
export function tempoDeCliente(entrada: string | null, hoje: { ano: number; mes: number; dia: number }): string | null {
  const m = entrada ? /^(\d{4})-(\d{2})-(\d{2})/.exec(entrada) : null;
  if (!m) return null;
  let meses = (hoje.ano - Number(m[1])) * 12 + (hoje.mes - Number(m[2]));
  if (hoje.dia < Number(m[3])) meses--;
  if (meses < 0) return null;
  if (meses === 0) return "há menos de 1 mês";
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  const txtMeses = resto === 1 ? "1 mês" : `${resto} meses`;
  if (!anos) return `há ${txtMeses}`;
  const txtAnos = anos === 1 ? "1 ano" : `${anos} anos`;
  return resto ? `há ${txtAnos} e ${txtMeses}` : `há ${txtAnos}`;
}

/** Sem acentos, minúsculo, e tudo que não é letra ou número vira espaço ("Dra.Ana" = "dra ana"). */
const simples = (t: string) => normalizarOrigem(t).replace(/[^a-z0-9]+/g, " ").trim();
/** O nome sem o que está entre parênteses, para comparar boneco e cliente. */
const nomeBase = (nome: string) => simples(nome.replace(/\([^)]*\)/g, " "));

/**
 * O cliente de um boneco antigo da sala Clientes: o nome de um contém o
 * outro, palavra inteira, com ou sem o que está entre parênteses
 * ("Ana (aviso diário)" bate com "Ana"; "Ana" bate com "Pedro (Ana)").
 */
export function clienteDoBoneco<C extends { nome: string }>(nomes: string[], clientes: C[]): C | null {
  const formas = (t: string) => [...new Set([nomeBase(t), simples(t)])].filter((f) => f.length >= 3).map((f) => ` ${f} `);
  for (const nome of nomes) {
    const deles = formas(nome);
    const achado = clientes.find((c) => formas(c.nome).some((b) => deles.some((a) => a.includes(b) || b.includes(a))));
    if (achado) return achado;
  }
  return null;
}

/**
 * Os lugares da sala Clientes: quem tem posição salva fica nela; os outros
 * ocupam os lugares livres, na ordem em que chegaram. A sala tem pelo menos
 * LUGARES_DA_CARTEIRA lugares, e cresce se precisar.
 */
export function sentarClientes(ids: string[], salvas: Map<string, number>): { posicao: Map<string, number>; lugares: number } {
  const posicao = new Map<string, number>();
  const ocupadas = new Set<number>();
  for (const id of ids) {
    const p = salvas.get(id);
    if (p !== undefined && Number.isSafeInteger(p) && p >= 1 && p <= 200 && !ocupadas.has(p)) {
      posicao.set(id, p);
      ocupadas.add(p);
    }
  }
  let livre = 1;
  for (const id of ids) {
    if (posicao.has(id)) continue;
    while (ocupadas.has(livre)) livre++;
    posicao.set(id, livre);
    ocupadas.add(livre);
  }
  return { posicao, lugares: Math.max(LUGARES_DA_CARTEIRA, ...ocupadas) };
}

// ---- curva ABC da sala Clientes
export type Faixa = "A" | "B" | "C";
export const FAIXAS: readonly Faixa[] = ["A", "B", "C"];
export const LIMITE_DA_FAIXA_A = 1400;
export const LIMITE_DA_FAIXA_B = 500;
export const LIMITE_DE_CONCENTRACAO = 0.25;

/** A faixa pelo valor mensal: A ≥ R$ 1.400; B de R$ 500 a R$ 1.399; C abaixo de R$ 500. 0 (ou sem valor) é pré-pago, na B. */
export function faixaDoValor(valor: number | null): { faixa: Faixa; prePago: boolean } {
  if (valor === null || valor <= 0) return { faixa: "B", prePago: true };
  return { faixa: valor >= LIMITE_DA_FAIXA_A ? "A" : valor >= LIMITE_DA_FAIXA_B ? "B" : "C", prePago: false };
}

/** Uma faixa da sala Clientes, com os números da plaquinha. */
export interface FaixaDaSala {
  faixa: Faixa;
  clientes: number;
  /** Cadeiras da faixa (na A, mais as vagas da meta da carteira). */
  lugares: number;
  receita: number;
  /** Parte da receita dos clientes ativos (0 a 1); 0 sem receita. */
  parte: number;
}

/**
 * Os lugares da sala Clientes por faixa: dentro de cada faixa, quem tem
 * posição salva fica nela e os outros ocupam os lugares livres. Na B e na C
 * não sobra cadeira vazia; na A ficam até LIVRES_NA_FAIXA_A cadeiras livres.
 */
export function sentarPorFaixa(clientes: { id: string; faixa: Faixa }[], salvas: Map<string, number>): { naFaixa: Map<string, number>; lugares: Record<Faixa, number> } {
  const naFaixa = new Map<string, number>();
  const lugares = { A: 0, B: 0, C: 0 } as Record<Faixa, number>;
  for (const f of FAIXAS) {
    const ids = clientes.filter((c) => c.faixa === f).map((c) => c.id);
    const { posicao } = sentarClientes(ids, salvas);
    let maior = 0;
    if (f === "A") {
      for (const [id, p] of posicao) (naFaixa.set(id, p), (maior = Math.max(maior, p)));
      lugares.A = Math.max(maior, ids.length + Math.min(LIVRES_NA_FAIXA_A, Math.max(0, LUGARES_DA_CARTEIRA - clientes.length)));
    } else {
      // sem buracos: a ordem salva vale, as posições viram 1, 2, 3...
      [...posicao].sort((a, b) => a[1] - b[1]).forEach(([id], i) => naFaixa.set(id, i + 1));
      lugares[f] = ids.length;
    }
  }
  return { naFaixa, lugares };
}

/** O lugar na sala inteira (índice da cadeira, a partir de 1) a partir da faixa e do lugar dentro dela. */
export const posicaoNaSala = (faixa: Faixa, naFaixa: number, lugares: Record<Faixa, number>) => (faixa === "A" ? 0 : faixa === "B" ? lugares.A : lugares.A + lugares.B) + naFaixa;

export interface RegistroCurto {
  id: number;
  tipo: TipoRegistro;
  texto: string;
  origem: string;
  quando: string;
}

/** Saúde de um boneco ou de uma sala: verde, amarela ou vermelha. */
export type Saude = "verde" | "amarelo" | "vermelho";

/** O conteúdo de uma sala antiga (cerebro_salas) que passou para o painel de um boneco. */
export interface Quadro2027 {
  /** Os nomes das salas antigas que caem neste boneco. */
  salas: string[];
  dentro: string[];
  definido: string[];
  falta: { texto: string; resolvido: boolean }[];
  decisoes: RegistroCurto[];
  links: { titulo: string; url: string }[];
}

/**
 * Cada sala antiga e o boneco que mostra o conteúdo dela, pelo nome
 * (sem diferença de maiúsculas e acentos). Evoluze a empresa e Base vão para a Direção.
 */
export const QUADRO_2027: readonly { sala: string; boneco: string }[] = [
  { sala: "Teste Odonto", boneco: "Odonto" },
  { sala: "EUA", boneco: "EUA" },
  { sala: "SaaS", boneco: "SaaS (ev chat)" },
  { sala: "Evoluze Local", boneco: "Evoluze Local" },
  { sala: "Evoluze a empresa", boneco: "Direção" },
  { sala: "Base", boneco: "Direção" },
];

export interface NumeroDaPlaca {
  rotulo: string;
  valor: string;
  /** Com meta: o alvo ("15", "máx. R$ 1.000,00") e se o real está dentro dela (undefined: não deu para ler). */
  meta?: string;
  dentro?: boolean;
}

/** A placa na porta de uma sala: os números, a cor e o porquê. */
export interface PlacaDaSala {
  sala: string;
  /** Vazio nas salas sem números (CEO, Direção, Tecnologia). */
  numeros: NumeroDaPlaca[];
  saude: Saude;
  /** Como a cor é decidida nesta sala. */
  regra: string[];
  /** O que deixou a sala com a cor de agora. Vazio quando está verde. */
  motivos: string[];
  /** Linhas curtas embaixo dos números (Retenção: os motivos das últimas saídas). */
  linhas?: string[];
  /** O número principal da sala, para o selo no canto do mapa ("R$ 18,7 mil", "15/25"). */
  selo?: string;
}

/** "R$ 18,7 mil" acima de mil; "R$ 900" abaixo. */
export function dinheiroCurto(v: number): string {
  return v >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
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
  /** Etapa que o James grava (ideia, em teste, validado, pausado, abandonado); null enquanto ele não gravou. */
  etapa: Etapa | null;
  status: Etapa | null;
  desempenho: Desempenho | null;
  motivo: string | null;
  link: string | null;
  /** Dias desde o último registro dele. null: nunca teve registro. */
  diasParado: number | null;
  sinal: Sinal | null;
  /** A bolinha: verde (registro nos últimos 7 dias), amarela (7 a 13 dias) ou vermelha (14 ou mais, ou nunca). */
  saude: Saude;
  /** Itens, decisões e links da sala antiga ligada a este boneco, ou null. */
  quadro: Quadro2027 | null;
  totalRegistros: number;
  totalPendencias: number;
  /** Salas em que ele também senta, como convidado (não conta nas placas, na cor da sala nem no reator). */
  convidadoEm: string[];
  /** Arquivado: some do mapa e das contas, mas os registros continuam dele. */
  arquivado: boolean;
  /** Os últimos registros, até 5, do mais novo para o mais velho. */
  ultimos: RegistroCurto[];
  /** As pendências, até 5, das mais novas para as mais velhas. */
  pendencias: RegistroCurto[];
  /** Só nos bonecos da sala Aquisição: o termômetro de performance pelas propostas. */
  termometro?: Termometro | null;
  /** Só na Aquisição: hora (HH:MM) da linha "Rodada automática:" mais nova de hoje (São Paulo); null: "Aguardando roda". */
  rodadaDeHoje?: string | null;
  /** Projeto parado de propósito: status fixo "em espera", sem meta e sem alerta; o painel mostra só a última ideia. */
  emEspera?: boolean;
  /** Só no Vigia de Gasto (Retenção): o gasto por conta Meta, ou o erro de leitura. */
  vigia?: VigiaDeGasto | { erro: string };
  /** Só nos agentes com meta do dia ativa (Workana, 99 Freela, LinkedIn Parceiros, Muse Instagram). */
  metaDoDia?: MetaDoDia;
}

/** O que um boneco da Aquisição registrou num período, pelo começo do texto. */
export interface ContagemDePropostas {
  /** "Proposta enviada:" conta 1; "Convites enviados: N" soma N. */
  enviadas: number;
  respondidas: number;
  calls: number;
  fechadas: number;
  perdidas: number;
  /** Soma do valor mensal (R$) das "Proposta fechada:". */
  reais: number;
  /** "Proposta enviada:" com " | PDF: sim" no texto, mais as linhas "PDF enviado:". */
  comPdf: number;
}
export type EstadoDoTermometro = "aprendendo" | "verde" | "amarelo" | "vermelho";
export interface Termometro {
  estado: EstadoDoTermometro;
  d7: ContagemDePropostas;
  d30: ContagemDePropostas;
  /** R$ mensal fechado desde o dia 1 do mês. */
  reaisNoMes: number;
  /** Só nos bonecos de proposta (Workana, 99 Freela/Upwork): o painel de desempenho. */
  desempenho?: DesempenhoDePropostas | null;
  /** Só no Agente LinkedIn Parceiros: o painel dele. */
  linkedin?: DesempenhoLinkedIn | null;
  /** Só no Agente Muse Instagram: o painel dele. */
  instagram?: DesempenhoInstagram | null;
  /** Só no Agente Google Ads: o painel dele. */
  google?: DesempenhoGoogle | null;
}

// ---- Agente Muse Instagram
export const AGENTE_INSTAGRAM = "Agente Muse Instagram";
export const META_DO_INSTAGRAM = 0.1;
export type SegmentoInstagram = "odonto" | "outras";
/** O que o Agente Muse Instagram registrou num período ("Abordagem enviada: Instagram — …"). */
export interface ContagemInstagram {
  abordagens: number;
  /** Abordagens por especialidade: odontológica ou outras. */
  porSegmento: Record<SegmentoInstagram, number>;
  respostas: number;
  /** Respostas cuja abordagem (pela pessoa) ou o próprio texto diz o segmento. */
  respostasPorSegmento: Record<SegmentoInstagram, number>;
  diagnosticos: number;
  fechadas: number;
  semInteresse: number;
  /** Soma do "R$X/mês" das "Proposta fechada: Instagram". */
  reais: number;
}
export const contagemInstagramVazia = (): ContagemInstagram => ({ abordagens: 0, porSegmento: { odonto: 0, outras: 0 }, respostas: 0, respostasPorSegmento: { odonto: 0, outras: 0 }, diagnosticos: 0, fechadas: 0, semInteresse: 0, reais: 0 });
export interface DesempenhoInstagram {
  hoje: ContagemInstagram;
  d7: ContagemInstagram;
  d30: ContagemInstagram;
  total: ContagemInstagram;
  /** Respostas ÷ abordagens (meta 10%), sobre o total; null sem abordagens. */
  taxaDeResposta: number | null;
  estadoDaResposta: EstadoDoTermometro;
  /** Diagnósticos ÷ respostas, sobre o total; null sem respostas. */
  taxaDeDiagnostico: number | null;
  ultima: RodadaAutomatica | null;
  /** Hora (HH:MM) do último registro de hoje do agente, de qualquer tipo; null sem registro hoje. */
  ultimoHoje: string | null;
  /** Dia útil, já passou das 10h (São Paulo) e o agente não gravou nada hoje. */
  naoRodouHoje: boolean;
}

/** Agente Muse Instagram: o boneco da Aquisição com esse nome ou essa origem. */
export function ehAgenteInstagram(b: { sala: string; nome: string; origens: readonly string[] }): boolean {
  const alvo = normalizarOrigem(AGENTE_INSTAGRAM);
  return b.sala === "Aquisição" && (normalizarOrigem(b.nome) === alvo || b.origens.some((o) => normalizarOrigem(o) === alvo));
}
/** Especialidade odontológica no texto (dentista, implante, ortodontia, odontologia e variações). */
export const ehOdonto = (texto: string) => /dentist|implant|ortodont|odonto/.test(normalizarOrigem(texto));
/** O tipo do registro do Agente Instagram pelo começo do texto; null se não é dele. */
export function tipoDoInstagram(texto: string): "abordagem" | "resposta" | "diagnostico" | "fechada" | "perdida" | null {
  const m = /^(abordagem enviada|proposta respondida|call agendada|proposta fechada|proposta perdida)\s*:\s*instagram\b/.exec(normalizarOrigem(texto.slice(0, 60)));
  if (!m) return null;
  return ({ "abordagem enviada": "abordagem", "proposta respondida": "resposta", "call agendada": "diagnostico", "proposta fechada": "fechada", "proposta perdida": "perdida" } as const)[m[1] as "abordagem enviada"];
}
/** A pessoa do registro: o que vem depois do primeiro " — ", até o próximo separador. */
export function pessoaDoRegistro(texto: string): string {
  const depois = texto.split(/\s[—–-]\s/)[1] ?? "";
  return normalizarOrigem(depois.split(/\s[—–-]\s|\(|,|;|\|/)[0] ?? "").trim();
}
/** Soma um registro do Agente Instagram; segmentoDaResposta vem da abordagem da mesma pessoa. */
export function somarInstagram(c: ContagemInstagram, texto: string, segmentoDaResposta: SegmentoInstagram | null = null): boolean {
  const tipo = tipoDoInstagram(texto);
  if (!tipo) return false;
  if (tipo === "abordagem") {
    c.abordagens++;
    c.porSegmento[ehOdonto(texto) ? "odonto" : "outras"]++;
  } else if (tipo === "resposta") {
    c.respostas++;
    const seg = segmentoDaResposta ?? (ehOdonto(texto) ? "odonto" : null);
    if (seg) c.respostasPorSegmento[seg]++;
  } else if (tipo === "diagnostico") c.diagnosticos++;
  else if (tipo === "fechada") {
    c.fechadas++;
    c.reais += valorEmReais(texto.slice(texto.indexOf(":") + 1));
  } else c.semInteresse++;
  return true;
}
/** A cor da taxa de resposta do Instagram contra a meta de 10%: cinza com menos de 20 abordagens. */
export function estadoDaTaxaInstagram(abordagens: number, respostas: number): EstadoDoTermometro {
  if (abordagens < MINIMO_PARA_TAXA) return "aprendendo";
  const t = respostas / abordagens;
  return t >= META_DO_INSTAGRAM ? "verde" : t >= META_DO_INSTAGRAM / 2 ? "amarelo" : "vermelho";
}
export const ehRodadaDoInstagram = (texto: string) => /^rodada automatica\s*:\s*instagram\b/.test(normalizarOrigem(texto.slice(0, 50)));

// ---- Meta do dia dos agentes da Aquisição
export type AgenteComMeta = "workana" | "99freela" | "linkedin" | "instagram";
export const METAS_DO_DIA: Record<AgenteComMeta, { indicador: string; acao: RegExp; unidade: string }> = {
  workana: { indicador: "meta_dia_workana", acao: /^proposta enviada\s*:/, unidade: "propostas" },
  "99freela": { indicador: "meta_dia_99freela", acao: /^proposta enviada\s*:/, unidade: "propostas" },
  linkedin: { indicador: "meta_dia_linkedin", acao: /^convite enviado\s*:/, unidade: "convites" },
  instagram: { indicador: "meta_dia_instagram", acao: /^abordagem enviada\s*:/, unidade: "abordagens" },
};
/** Que meta do dia o boneco tem: Workana, 99 Freela, LinkedIn Parceiros ou Muse Instagram; null nos outros. */
export function agenteComMeta(b: { sala: string; nome: string; origens: readonly string[] }): AgenteComMeta | null {
  const pl = plataformaDoBoneco(b);
  if (pl) return pl === "Workana" ? "workana" : "99freela";
  if (ehAgenteLinkedIn(b)) return "linkedin";
  if (ehAgenteInstagram(b)) return "instagram";
  return null;
}
/** "andamento": hoje já há registro do agente, mas a linha de fechamento ("Rodada automática:") ainda não saiu. */
export type EstadoDaMetaDoDia = "aguardando" | "andamento" | "batida" | "parcial" | "nao";
export interface DiaDaMeta {
  /** "24/12" */
  dia: string;
  estado: EstadoDaMetaDoDia;
  feito: number;
}
export interface MetaDoDia {
  agente: AgenteComMeta;
  unidade: string;
  meta: number;
  feito: number;
  estado: EstadoDaMetaDoDia;
  /** Hora (HH:MM) da "Rodada automática:" mais nova de hoje; null sem rodada hoje. */
  rodada: string | null;
  /** Parcial ou não bateu (só depois do fechamento): o motivo escrito na linha de fechamento; null: o agente não informou. */
  motivo: string | null;
  /** Clientes com "Proposta respondida:" hoje e sem "Mensagem enviada:" depois. */
  respostasSemRetorno: string[];
  /** Tudo o que a origem gravou hoje, do mais velho para o mais novo. */
  acoes: { hora: string; texto: string }[];
  /** Os últimos 7 dias, do mais velho para hoje. */
  semana: DiaDaMeta[];
}
/** Sem nenhum registro do dia: aguardando; senão ≥ meta verde, de 50% a 99% parcial, abaixo de 50% não bateu. */
export function estadoDaMetaDoDia(feito: number, meta: number, rodou: boolean): EstadoDaMetaDoDia {
  if (!rodou) return "aguardando";
  if (feito >= meta) return "batida";
  return feito >= meta * 0.5 ? "parcial" : "nao";
}
const PLATAFORMAS_DO_TEXTO = /^(workana|99 ?freelas?|up ?work|instagram|linkedin|google( ads)?|email|e-mail|whatsapp)$/;
/** O cliente de um registro: o primeiro trecho depois do prefixo e da plataforma ("@perfil", "Projeto X"). */
export function clienteDoRegistro(texto: string): { chave: string; nome: string } {
  const partes = texto.slice(texto.indexOf(":") + 1).split(/\s[—–-]\s|\s\|\s|;/).map((x) => x.trim()).filter(Boolean);
  while (partes.length > 1 && PLATAFORMAS_DO_TEXTO.test(normalizarOrigem(partes[0]!))) partes.shift();
  const nome = (partes[0] ?? "").replace(/,\s*R\$.*$/, "").trim();
  return { chave: normalizarOrigem(nome).replace(/[^\p{L}\p{N}@ ]/gu, "").replace(/\s+/g, " ").trim(), nome };
}
const curtoDe = (t: string, n = 180) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
/**
 * O motivo de não bater a meta: o que vem depois de "Problema", "Observação" ou "|" na rodada de hoje;
 * senão o registro de hoje mais novo que fala de captcha, limite, bloqueio, login ou "PDF: não".
 */
export function motivoDoDia(rodada: string | null, deHoje: readonly string[]): string | null {
  if (rodada) {
    const m = /(?:\bproblemas?\b|\bobserva[cç](?:[aã]o|[oõ]es)\b)\s*[:\-–—]?\s*(.+)|\|\s*(.+)/i.exec(rodada.slice(rodada.indexOf(":") + 1));
    const achado = (m?.[1] ?? m?.[2] ?? "").trim();
    if (achado) return curtoDe(achado);
  }
  for (let i = deHoje.length - 1; i >= 0; i--) if (/captcha|limite|bloque|\blogin\b|pdf\s*:\s*n[aã]o/i.test(deHoje[i]!)) return curtoDe(deHoje[i]!.trim());
  return null;
}
/** "Proposta respondida:" sem "Mensagem enviada:" depois, para o mesmo cliente (registros do mais velho para o mais novo). */
export function respostasSemRetorno(deHoje: readonly string[]): string[] {
  const faltam: string[] = [];
  deHoje.forEach((t, i) => {
    if (!/^proposta respondida\s*:/.test(normalizarOrigem(t.slice(0, 30)))) return;
    const c = clienteDoRegistro(t);
    const respondeu = deHoje.slice(i + 1).some((d) => /^mensagem enviada\s*:/.test(normalizarOrigem(d.slice(0, 30))) && (!c.chave || clienteDoRegistro(d).chave === c.chave));
    if (!respondeu && !faltam.includes(c.nome || "sem nome")) faltam.push(c.nome || "sem nome");
  });
  return faltam;
}
/** O motivo escrito na linha de fechamento: o trecho depois do "|"; sem "|", depois de "Problema"/"Observação"; senão null. */
export function motivoDaRodada(rodada: string): string | null {
  const barra = rodada.indexOf("|");
  if (barra >= 0) {
    const depois = rodada.slice(barra + 1).trim();
    return depois ? curtoDe(depois) : null;
  }
  return motivoDoDia(rodada, []);
}
/** "só 3 projetos que encaixam" na rodada: faltou oferta, não esforço (o trecho, ou null). */
export function faltaDeProjetos(rodada: string | null): string | null {
  const m = rodada ? /\bs[oó]\s+\d+\s+projetos?\s+que\s+encaix\w*[^.;|\n]*/i.exec(rodada) : null;
  return m ? curtoDe(m[0].trim()) : null;
}
/** A meta do dia de um boneco, pelos registros dele dos últimos 7 dias (em qualquer ordem). */
export function montarMetaDoDia(agente: AgenteComMeta, meta: number, registros: readonly { texto: string; quando: Date }[], agora: Date): MetaDoDia {
  const { acao, unidade } = METAS_DO_DIA[agente];
  const ordem = [...registros].sort((a, b) => a.quando.getTime() - b.quando.getTime());
  const porDia = new Map<string, { texto: string; quando: Date }[]>();
  for (const r of ordem) {
    const d = dataIsoEmSaoPaulo(r.quando);
    porDia.set(d, [...(porDia.get(d) ?? []), r]);
  }
  const hojeIso = dataIsoEmSaoPaulo(agora);
  const doDia = (iso: string) => {
    const lista = porDia.get(iso) ?? [];
    const rodadas = lista.filter((r) => ehRodadaAutomatica(r.texto));
    const feito = lista.filter((r) => acao.test(normalizarOrigem(r.texto.slice(0, 30)))).length;
    const ultimaRodada = rodadas.at(-1) ?? null;
    const poucos = faltaDeProjetos(ultimaRodada?.texto ?? null);
    // sai do cinza com o primeiro registro do dia da origem (não só com a "Rodada automática:")
    const estado = estadoDaMetaDoDia(feito, meta, lista.length > 0);
    // hoje, antes da linha de fechamento: em andamento (nunca "não bateu" antes de fechar)
    if (iso === hojeIso && lista.length > 0 && !ultimaRodada) return { lista, ultimaRodada, feito, poucos, estado: "andamento" as const };
    // a rodada diz "só X projetos que encaixam": amarelo com esse motivo, nunca vermelho
    return { lista, ultimaRodada, feito, poucos, estado: estado === "nao" && poucos ? ("parcial" as const) : estado };
  };
  const hoje = doDia(hojeIso);
  const fechamento = hoje.ultimaRodada?.texto ?? null;
  const textos = hoje.lista.map((r) => r.texto);
  return {
    agente,
    unidade,
    meta,
    feito: hoje.feito,
    estado: hoje.estado,
    rodada: hoje.ultimaRodada ? formatarHora(hoje.ultimaRodada.quando) : null,
    motivo: (hoje.estado === "parcial" || hoje.estado === "nao") && fechamento ? (fechamento.includes("|") ? motivoDaRodada(fechamento) : (hoje.poucos ?? motivoDaRodada(fechamento))) : null,
    respostasSemRetorno: respostasSemRetorno(textos),
    acoes: hoje.lista.map((r) => ({ hora: formatarHora(r.quando), texto: r.texto })),
    semana: Array.from({ length: 7 }, (_, i) => {
      const iso = dataIsoEmSaoPaulo(agora, i - 6);
      const d = doDia(iso);
      return { dia: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`, estado: d.estado, feito: d.feito };
    }),
  };
}

// ---- Agente Google Ads
export const AGENTE_GOOGLE = "Agente Google Ads";
export const SITES_DO_AB = ["Evoluze", "Gustavo"] as const;
export type SiteDoAB = (typeof SITES_DO_AB)[number];
export interface ContagemGoogle {
  leads: number;
  qualificados: number;
  calls: number;
  fechadas: number;
  reais: number;
  /** O A/B: leads e qualificados de cada site, pelo texto da linha do lead. */
  porSite: Record<SiteDoAB, { leads: number; qualificados: number }>;
}
export const contagemGoogleVazia = (): ContagemGoogle => ({ leads: 0, qualificados: 0, calls: 0, fechadas: 0, reais: 0, porSite: { Evoluze: { leads: 0, qualificados: 0 }, Gustavo: { leads: 0, qualificados: 0 } } });
/** Os números da última "Rodada automática: Google Ads" (null: o texto não traz). */
export interface NumerosDaRodadaGoogle {
  gasto: number | null;
  cliques: number | null;
  cpc: number | null;
  leads: number | null;
  qualificados: number | null;
  cpl: number | null;
}
export interface DesempenhoGoogle {
  hoje: ContagemGoogle;
  d7: ContagemGoogle;
  d30: ContagemGoogle;
  total: ContagemGoogle;
  ultima: RodadaAutomatica | null;
  numeros: NumerosDaRodadaGoogle | null;
  ultimoHoje: string | null;
  /** Já passou das 10h (São Paulo) e o agente não gravou nada hoje. */
  naoRodouHoje: boolean;
  /** Status da campanha pelo registro mais novo que fala dela ("campanha … pausada" / "ativa"); null sem nenhum. */
  campanha?: StatusDaCampanha | null;
  /** O registro mais novo do agente: quando e o texto. */
  ultimaLeitura?: { quando: string; texto: string } | null;
}
export interface StatusDaCampanha {
  estado: "pausada" | "ativa";
  quando: string;
  texto: string;
}
/** "pausada" / "ativa" quando o registro fala da campanha (pendências não contam); senão null. */
export function statusDaCampanhaNoTexto(texto: string): "pausada" | "ativa" | null {
  const t = normalizarOrigem(texto);
  if (/^pendencia/.test(t) || !/\bcampanhas?\b/.test(t)) return null;
  const pausa = t.search(/\b(pausad[ao]s?|pausei|pausou|parad[ao])\b/);
  const ativa = t.search(/\b(ativa|ativad[ao]s?|ativei|ativou|reativad[ao]|no ar|rodando)\b/);
  if (pausa < 0 && ativa < 0) return null;
  // as duas no texto ("pausada, será ativada"): vale a que vem primeiro
  return ativa < 0 || (pausa >= 0 && pausa < ativa) ? "pausada" : "ativa";
}
export function ehAgenteGoogle(b: { sala: string; nome: string; origens: readonly string[] }): boolean {
  const alvo = normalizarOrigem(AGENTE_GOOGLE);
  return b.sala === "Aquisição" && (normalizarOrigem(b.nome) === alvo || b.origens.some((o) => normalizarOrigem(o) === alvo));
}
export const ehRodadaDoGoogle = (texto: string) => /^rodada automatica\s*:\s*google( ads)?\b/.test(normalizarOrigem(texto.slice(0, 50)));
/** O site do A/B citado no texto (o primeiro que aparecer), ou null. */
export function siteDoTexto(texto: string): SiteDoAB | null {
  const t = normalizarOrigem(texto.slice(texto.indexOf(":") + 1));
  const e = t.search(/evoluze/);
  const g = t.search(/gustavo/);
  if (e < 0 && g < 0) return null;
  return g < 0 || (e >= 0 && e < g) ? "Evoluze" : "Gustavo";
}
export function somarGoogle(c: ContagemGoogle, texto: string): boolean {
  const m = /^(lead recebido|lead qualificado|call agendada|proposta fechada)\s*:/.exec(normalizarOrigem(texto.slice(0, 40)));
  if (!m) return false;
  const site = siteDoTexto(texto);
  if (m[1] === "lead recebido") {
    c.leads++;
    if (site) c.porSite[site].leads++;
  } else if (m[1] === "lead qualificado") {
    c.qualificados++;
    if (site) c.porSite[site].qualificados++;
  } else if (m[1] === "call agendada") c.calls++;
  else {
    c.fechadas++;
    c.reais += valorEmReais(texto.slice(texto.indexOf(":") + 1));
  }
  return true;
}
/** Número em português ("1.234,56", "2,10", "50") ou null. */
function numeroPt(t: string | undefined): number | null {
  if (!t) return null;
  let v = t.replace(/[.,]$/, "");
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, "").replace(",", ".");
  else if (/\.\d{3}/.test(v)) v = v.replace(/\./g, "");
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
/** Lê gasto, cliques, CPC, leads, qualificados e CPL do texto da rodada ("gasto R$ 120,50", "35 cliques", "CPC: R$ 3,44"…). */
export function lerRodadaGoogle(texto: string): NumerosDaRodadaGoogle {
  const t = normalizarOrigem(texto);
  const achar = (rotulos: string) => {
    const depois = new RegExp(`\\b(?:${rotulos})\\b\\s*(?:[:=]|de)?\\s*(?:r\\$\\s*)?(\\d[\\d.,]*)`).exec(t);
    if (depois) return numeroPt(depois[1]);
    const antes = new RegExp(`(?:r\\$\\s*)?(\\d[\\d.,]*)\\s*(?:${rotulos})\\b`).exec(t);
    return antes ? numeroPt(antes[1]) : null;
  };
  return { gasto: achar("gasto|gastos|investido|investimento"), cliques: achar("cliques|clique"), cpc: achar("cpc"), leads: achar("leads|lead"), qualificados: achar("qualificados|qualificado"), cpl: achar("cpl") };
}

// ---- Painel da sala Aquisição: o núcleo inteiro, somando todos os bonecos da sala
export const META_DE_RESPOSTA_DA_SALA = 0.1;
export type TipoNaSala = "envio" | "seguimento" | "resposta" | "qualificada" | "call" | "fechada" | "perdida";
export interface NumerosDaSala {
  envios: number;
  seguimento: number;
  respostas: number;
  calls: number;
  fechadas: number;
  perdidas: number;
  /** Soma do "R$X/mês" das fechadas. */
  reais: number;
  /** "PDF enviado:" e "Proposta enviada: … | PDF: sim". */
  pdfs: number;
  /** "Lead qualificado:" (Google Ads): respostas qualificadas. */
  qualificadas: number;
}
export const numerosDaSalaVazios = (): NumerosDaSala => ({ envios: 0, seguimento: 0, respostas: 0, calls: 0, fechadas: 0, perdidas: 0, reais: 0, pdfs: 0, qualificadas: 0 });
export const PERIODOS_DA_SALA = [
  { id: "hoje", nome: "Hoje", anterior: "ontem" },
  { id: "ontem", nome: "Ontem", anterior: "anteontem" },
  { id: "d7", nome: "7 dias", anterior: "7 dias anteriores" },
  { id: "d30", nome: "30 dias", anterior: "30 dias anteriores" },
] as const;
export type PeriodoDaSala = (typeof PERIODOS_DA_SALA)[number]["id"];
/** Primeiro e último dia (aaaa-mm-dd, São Paulo) de cada período e do período anterior equivalente. */
export function diasDoPeriodo(periodo: PeriodoDaSala, agora: Date): { atual: [string, string]; anterior: [string, string] } {
  const d = (n: number) => dataIsoEmSaoPaulo(agora, n);
  switch (periodo) {
    case "hoje":
      return { atual: [d(0), d(0)], anterior: [d(-1), d(-1)] };
    case "ontem":
      return { atual: [d(-1), d(-1)], anterior: [d(-2), d(-2)] };
    case "d7":
      return { atual: [d(-6), d(0)], anterior: [d(-13), d(-7)] };
    default:
      return { atual: [d(-29), d(0)], anterior: [d(-59), d(-30)] };
  }
}
/** O tipo do registro pelo começo do texto; null para rodadas, decisões e avisos. */
export function tipoNaSala(texto: string): { tipo: TipoNaSala; quantos: number } | null {
  const t = normalizarOrigem(texto.slice(0, 40));
  const m = /^(proposta enviada|abordagem enviada|convite enviado|convites enviados|mensagem enviada|pdf enviado|proposta respondida|lead recebido|lead qualificado|call agendada|call realizada|proposta fechada|proposta perdida)\s*:/.exec(t);
  if (!m) return null;
  switch (m[1]) {
    case "lead recebido":
      return { tipo: "resposta", quantos: 1 };
    case "lead qualificado":
      return { tipo: "qualificada", quantos: 1 };
    case "convites enviados": {
      const n = /\d+/.exec(texto.slice(texto.indexOf(":") + 1));
      return { tipo: "envio", quantos: n ? Number(n[0]) : 1 };
    }
    case "proposta enviada":
    case "abordagem enviada":
    case "convite enviado":
      return { tipo: "envio", quantos: 1 };
    case "mensagem enviada":
    case "pdf enviado":
      return { tipo: "seguimento", quantos: 1 };
    case "proposta respondida":
      return { tipo: "resposta", quantos: 1 };
    case "call agendada":
    case "call realizada":
      return { tipo: "call", quantos: 1 };
    case "proposta fechada":
      return { tipo: "fechada", quantos: 1 };
    default:
      return { tipo: "perdida", quantos: 1 };
  }
}
export function somarNaSala(n: NumerosDaSala, texto: string): boolean {
  const t = tipoNaSala(texto);
  if (!t) return false;
  if (t.tipo === "envio") {
    n.envios += t.quantos;
    if (/\|\s*pdf\s*:\s*sim\b/i.test(texto)) n.pdfs++;
  } else if (t.tipo === "seguimento") {
    n.seguimento++;
    if (/^\s*pdf enviado/i.test(texto)) n.pdfs++;
  } else if (t.tipo === "resposta") n.respostas++;
  else if (t.tipo === "qualificada") n.qualificadas++;
  else if (t.tipo === "call") n.calls++;
  else if (t.tipo === "fechada") {
    n.fechadas++;
    n.reais += valorEmReais(texto.slice(texto.indexOf(":") + 1));
  } else n.perdidas++;
  return true;
}
export interface AgenteDaSala {
  /** Única por linha: o id do boneco, ou "id:Workana" nas linhas por plataforma. */
  chave: string;
  id: number;
  nome: string;
  /** Só nas linhas por plataforma do Agente de Propostas. */
  plataforma?: Plataforma | null;
  /** Última "Caixa verificada:" da plataforma (data e hora), quando houver. */
  ultimaCaixa?: string | null;
  /** Hora (HH:MM) do último registro de hoje, de qualquer tipo; null sem registro hoje. */
  ultimoHoje: string | null;
  periodos: Record<PeriodoDaSala, NumerosDaSala>;
}
export interface PainelDaAquisicao {
  periodos: Record<PeriodoDaSala, { atual: NumerosDaSala; anterior: NumerosDaSala }>;
  agentes: AgenteDaSala[];
}
/** Um registro de um boneco da Aquisição: o id evita contar duas vezes um registro de dois bonecos. */
export interface RegistroDaSala {
  id: number;
  boneco: number;
  texto: string;
  quando: Date;
}
/** Soma os registros de todos os bonecos da sala, por período, no total e por agente. */
export function montarPainelDaAquisicao(bonecos: readonly { id: number; nome: string; porPlataforma?: boolean; plataforma?: Plataforma }[], registros: readonly RegistroDaSala[], agora: Date, callsRealizadas: readonly { id: number; texto: string; quando: Date }[] = []): PainelDaAquisicao {
  const hojeIso = dataIsoEmSaoPaulo(agora);
  const limites = Object.fromEntries(PERIODOS_DA_SALA.map((p) => [p.id, diasDoPeriodo(p.id, agora)])) as Record<PeriodoDaSala, ReturnType<typeof diasDoPeriodo>>;
  const dentro = (dia: string, [de, ate]: [string, string]) => dia >= de && dia <= ate;
  const periodos = Object.fromEntries(PERIODOS_DA_SALA.map((p) => [p.id, { atual: numerosDaSalaVazios(), anterior: numerosDaSalaVazios() }])) as PainelDaAquisicao["periodos"];
  type Linha = AgenteDaSala & { ultimoMs: number; caixaMs: number };
  const vazia = (b: { id: number; nome: string; plataforma?: Plataforma }, plataforma?: Plataforma | null): Linha => ({
    chave: plataforma === undefined ? String(b.id) : `${b.id}:${plataforma ?? "sem"}`,
    id: b.id,
    nome: plataforma === undefined ? b.nome : `${b.nome} · ${plataforma ?? "sem plataforma"}`,
    ...(plataforma === undefined ? (b.plataforma ? { plataforma: b.plataforma, ultimaCaixa: null } : {}) : { plataforma, ultimaCaixa: null }),
    ultimoHoje: null,
    ultimoMs: 0,
    caixaMs: 0,
    periodos: Object.fromEntries(PERIODOS_DA_SALA.map((p) => [p.id, numerosDaSalaVazios()])) as Record<PeriodoDaSala, NumerosDaSala>,
  });
  // o Agente de Propostas vira uma linha por plataforma (e uma "sem plataforma" só se aparecer algo nela)
  const linhas = new Map<string, Linha>();
  const porPlataforma = new Map<number, { id: number; nome: string }>();
  for (const b of bonecos)
    if (b.porPlataforma) {
      porPlataforma.set(b.id, b);
      for (const pl of PLATAFORMAS) linhas.set(`${b.id}:${pl}`, vazia(b, pl));
    } else linhas.set(String(b.id), vazia(b));
  const vistos = new Set<number>();
  for (const r of registros) {
    const dividido = porPlataforma.get(r.boneco);
    let a: Linha | undefined;
    if (dividido) {
      const pl = plataformaDoTexto(r.texto);
      const chave = `${r.boneco}:${pl ?? "sem"}`;
      a = linhas.get(chave);
      if (!a && !pl && (tipoNaSala(r.texto) || /^\s*caixa verificada\s*:/i.test(r.texto))) linhas.set(chave, (a = vazia(dividido, null)));
      if (!a) {
        // um registro sem plataforma que não conta (decisão, aviso) ainda diz que o agente rodou hoje
        if (dataIsoEmSaoPaulo(r.quando) === hojeIso) for (const p of PLATAFORMAS) {
          const l = linhas.get(`${r.boneco}:${p}`)!;
          if (r.quando.getTime() > l.ultimoMs) (l.ultimoMs = r.quando.getTime()), (l.ultimoHoje = formatarHora(r.quando));
        }
        continue;
      }
    } else a = linhas.get(String(r.boneco));
    if (!a) continue;
    if (a.plataforma !== undefined && /^\s*caixa verificada\s*:/i.test(r.texto) && r.quando.getTime() > a.caixaMs) {
      a.caixaMs = r.quando.getTime();
      a.ultimaCaixa = formatarDataHora(r.quando);
    }
    const dia = dataIsoEmSaoPaulo(r.quando);
    if (dia === hojeIso && r.quando.getTime() > a.ultimoMs) {
      a.ultimoMs = r.quando.getTime();
      a.ultimoHoje = formatarHora(r.quando);
    }
    if (!tipoNaSala(r.texto)) continue;
    const novo = !vistos.has(r.id);
    vistos.add(r.id);
    for (const p of PERIODOS_DA_SALA) {
      if (dentro(dia, limites[p.id].atual)) {
        somarNaSala(a.periodos[p.id], r.texto);
        if (novo) somarNaSala(periodos[p.id].atual, r.texto);
      } else if (novo && dentro(dia, limites[p.id].anterior)) somarNaSala(periodos[p.id].anterior, r.texto);
    }
  }
  // "Call realizada:" de qualquer origem (o Leitor de Reuniões, por exemplo) soma nas calls da sala
  for (const r of callsRealizadas) {
    if (vistos.has(r.id) || !/^\s*call realizada\s*:/i.test(r.texto)) continue;
    vistos.add(r.id);
    const dia = dataIsoEmSaoPaulo(r.quando);
    for (const p of PERIODOS_DA_SALA) {
      if (dentro(dia, limites[p.id].atual)) periodos[p.id].atual.calls++;
      else if (dentro(dia, limites[p.id].anterior)) periodos[p.id].anterior.calls++;
    }
  }
  return { periodos, agentes: [...linhas.values()].map(({ ultimoMs: _, caixaMs: __, ...a }) => a) };
}

// ---- Agente LinkedIn Parceiros
export const AGENTE_LINKEDIN = "Agente LinkedIn Parceiros";
export const META_DO_LINKEDIN = 0.15;
/** O que o Agente LinkedIn registrou num período, pelo começo do texto ("Convite enviado: LinkedIn — …"). */
export interface ContagemLinkedIn {
  convites: number;
  aceites: number;
  mensagens: number;
  /** Mensagens por toque: 1, 2 e 3 (as que não dizem o toque ficam só no total). */
  toques: [number, number, number];
  pdfs: number;
  respostas: number;
  calls: number;
  fechadas: number;
  perdidas: number;
  /** Soma do "R$X/mês" das "Proposta fechada: LinkedIn". */
  reais: number;
}
export const contagemLinkedInVazia = (): ContagemLinkedIn => ({ convites: 0, aceites: 0, mensagens: 0, toques: [0, 0, 0], pdfs: 0, respostas: 0, calls: 0, fechadas: 0, perdidas: 0, reais: 0 });
export interface DesempenhoLinkedIn {
  hoje: ContagemLinkedIn;
  d7: ContagemLinkedIn;
  d30: ContagemLinkedIn;
  total: ContagemLinkedIn;
  /** Aceites ÷ convites (meta 15%), sobre o total; null sem convites. */
  taxaDeAceite: number | null;
  estadoDoAceite: EstadoDoTermometro;
  /** Respostas ÷ aceites (meta 15%), sobre o total; null sem aceites. */
  taxaDeResposta: number | null;
  estadoDaResposta: EstadoDoTermometro;
  /** Calls ÷ respostas, sobre o total; null sem respostas. */
  taxaDeCall: number | null;
  ultima: RodadaAutomatica | null;
  /** Hora (HH:MM) do último registro de hoje do agente, de qualquer tipo; null sem registro hoje. */
  ultimoHoje: string | null;
  /** Dia útil, já passou das 10h (São Paulo) e o agente não gravou nada hoje. */
  naoRodouHoje: boolean;
}

/** Agente LinkedIn: o boneco da Aquisição com esse nome ou essa origem. */
export function ehAgenteLinkedIn(b: { sala: string; nome: string; origens: readonly string[] }): boolean {
  const alvo = normalizarOrigem(AGENTE_LINKEDIN);
  return b.sala === "Aquisição" && (normalizarOrigem(b.nome) === alvo || b.origens.some((o) => normalizarOrigem(o) === alvo));
}

/** Soma um registro do Agente LinkedIn na contagem; false se o texto não começa com um dos marcadores. */
export function somarLinkedIn(c: ContagemLinkedIn, texto: string): boolean {
  const m = /^(convite enviado|convite aceito|mensagem enviada|pdf enviado|proposta respondida|call agendada|proposta fechada|proposta perdida)\s*:\s*linkedin\b/.exec(normalizarOrigem(texto.slice(0, 60)));
  if (!m) return false;
  switch (m[1]) {
    case "convite enviado":
      c.convites++;
      break;
    case "convite aceito":
      c.aceites++;
      break;
    case "mensagem enviada": {
      c.mensagens++;
      const t = /toque\s*([123])\b/.exec(normalizarOrigem(texto));
      if (t) c.toques[Number(t[1]) - 1]!++;
      break;
    }
    case "pdf enviado":
      c.pdfs++;
      break;
    case "proposta respondida":
      c.respostas++;
      break;
    case "call agendada":
      c.calls++;
      break;
    case "proposta fechada":
      c.fechadas++;
      c.reais += valorEmReais(texto.slice(texto.indexOf(":") + 1));
      break;
    default:
      c.perdidas++;
  }
  return true;
}

/** A cor de uma taxa do LinkedIn contra a meta de 15%: cinza com menos de 20 na base; amarelo a partir da metade da meta. */
export function estadoDaTaxaLinkedIn(base: number, parte: number): EstadoDoTermometro {
  if (base < MINIMO_PARA_TAXA) return "aprendendo";
  const t = parte / base;
  return t >= META_DO_LINKEDIN ? "verde" : t >= META_DO_LINKEDIN / 2 ? "amarelo" : "vermelho";
}
export const ehRodadaDoLinkedIn = (texto: string) => /^rodada automatica\s*:\s*linkedin\b/.test(normalizarOrigem(texto.slice(0, 50)));
/** Dia útil (segunda a sexta) pela data "aaaa-mm-dd". */
export const ehDiaUtil = (iso: string) => ![0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay());

export type CorDeMeta = "verde" | "amarelo" | "vermelho";
/** A última linha "Rodada automática:" de um boneco de proposta. */
export interface RodadaAutomatica {
  quando: string;
  texto: string;
  /** O texto fala de erro, falha, bloqueio ou problema. */
  problema: boolean;
}
export type Plataforma = "Workana" | "99Freelas";
export const PLATAFORMAS: readonly Plataforma[] = ["Workana", "99Freelas"];
/** Os números de uma plataforma (ou do total) no painel do Agente de Propostas. */
export interface NumerosDaPlataforma {
  nome: Plataforma | "Total";
  hoje: ContagemDePropostas;
  d7: ContagemDePropostas;
  d30: ContagemDePropostas;
  /** Propostas enviadas nos últimos 30 dias sem resposta, perda ou fechamento. */
  emAberto: number;
  /** Respondidas ÷ enviadas, 30 dias; null sem envios. */
  taxa: number | null;
  estadoDaTaxa: EstadoDoTermometro;
  /** Só na 99Freelas: a meta de 100% das propostas com PDF (30 dias). */
  pdf: CorDeMeta | null;
  /** Linhas "Caixa verificada:" contadas por período. */
  caixas: { hoje: number; d7: number; d30: number };
}
export interface RodadaDaPlataforma {
  plataforma: Plataforma;
  ultima: RodadaAutomatica | null;
  /** Hora (HH:MM) do último registro de hoje desta plataforma (ou sem plataforma no texto); null sem registro hoje. */
  ultimoHoje: string | null;
  /** A última "Caixa verificada:" desta plataforma (ou sem plataforma no texto). */
  ultimaCaixa: { quando: string; texto: string } | null;
  /** Já passou das 10h (São Paulo) e o agente não gravou nada desta plataforma hoje. */
  naoRodouHoje: boolean;
}
export interface DesempenhoDePropostas {
  /** Boneco de uma plataforma só (Workana ou 99Freelas): só ela em plataformas e rodadas; null no antigo Agente de Propostas. */
  plataforma: Plataforma | null;
  /** Workana, 99Freelas e Total, nessa ordem; num boneco de uma plataforma só, só ela. */
  plataformas: NumerosDaPlataforma[];
  rodadas: RodadaDaPlataforma[];
  /** Enviadas nos últimos 7 dias (total), contra a meta de volume. */
  daSemana: number;
  estadoDoVolume: CorDeMeta;
  /** Enviadas por dia (total), dos últimos 14 dias, do mais velho para hoje. */
  porDia: { dia: string; enviadas: number }[];
}

/** A plataforma pelo texto do registro: "Workana" ou "99Freelas"; null se não diz. */
export function plataformaDoTexto(texto: string): Plataforma | null {
  const t = normalizarOrigem(texto);
  // primeiro, logo depois do prefixo ("Proposta enviada: Workana —")
  const logo = /^[^:]{1,40}:\s*(workana|99 ?freelas?)\b/.exec(t);
  if (logo) return logo[1] === "workana" ? "Workana" : "99Freelas";
  const w = t.search(/workana/);
  const n = t.search(/99 ?freelas?/);
  if (w < 0 && n < 0) return null;
  return n < 0 || (w >= 0 && w < n) ? "Workana" : "99Freelas";
}

/** A cor do PDF no 99 Freela: verde com todas as enviadas com PDF, vermelho abaixo; null sem envios. */
export function estadoDoPdf(c: ContagemDePropostas): CorDeMeta | null {
  return c.enviadas ? (c.comPdf >= c.enviadas ? "verde" : "vermelho") : null;
}
export const META_DE_RESPOSTA = 0.1;
export const META_DE_VOLUME = 5;
export const MINIMO_PARA_TAXA = 20;
export const HORA_DA_RODADA = 10;

/** As origens de um participante, mais os pedaços vizinhos juntos de novo (para títulos de chat com vírgula). */
export function origensComVirgula(origem: unknown): string[] {
  const unicas = new Set(separarOrigens(origem));
  if (typeof origem === "string") {
    const pedacos = origem.split(",").map((x) => x.trim()).filter(Boolean);
    for (let i = 0; i < pedacos.length; i++) for (let j = i + 2; j <= pedacos.length; j++) unicas.add(normalizarOrigem(pedacos.slice(i, j).join(", ")));
  }
  return [...unicas];
}

/** O boneco que concentra as propostas de Workana e 99Freelas. */
export const AGENTE_DE_PROPOSTAS = "Agente de Propostas";
/**
 * A plataforma de um boneco de propostas de uma plataforma só: "Workana (chat)" → Workana,
 * "Agente 99 Freela" → 99Freelas (pelo nome; sem plataforma no nome, pelas origens, fora a do
 * antigo Agente de Propostas). null fora da Aquisição ou sem plataforma.
 */
export function plataformaDoBoneco(b: { sala: string; nome: string; origens: readonly string[] }): Plataforma | null {
  if (b.sala !== "Aquisição") return null;
  const achar = (t: string): Plataforma | null => (/\bworkana\b/.test(t) ? "Workana" : /\b99 ?freelas?\b/.test(t) ? "99Freelas" : null);
  const antiga = normalizarOrigem(AGENTE_DE_PROPOSTAS);
  return achar(normalizarOrigem(b.nome)) ?? b.origens.map(normalizarOrigem).filter((o) => o !== antiga && !o.includes(",")).map(achar).find(Boolean) ?? null;
}
/** Boneco de proposta da Aquisição: o antigo "Agente de Propostas" (as duas plataformas) ou um boneco de uma plataforma só. */
export function ehBonecoDePropostas(b: { sala: string; nome: string; origens: readonly string[] }): boolean {
  const alvo = normalizarOrigem(AGENTE_DE_PROPOSTAS);
  return b.sala === "Aquisição" && (normalizarOrigem(b.nome) === alvo || b.origens.some((o) => normalizarOrigem(o) === alvo) || plataformaDoBoneco(b) !== null);
}
/**
 * O boneco recebe o registro? Do histórico da origem antiga "Agente de Propostas", um boneco de uma
 * plataforma só fica apenas com as linhas da sua plataforma (ou sem plataforma no texto).
 */
/**
 * Origens que só contam até um dia (inclusive): o chat "Agente 99 Freela" saiu da sala em 30/12,
 * e só as linhas dele desse dia somam no boneco do chat antigo do 99.
 */
export const ORIGENS_ATE_O_DIA: Record<string, string> = { "agente 99 freela": "2026-12-30" };
export function aceitaRegistro(b: { sala: string; nome: string; origens: readonly string[] }, origem: string, texto: string, quando?: Date): boolean {
  const limite = ORIGENS_ATE_O_DIA[normalizarOrigem(origem)];
  if (limite && quando && dataIsoEmSaoPaulo(quando) > limite) return false;
  const pb = plataformaDoBoneco(b);
  if (!pb || normalizarOrigem(origem) !== normalizarOrigem(AGENTE_DE_PROPOSTAS)) return true;
  const pt = plataformaDoTexto(texto);
  return pt === null || pt === pb;
}

/** A cor da taxa de resposta (30 dias) contra a meta de 10%; cinza com menos de 20 enviadas. */
export function estadoDaTaxa(enviadas: number, respondidas: number): EstadoDoTermometro {
  if (enviadas < MINIMO_PARA_TAXA) return "aprendendo";
  const t = respondidas / enviadas;
  return t >= META_DE_RESPOSTA ? "verde" : t >= 0.05 ? "amarelo" : "vermelho";
}

/** A cor da meta de volume (≥5 por semana), como as outras metas: dentro verde, até 20% abaixo amarelo. */
export function estadoDoVolume(daSemana: number): CorDeMeta {
  const fora = daSemana >= META_DE_VOLUME ? 0 : (META_DE_VOLUME - daSemana) / META_DE_VOLUME;
  return fora === 0 ? "verde" : fora > 0.2 ? "vermelho" : "amarelo";
}

export const ehRodadaAutomatica = (texto: string) => /^rodada automatica\s*:/.test(normalizarOrigem(texto.slice(0, 30)));
export const problemaNaRodada = (texto: string) => /erro|falh|problema|bloque|captcha|nao (rodou|conseg|envio|foi)|travou|expir/.test(normalizarOrigem(texto));

/** A chave de uma proposta pelo título: sem o marcador, sem a plataforma, até o primeiro separador. */
export function chaveDaProposta(texto: string): string {
  let resto = texto.slice(texto.indexOf(":") + 1);
  resto = resto.replace(/^\s*(workana|99\s*freelas?|up\s*work)\s*[—–\-,:]\s*/i, "");
  resto = resto.split(/\s[—–-]\s|,\s*R\$|\(R\$|;/)[0] ?? resto;
  return normalizarOrigem(resto).replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Quantas propostas seguem em aberto: cada resposta, perda ou fechamento fecha a enviada de mesmo título;
 * sem título igual, fecha a mais antiga ainda aberta. Eventos do mais velho para o mais novo.
 */
export function contarEmAberto(eventos: { tipo: "enviada" | "fecha"; chave: string }[]): number {
  const abertas: string[] = [];
  const casa = (a: string, b: string) => a.length >= 8 && b.length >= 8 && (a.startsWith(b.slice(0, 30)) || b.startsWith(a.slice(0, 30)));
  for (const e of eventos) {
    if (e.tipo === "enviada") abertas.push(e.chave);
    else {
      const i = abertas.findIndex((a) => casa(a, e.chave));
      if (i >= 0) abertas.splice(i, 1);
      else if (abertas.length) abertas.shift();
    }
  }
  return abertas.length;
}
export const FRASE_DO_TERMOMETRO: Record<EstadoDoTermometro, string> = { verde: "Vale manter", amarelo: "Ajustar", vermelho: "Rever ou pausar", aprendendo: "Ainda aprendendo" };
export const NOME_DO_TERMOMETRO: Record<EstadoDoTermometro, string> = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho", aprendendo: "aprendendo" };

export const contagemVazia = (): ContagemDePropostas => ({ enviadas: 0, respondidas: 0, calls: 0, fechadas: 0, perdidas: 0, reais: 0, comPdf: 0 });

/** Lê "R$ 1.500", "R$ 1.500,00" ou "R$ 1500.50"; 0 sem valor. */
export function valorEmReais(texto: string): number {
  const m = /R\$\s*(\d[\d.,]*)/i.exec(texto);
  if (!m) return 0;
  let t = m[1]!.replace(/[.,]$/, "");
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/\.\d{1,2}$/.test(t) && !/\.\d{3}/.test(t)) t = t.replace(/,/g, "");
  else t = t.replace(/[.,]/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** Soma um registro na contagem, se o texto começa com um dos marcadores das propostas. */
export function somarProposta(c: ContagemDePropostas, texto: string): boolean {
  const m = /^(proposta enviada|convites enviados|proposta respondida|call agendada|proposta fechada|proposta perdida|pdf enviado)\s*:/.exec(normalizarOrigem(texto.slice(0, 40)));
  if (!m) return false;
  const resto = texto.slice(texto.indexOf(":") + 1);
  switch (m[1]!.toLowerCase()) {
    case "proposta enviada":
      c.enviadas++;
      if (/\|\s*pdf\s*:\s*sim\b/i.test(resto)) c.comPdf++;
      break;
    case "pdf enviado":
      c.comPdf++;
      break;
    case "convites enviados": {
      const n = /\d+/.exec(resto);
      c.enviadas += n ? Number(n[0]) : 1;
      break;
    }
    case "proposta respondida":
      c.respondidas++;
      break;
    case "call agendada":
      c.calls++;
      break;
    case "proposta fechada":
      c.fechadas++;
      c.reais += valorEmReais(resto);
      break;
    default:
      c.perdidas++;
  }
  return true;
}

/** A cor do termômetro, pelos últimos 30 dias. */
export function estadoDoTermometro(d30: ContagemDePropostas, diasDesdeOPrimeiro: number | null): EstadoDoTermometro {
  if (diasDesdeOPrimeiro === null || diasDesdeOPrimeiro < 14) return "aprendendo";
  if (d30.fechadas > 0) return "verde";
  if (d30.respondidas + d30.calls > 0) return "amarelo";
  return "vermelho";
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
  | {
      ok: true;
      /** Só os ativos (sem os arquivados). */
      bonecos: Boneco[];
      arquivados: Boneco[];
      blocos: BlocoDoEscritorio[];
      semDono: RegistroCurto[];
      ligacoes: LigacaoEntreSalas[];
      placas: PlacaDaSala[];
      /** Todas as metas (ativas e não), já medidas, para a aba Metas. */
      metas: MetaMedida[];
      /** Os clientes ativos sentados na sala Clientes. */
      clientes: ClienteNaSala[];
      /** Quantos lugares a sala Clientes tem (no mínimo LUGARES_DA_CARTEIRA). */
      lugaresDeClientes: number;
      /** Topo da sala Retenção: verdes, amarelos, vermelhos e MRR em risco. */
      saudeDosClientes?: ResumoDaSaude | null;
      /** As faixas A, B e C da sala Clientes, nessa ordem. */
      faixasDeClientes: FaixaDaSala[];
      /** O painel da sala Aquisição (null: os registros não puderam ser lidos). */
      painelDaAquisicao: PainelDaAquisicao | null;
      /** "Hoje: X de N agentes bateram a meta" (N: agentes da Aquisição com meta do dia ativa); null sem nenhum. */
      metasDoDia: { batidas: number; total: number } | null;
      /** O Leitor de WhatsApp da zona dos líderes: conexão e humor dos clientes. */
      leitorDeWhatsApp?: LeitorDeWhatsApp;
      /** A bolinha de status da conexão do Leitor (whatsapp_status); null se não deu para ler. */
      statusDoWhatsapp?: LeituraDoStatus;
      /** Sala Financeiro: a placa de saúde financeira do mês, com o MRR ativo. */
      financeiro?: FinanceiroDoMes & { mrr: number | null };
      /** Sala Direção: a "Visão da Direção" mais recente (null: nenhuma ainda). */
      visaoDaDirecao?: VisaoDaDirecao | null;
      /** O Leitor de Reuniões da zona dos líderes: status, reuniões lidas, pendências e não identificadas. */
      leitorDeReunioes?: LeitorDeReunioes;
      lidoEmHora: string;
    }
  | { ok: false; falha: FalhaGeral };

const DIA = 24 * 60 * 60 * 1000;
const NO_PAINEL = 5;

const semAcento = (v: unknown) =>
  typeof v === "string"
    ? v
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_")
    : "";

/** A etapa escrita pelo James ("em teste", "em_teste", "Em Teste"…); outro texto conta como vazio. */
/** Bonecos com status fixo "em espera" (pelo nome, na Incubadora). */
export const BONECOS_EM_ESPERA = ["Negócio Físico 2027"];
/** O Leitor de WhatsApp (Retenção): lugar reservado na zona dos líderes da sala Clientes, em espera. */
export const LEITOR_DE_WHATSAPP = "Leitor de WhatsApp";
/** Até quantas mensagens de hoje o Leitor conta (só a hora de cada uma). */
const LIMITE_DE_MENSAGENS_DE_HOJE = 5000;
export const ehLeitorDeWhatsApp = (b: { sala: string; nome: string }) => b.sala === "Retenção" && semAcento(b.nome) === semAcento(LEITOR_DE_WHATSAPP);
/** O Leitor de Reuniões (Retenção): outro lugar reservado na zona dos líderes, ao lado do Leitor de WhatsApp. */
export const ehLeitorDeReunioes = (b: { sala: string; nome: string }) => b.sala === "Retenção" && semAcento(b.nome) === semAcento(LEITOR_DE_REUNIOES);
export const ehBonecoEmEspera = (b: { sala: string; nome: string }) => (b.sala === "Incubadora" && BONECOS_EM_ESPERA.some((n) => semAcento(n) === semAcento(b.nome))) || ehLeitorDeWhatsApp(b);

export function etapaDoJames(v: unknown): Etapa | null {
  const t = semAcento(v);
  return (ETAPAS as readonly string[]).includes(t) ? (t as Etapa) : null;
}

/** O desempenho escrito pelo James ("bom", "atenção" ou "atencao", "ruim"). */
export function desempenhoDoJames(v: unknown): Desempenho | null {
  const t = semAcento(v);
  return (DESEMPENHOS as readonly string[]).includes(t) ? (t as Desempenho) : null;
}

/** O boneco onde aparecem todos os registros de proposta, venham do chat que vierem. */
export const BONECO_DAS_PROPOSTAS = "99 Freela/Upwork propostas";

/** "Proposta enviada:", "Proposta respondida:" ou "Proposta fechada:" no começo do texto. */
export function tipoDeProposta(texto: string): "enviada" | "respondida" | "fechada" | null {
  const m = /^\s*proposta (enviada|respondida|fechada)\s*:/i.exec(texto);
  return m ? (m[1]!.toLowerCase() as "enviada" | "respondida" | "fechada") : null;
}

export function sinalDosDias(dias: number | null): Sinal | null {
  if (dias === null) return null;
  return dias >= 14 ? "parado" : dias >= 7 ? "atencao" : "ok";
}

export function saudeDoSinal(sinal: Sinal | null): Saude {
  return sinal === "ok" ? "verde" : sinal === "atencao" ? "amarelo" : "vermelho";
}

const PESO_SAUDE: Record<Saude, number> = { verde: 0, amarelo: 1, vermelho: 2 };
export function piorSaude(...saudes: Saude[]): Saude {
  return saudes.reduce<Saude>((pior, s) => (PESO_SAUDE[s] > PESO_SAUDE[pior] ? s : pior), "verde");
}

/** Os dados de cada sala que as placas usam, já contados. null: não deu para ler. */
export interface DadosDasPlacas {
  recebidoNoMes: number | null;
  mensalidadeAtiva: number | null;
  clientesAtivos: number | null;
  /** As faixas A, B e C da sala Clientes. */
  faixasDeClientes?: FaixaDaSala[];
  /** O cliente com a maior parte da receita. */
  concentracao?: { nome: string; parte: number } | null;
  faturasEmAberto: number | null;
  /** Dias de atraso da fatura em aberto mais atrasada (0: nenhuma vencida). */
  maiorAtraso: number | null;
  saidasNoMes: number | null;
  leadsDoMes: number | null;
  propostasDoMes: number | null;
  fechadosNoMes: number | null;
  /** Soma da mensalidade dos clientes que saíram no mês. */
  perdaNoMes?: number | null;
  /** Leads com proposta nos últimos 7 dias. */
  propostasDaSemana?: number | null;
  /** Envios e respostas de todos os bonecos da sala Aquisição nos últimos 7 dias (o selo da sala). */
  enviosDaSalaNaSemana?: number | null;
  respostasDaSalaNaSemana?: number | null;
  /** Registros do bloco Evoluze que começam com "Proposta respondida:" nos últimos 7 dias. */
  respondidasDaSemana?: number | null;
  /** Os motivos (churn_motivo) das últimas saídas, da mais nova para a mais velha. */
  ultimasSaidas?: { quando: string; motivo: string }[] | null;
}

interface ContagemDaSala {
  registrosDaSemana: number;
  pendencias: number;
}

const REGRA_METAS = "Verde: todos os indicadores dentro da meta. Amarela: algum fora da meta por até 20%. Vermelha: algum fora por mais de 20%, ou chat da sala parado há 14 dias ou mais (ou que nunca gravou). As metas mudam na minha mesa, aba Metas.";
const REGRA_BOLINHAS = "A cor nunca é melhor que a pior bolinha dos bonecos da sala (verde: registro nos últimos 7 dias; amarela: 7 a 13 dias; vermelha: 14 dias ou mais, ou nunca gravou).";

/** As placas das salas: números reais e a cor pela pior bolinha e pelas regras de cada sala. */
export function montarPlacas(bonecos: Boneco[], contagens: Map<string, ContagemDaSala>, d: DadosDasPlacas, metas: Meta[] = [], agora: Date = new Date()): PlacaDaSala[] {
  const { ano, mes } = hojeEmSaoPaulo(agora);
  const valor = (n: number | null, dinheiro = false) => (n === null ? "—" : dinheiro ? formatarDinheiro(n) : formatarInteiro(n));
  return SALAS_DO_ESCRITORIO.map((sala) => {
    const deles = bonecos.filter((b) => b.sala === sala);
    const c = contagens.get(sala) ?? { registrosDaSemana: 0, pendencias: 0 };
    const motivos: string[] = [];
    const vermelhos = deles.filter((b) => b.saude === "vermelho").length;
    const amarelos = deles.filter((b) => b.saude === "amarelo").length;
    if (vermelhos) motivos.push(`${vermelhos} ${vermelhos === 1 ? "boneco com bolinha vermelha" : "bonecos com bolinha vermelha"}.`);
    else if (amarelos) motivos.push(`${amarelos} ${amarelos === 1 ? "boneco com bolinha amarela" : "bonecos com bolinha amarela"}.`);
    let saude = piorSaude(...deles.map((b) => b.saude));
    const concentrado = sala === "Clientes" && (d.concentracao?.parte ?? 0) > LIMITE_DE_CONCENTRACAO;
    const regra: string[] = [];
    let numeros: NumeroDaPlaca[] = [];
    const se = (cond: boolean, cor: Saude, motivo: string) => {
      if (!cond) return;
      saude = piorSaude(saude, cor);
      motivos.push(motivo);
    };
    if (sala === "Financeiro") {
      numeros = [
        { rotulo: "recebido no mês", valor: valor(d.recebidoNoMes, true) },
        { rotulo: "mensalidade ativa", valor: valor(d.mensalidadeAtiva, true) },
        { rotulo: "faturas em aberto", valor: valor(d.faturasEmAberto) },
      ];
      regra.push("Recebido no mês: faturas com status recebido desde o dia 1.", "Mensalidade ativa: soma do valor mensal dos clientes ativos.", "Faturas em aberto: faturas com status pendente.", "Amarela: alguma fatura em aberto já venceu. Vermelha: alguma venceu há 15 dias ou mais.");
      const atraso = d.maiorAtraso ?? 0;
      se(atraso >= 15, "vermelho", `Fatura em aberto vencida há ${atraso} dias.`);
      se(atraso > 0 && atraso < 15, "amarelo", `Fatura em aberto vencida há ${atraso} ${atraso === 1 ? "dia" : "dias"}.`);
    } else if (sala === "Retenção") {
      numeros = [
        { rotulo: "saídas no mês", valor: valor(d.saidasNoMes) },
        { rotulo: "perda por saídas no mês", valor: valor(d.perdaNoMes ?? null, true) },
        { rotulo: "clientes ativos", valor: valor(d.clientesAtivos) },
      ];
      regra.push("Saídas no mês: clientes que saíram (status de saída) com data de saída desde o dia 1.", "Perda por saídas no mês: soma da mensalidade desses clientes.", "Clientes ativos: clientes com status ativo.", "Embaixo: o motivo das últimas 3 saídas.", "Vermelha: houve saída no mês.");
      se((d.saidasNoMes ?? 0) > 0, "vermelho", `${d.saidasNoMes} ${d.saidasNoMes === 1 ? "saída" : "saídas"} no mês.`);
    } else if (sala === "Clientes") {
      const ativos = d.clientesAtivos;
      numeros = [
        { rotulo: "clientes ativos", valor: valor(ativos), meta: formatarInteiro(LUGARES_DA_CARTEIRA) },
        { rotulo: "lugares vazios", valor: ativos === null ? "—" : formatarInteiro(Math.max(0, LUGARES_DA_CARTEIRA - ativos)) },
      ];
      for (const f of d.faixasDeClientes ?? []) numeros.push({ rotulo: `faixa ${f.faixa}`, valor: `${formatarInteiro(f.clientes)} ${f.clientes === 1 ? "cliente" : "clientes"} · ${pctInteiro(f.parte)} da receita` });
      if (d.concentracao) numeros.push({ rotulo: `maior cliente: ${d.concentracao.nome}`, valor: `${pctInteiro(d.concentracao.parte)} da receita` });
      regra.push(
        `Uma cadeira por cliente ativo; na faixa A ficam até ${LIVRES_NA_FAIXA_A} cadeiras livres (tracejadas) para os próximos clientes.`,
        "Curva ABC pelo valor mensal: A a partir de R$ 1.400; B de R$ 500 a R$ 1.399; C abaixo de R$ 500. Valor 0 é pré-pago e fica na B. O cliente muda de faixa sozinho quando o valor muda.",
        "Amarela: um cliente sozinho tem mais de 25% da receita (concentração).",
        "As metas de perda e de clientes ativos ficam na sala Retenção.",
      );
      se(concentrado, "amarelo", `Concentração: ${d.concentracao?.nome} tem ${pctInteiro(d.concentracao?.parte ?? 0)} da receita.`);
    } else if (sala === "Aquisição") {
      numeros = [
        { rotulo: "propostas na semana", valor: valor(d.propostasDaSemana ?? null) },
        { rotulo: "respondidas", valor: valor(d.respondidasDaSemana ?? null) },
        { rotulo: "fechados no mês", valor: valor(d.fechadosNoMes) },
      ];
      regra.push(
        "Propostas na semana: registros do bloco Evoluze que começam com “Proposta enviada:” nos últimos 7 dias, de qualquer chat.",
        "Respondidas: os que começam com “Proposta respondida:” nos últimos 7 dias.",
        "Fechados no mês: os que começam com “Proposta fechada:” desde o dia 1.",
        "Amarela: nenhuma proposta na semana.",
      );
      se(d.propostasDaSemana === 0, "amarelo", "Nenhuma proposta enviada na semana.");
      // termômetro: o total dos bonecos da sala em 7 dias e quem trouxe mais R$ no mês
      const comTermometro = deles.filter((b) => b.termometro);
      if (comTermometro.length) {
        const t7 = comTermometro.reduce((s, b) => ({ e: s.e + b.termometro!.d7.enviadas, r: s.r + b.termometro!.d7.respondidas, c: s.c + b.termometro!.d7.calls, f: s.f + b.termometro!.d7.fechadas }), { e: 0, r: 0, c: 0, f: 0 });
        numeros.push({ rotulo: "da sala em 7 dias (enviadas · respondidas · calls · fechadas)", valor: `${t7.e} · ${t7.r} · ${t7.c} · ${t7.f}` });
        const melhor = [...comTermometro].sort((a, b) => b.termometro!.reaisNoMes - a.termometro!.reaisNoMes)[0]!;
        numeros.push(melhor.termometro!.reaisNoMes > 0 ? { rotulo: `mais R$ no mês: ${melhor.nome}`, valor: formatarDinheiro(melhor.termometro!.reaisNoMes) } : { rotulo: "mais R$ no mês: ninguém fechou ainda", valor: "—" });
        regra.splice(regra.length - 1, 0, "Da sala em 7 dias: soma dos registros dos bonecos desta sala (pela origem). Mais R$ no mês: o boneco com mais valor mensal em “Proposta fechada:” desde o dia 1.");
      }
      // bonecos de proposta: enviadas na semana, taxa de resposta da sala e o fechado no mês
      const deProposta = deles.filter((b) => b.termometro?.desempenho);
      if (deProposta.length) {
        const soma = (f: (t: Termometro) => number) => deProposta.reduce((s, b) => s + f(b.termometro!), 0);
        const env30 = soma((t) => t.d30.enviadas);
        numeros.push(
          { rotulo: "enviadas pelos bonecos de proposta na semana", valor: formatarInteiro(soma((t) => t.d7.enviadas)) },
          { rotulo: "taxa de resposta da sala (30 dias)", valor: env30 ? `${Math.round((soma((t) => t.d30.respondidas) / env30) * 100)}%` : "—", meta: "10%", ...(env30 >= MINIMO_PARA_TAXA ? { dentro: soma((t) => t.d30.respondidas) / env30 >= META_DE_RESPOSTA } : {}) },
          { rotulo: "fechado no mês (R$ por mês)", valor: formatarDinheiro(soma((t) => t.reaisNoMes)) },
        );
        regra.splice(regra.length - 1, 0, `Bonecos de proposta (${deProposta.map((b) => b.nome).join(", ")}): enviadas nos últimos 7 dias; taxa de resposta = respondidas ÷ enviadas em 30 dias (meta 10%, só conta com ${MINIMO_PARA_TAXA}+ enviadas); fechado no mês = valor mensal das “Proposta fechada:” desde o dia 1.`);
      }
    } else if (sala === "Incubadora") {
      const emTeste = deles.filter((b) => b.status === "em_teste").length;
      numeros = [
        { rotulo: "frentes em teste", valor: formatarInteiro(emTeste) },
        { rotulo: "registros da semana", valor: formatarInteiro(c.registrosDaSemana) },
        { rotulo: "pendências abertas", valor: formatarInteiro(c.pendencias) },
      ];
      regra.push("Frentes em teste: bonecos desta sala com status em teste.", "Registros da semana: registros dos bonecos desta sala nos últimos 7 dias.", "Pendências abertas: pendências registradas pelos bonecos desta sala.", "Vermelha: nenhuma frente em teste. Amarela: nenhum registro na semana.");
      se(emTeste === 0, "vermelho", "Nenhuma frente em teste.");
      se(c.registrosDaSemana === 0, "amarelo", "Nenhum registro na semana.");
    } else if (sala === "Conteúdo") {
      numeros = [
        { rotulo: "registros da semana", valor: formatarInteiro(c.registrosDaSemana) },
        { rotulo: "pendências abertas", valor: formatarInteiro(c.pendencias) },
      ];
      regra.push("Registros da semana: registros dos bonecos desta sala nos últimos 7 dias.", "Pendências abertas: pendências registradas pelos bonecos desta sala.", "Amarela: nenhum registro na semana. (As métricas do Instagram entram depois.)");
      se(c.registrosDaSemana === 0, "amarelo", "Nenhum registro na semana.");
    } else {
      regra.push("Sala sem placa de números: a cor vem só das bolinhas.");
    }
    regra.push(REGRA_BOLINHAS);
    const linhas = sala === "Retenção" && d.ultimasSaidas?.length ? { linhas: d.ultimasSaidas.map((x) => `${x.quando}: ${x.motivo}`) } : {};
    const n = (v: number | null | undefined) => (v === null || v === undefined ? "—" : formatarInteiro(v));
    const selo: Record<string, string> = {
      Financeiro: d.mensalidadeAtiva === null ? "—" : dinheiroCurto(d.mensalidadeAtiva),
      Aquisição:
        d.enviosDaSalaNaSemana === undefined || d.enviosDaSalaNaSemana === null
          ? `${n(d.propostasDaSemana)} propostas/semana`
          : `${n(d.enviosDaSalaNaSemana)} ${d.enviosDaSalaNaSemana === 1 ? "envio" : "envios"} · ${n(d.respostasDaSalaNaSemana)} ${d.respostasDaSalaNaSemana === 1 ? "resposta" : "respostas"} (7d)`,
      Retenção: `${n(d.saidasNoMes)} ${d.saidasNoMes === 1 ? "saída" : "saídas"} no mês`,
      Clientes: `${n(d.clientesAtivos)} ativos${(d.faixasDeClientes ?? []).map((f) => ` · ${f.faixa} ${pctInteiro(f.parte)}`).join("")}${concentrado ? " · concentração" : ""}`,
      Incubadora: ((k) => `${k} ${k === 1 ? "frente" : "frentes"}`)(deles.filter((b) => b.status === "em_teste").length),
      Conteúdo: `${c.registrosDaSemana} posts/semana`,
    };
    const extra = { ...linhas, ...(selo[sala] ? { selo: selo[sala] } : {}) };
    // Sala com meta ativa: a cor passa a vir das metas (e dos chats parados há 14 dias ou mais).
    // as metas do dia são de cada agente (selo no boneco), não da cor da sala
    const daSala = metas.filter((m) => m.ativa && m.sala === sala && m.periodo !== "dia" && !m.indicador.startsWith(PREFIXO_TETO_ANTIGO));
    if (daSala.length) {
      const valores: ValoresDasMetas = {
        perda_saidas_mes: d.perdaNoMes ?? null,
        clientes_ativos: d.clientesAtivos,
        propostas_semana: d.propostasDaSemana ?? null,
        fechados_mes: d.fechadosNoMes,
        mensalidade_ativa: d.mensalidadeAtiva,
        recebido_mes: d.recebidoNoMes,
        frentes_em_teste: deles.filter((b) => b.status === "em_teste").length,
      };
      const medidas = daSala.map((m) => medirMeta(m, valores, ano, mes));
      saude = "verde";
      const porMeta: string[] = [];
      for (const m of medidas) {
        if (m.fora === null || m.fora === 0) continue;
        const pct = Math.round(m.fora * 100);
        saude = piorSaude(saude, m.fora > 0.2 ? "vermelho" : "amarelo");
        porMeta.push(`${m.nome}: ${m.textoReal} contra ${m.textoAlvo}, ${pct}% fora da meta.`);
      }
      if (vermelhos) {
        saude = "vermelho";
        porMeta.push(`${vermelhos} ${vermelhos === 1 ? "chat parado" : "chats parados"} há 14 dias ou mais (ou que nunca gravou).`);
      }
      if (concentrado) {
        saude = piorSaude(saude, "amarelo");
        porMeta.push(`Concentração: ${d.concentracao?.nome} tem ${pctInteiro(d.concentracao?.parte ?? 0)} da receita.`);
      }
      numeros = [
        ...numeros.map((n) => {
          const m = medidas.find((x) => x.nome === n.rotulo);
          return m ? { ...n, meta: m.textoAlvo, ...(m.fora === null ? {} : { dentro: m.fora === 0 }) } : n;
        }),
        ...medidas.filter((m) => !numeros.some((n) => n.rotulo === m.nome)).map((m) => ({ rotulo: m.nome, valor: m.textoReal, meta: m.textoAlvo, ...(m.fora === null ? {} : { dentro: m.fora === 0 }) })),
      ];
      const definicoes = regra.filter((r) => !/^(Amarela|Vermelha|Sala sem placa)/.test(r) && r !== REGRA_BOLINHAS);
      return {
        sala,
        numeros,
        saude,
        regra: [...medidas.map(textoDaMeta), REGRA_METAS, ...definicoes],
        motivos: saude === "verde" ? [] : porMeta,
        ...extra,
      };
    }
    return { sala, numeros, saude, regra, motivos: saude === "verde" ? [] : motivos, ...extra };
  });
}

const pctInteiro = (parte: number) => `${Math.round(parte * 100)}%`;

function numero(valor: unknown): number {
  const n = typeof valor === "number" ? valor : typeof valor === "string" ? Number(valor) : NaN;
  return Number.isFinite(n) ? n : 0;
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

/** A primeira linha do motivo, até 70 caracteres: a placa só tem espaço para isso. */
function resumoDoMotivo(texto: string): string {
  const linha = texto.trim().split(/\n/)[0]!.replace(/\s+/g, " ").trim();
  return linha.length > 70 ? `${linha.slice(0, 69).trimEnd()}…` : linha;
}

/** Status de quem saiu: o banco usa "churn"; "inativo" também conta. */
const STATUS_DE_SAIDA = "in.(inativo,churn)";

export async function lerEscritorio(acesso: AcessoBanco, agora: Date): Promise<LeituraEscritorio> {
  const mes = inicioDoMes(agora);
  const hoje = hojeEmSaoPaulo(agora);
  const diaDeHoje = `${hoje.ano}-${String(hoje.mes).padStart(2, "0")}-${String(hoje.dia).padStart(2, "0")}`;
  const semanaPassada = new Date(agora.getTime() - 7 * DIA);
  const desdeLeads = Math.min(Date.parse(mes.instante), semanaPassada.getTime());
  const desdeVigia = desdeQuandoLerGastos(dataIsoEmSaoPaulo(agora));
  // o semáforo da Retenção compara os 14 últimos dias com os 14 anteriores
  const desde28 = new Date(agora.getTime() - 29 * DIA);
  const desdeGastos = [desdeVigia, dataIsoEmSaoPaulo(desde28)].sort()[0]!;
  const [participantes, blocos, registros, conexoes, ativos, saidas, recebidas, abertas, leads, salasAntigas, itens, links, metasLidas, ultimasSaidas, cadeiras, logos, contasMeta, gastosMeta, sincronizacoes, relatorios, marcacoesLidas, tetosDoPainel, mensagensDeHoje, ultimaMensagem, saldosDoPainel, statusDoWhatsapp, financeiroDoMes] = await Promise.all([
    lerLinhas(acesso, "cerebro_participantes", {
      select: "id,nome,sala,mesa,bloco_id,origem,etapa,status,desempenho,motivo_desempenho,url_chat,ordem,salas_convidado,arquivado",
      order: "ordem.asc,id.asc",
      limit: 500,
    }),
    lerLinhas(acesso, "cerebro_blocos", { select: "id,nome", order: "id.asc", limit: 50 }),
    lerLinhas(acesso, "cerebro_registros", { select: "id,sala_id,origem,bloco,tipo,texto,created_at", order: "created_at.desc,id.desc", limit: 5000 }),
    lerLinhas(acesso, "cerebro_conexoes", { select: "registro_id,sala_origem,sala_destino", order: "id.asc", limit: 2000 }),
    // clientes: só leitura, e só estas colunas (nunca documento, e-mail, telefone ou endereço)
    lerLinhas(acesso, "clientes", { select: "id,nome,valor_mensal,data_entrada,origem", filtros: { status: "eq.ativo" }, order: "created_at.asc,id.asc", limit: 2000 }),
    lerLinhas(acesso, "clientes", { select: "churn_data,valor_mensal", filtros: { status: STATUS_DE_SAIDA, churn_data: `gte.${mes.dia}` }, order: "churn_data.asc", limit: 2000 }),
    lerLinhas(acesso, "faturas", { select: "valor", filtros: { status: "eq.recebido", recebido_em: `gte.${mes.dia}` }, order: "recebido_em.asc", limit: 5000 }),
    lerLinhas(acesso, "faturas", { select: "cliente_id,vencimento", filtros: { status: "eq.pendente" }, order: "vencimento.asc", limit: 5000 }),
    lerLinhas(acesso, "leads", { select: "status,proposta_valor,created_at", filtros: { created_at: `gte.${new Date(desdeLeads).toISOString()}` }, order: "created_at.asc", limit: 10000 }),
    lerLinhas(acesso, "cerebro_salas", { select: "id,nome", filtros: { arquivada: "is.false" }, order: "id.asc", limit: 200 }),
    lerLinhas(acesso, "cerebro_itens", { select: "sala_id,tipo,texto,resolvido", order: "ordem.asc,id.asc", limit: 5000 }),
    lerLinhas(acesso, "cerebro_links", { select: "sala_id,titulo,url", order: "ordem.asc,id.asc", limit: 2000 }),
    // sem a tabela de metas, as salas ficam com as regras de antes
    lerLinhas(acesso, "cerebro_metas", { select: "id,sala,indicador,valor_meta,sentido,periodo,ativa,subida_mensal,inicio,teto", order: "id.asc", limit: 200 }),
    lerLinhas(acesso, "clientes", { select: "churn_data,churn_motivo", filtros: { status: STATUS_DE_SAIDA, churn_data: "not.is.null" }, order: "churn_data.desc", limit: 3 }),
    lerLinhas(acesso, "cerebro_cadeiras_clientes", { select: "cliente_id,posicao", order: "posicao.asc", limit: 500 }),
    lerLinhas(acesso, "cerebro_logos_clientes", { select: "cliente_id,logo_url", order: "cliente_id.asc", limit: 500 }),
    // Vigia de Gasto: contas Meta ativas, gasto diário e a última sincronização do painel de tráfego
    lerLinhas(acesso, "accounts", { select: "id,meta_account_id,nome,cliente_id,card_label,saldo,last_sync", filtros: { ativo: "is.true", arquivado: "not.is.true" }, order: "nome.asc", limit: 500 }),
    lerLinhas(acesso, "metrics_daily", { select: "account_id,date,spend,results,conversas", filtros: { date: `gte.${desdeGastos}` }, order: "date.asc", limit: 3000 }),
    lerLinhas(acesso, "sync_runs", { select: "finished_at", filtros: { finished_at: "not.is.null" }, order: "finished_at.desc", limit: 1 }),
    // semáforo da Retenção: só a conta e a data de cada relatório (nunca o html)
    lerLinhas(acesso, "reports", { select: "account_id,created_at", order: "created_at.desc", limit: 1000 }),
    // marcação manual de saúde por cliente (sem a tabela, o semáforo fica só no automático)
    lerLinhas(acesso, "cerebro_marcacoes_clientes", { select: "cliente_id,cor,motivo,atualizado_em", order: "cliente_id.asc", limit: 500 }),
    // Vigia de Gasto: o teto mensal de cada cliente, por plataforma e o total geral, do cadastro do painel
    lerLinhas(acesso, "cliente_tetos_midia", { select: "cliente_id,plataforma,teto_mensal", order: "cliente_id.asc", limit: 1000 }),
    // Leitor de WhatsApp: só a hora de chegada das mensagens de hoje e da mais nova (nunca o texto)
    lerLinhas(acesso, "whatsapp_mensagens", { select: "criado_em", filtros: { criado_em: `gte.${dataIsoEmSaoPaulo(agora)}T00:00:00-03:00` }, order: "criado_em.desc", limit: LIMITE_DE_MENSAGENS_DE_HOJE }),
    lerLinhas(acesso, "whatsapp_mensagens", { select: "criado_em", order: "criado_em.desc", limit: 1 }),
    // Vigia de Gasto: o status de saldo que a sincronização do painel grava (uma linha por conta; só Meta tem saldo)
    lerLinhas(acesso, "contas_status_saldo", { select: "plataforma,conta,status,recarga_sugerida,verificado_em", filtros: { plataforma: "eq.meta", verificado_em: `gte.${dataIsoEmSaoPaulo(agora, -3)}` }, order: "verificado_em.desc", limit: 1000 }),
    // Leitor de WhatsApp: a bolinha de status da conexão (whatsapp_status)
    lerStatusDaConexao(acesso, agora),
    // sala Financeiro: a placa de saúde financeira do mês (faturas e despesas do painel)
    lerFinanceiroDoMes(acesso, agora),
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
      etapa: etapaDoJames(p.etapa),
      status: (ETAPAS as readonly unknown[]).includes(p.status) ? (p.status as Etapa) : null,
      desempenho: desempenhoDoJames(p.desempenho),
      motivo: typeof p.motivo_desempenho === "string" && p.motivo_desempenho.trim() ? p.motivo_desempenho.trim() : null,
      link: linkSeguro(p.url_chat),
      diasParado: null,
      sinal: null,
      saude: "vermelho",
      quadro: null,
      totalRegistros: 0,
      totalPendencias: 0,
      convidadoEm: Array.isArray(p.salas_convidado)
        ? [...new Set(p.salas_convidado.filter((x): x is string => typeof x === "string" && (SALAS_DO_ESCRITORIO as readonly string[]).includes(x) && x !== p.sala))]
        : [],
      arquivado: p.arquivado === true,
      ultimos: [],
      pendencias: [],
    };
    bonecos.push(boneco);
    // o título de um chat pode ter vírgula ("99 freela, up work propostas"): pedaços vizinhos juntos também valem
    for (const o of origensComVirgula(p.origem)) donos.set(o, [...(donos.get(o) ?? []), boneco]);
  }

  // Quadro 2027: cada sala antiga vai para o boneco de mesmo nome
  const quadroDaSala = new Map<number, Quadro2027>();
  if (salasAntigas.ok)
    for (const { id, nome } of salasAntigas.valor) {
      if (typeof id !== "number" || typeof nome !== "string") continue;
      const destino = QUADRO_2027.find((q) => normalizarOrigem(q.sala) === normalizarOrigem(nome));
      const boneco = destino && bonecos.find((b) => normalizarOrigem(b.nome) === normalizarOrigem(destino.boneco));
      if (!boneco) continue;
      boneco.quadro ??= { salas: [], dentro: [], definido: [], falta: [], decisoes: [], links: [] };
      boneco.quadro.salas.push(nome);
      quadroDaSala.set(id, boneco.quadro);
    }
  if (itens.ok)
    for (const { sala_id, tipo, texto, resolvido } of itens.valor) {
      const q = typeof sala_id === "number" ? quadroDaSala.get(sala_id) : undefined;
      if (!q || typeof texto !== "string") continue;
      if (tipo === "dentro") q.dentro.push(texto);
      else if (tipo === "definido") q.definido.push(texto);
      else if (tipo === "falta") q.falta.push({ texto, resolvido: resolvido === true });
    }
  if (links.ok)
    for (const { sala_id, titulo, url } of links.valor) {
      const q = typeof sala_id === "number" ? quadroDaSala.get(sala_id) : undefined;
      const seguro = linkSeguro(url);
      if (q && seguro && typeof titulo === "string") q.links.push({ titulo, url: seguro });
    }

  // ---- sala Clientes: um lugar por cliente ativo; os bonecos antigos da sala viram o cliente de mesmo nome
  const logoDe = new Map<string, string>();
  if (logos.ok) for (const { cliente_id, logo_url } of logos.valor) if (eUuid(cliente_id)) { const l = logoSeguro(logo_url); if (l) logoDe.set(cliente_id, l); }
  const salvas = new Map<string, number>();
  if (cadeiras.ok) for (const { cliente_id, posicao } of cadeiras.valor) if (eUuid(cliente_id) && typeof posicao === "number") salvas.set(cliente_id, posicao);
  const clientes: ClienteNaSala[] = [];
  if (ativos.ok)
    for (const c of ativos.valor) {
      if (!eUuid(c.id) || typeof c.nome !== "string" || !c.nome.trim()) continue;
      const entrada = typeof c.data_entrada === "string" ? c.data_entrada : null;
      const m = entrada ? /^(\d{4})-(\d{2})-(\d{2})/.exec(entrada) : null;
      clientes.push({
        id: c.id,
        nome: c.nome.trim(),
        iniciais: iniciaisDe(c.nome),
        mensalidade: c.valor_mensal === null || c.valor_mensal === undefined ? null : numero(c.valor_mensal),
        desde: m ? `${m[3]}/${m[2]}/${m[1]}` : null,
        tempo: tempoDeCliente(entrada, hoje),
        origem: typeof c.origem === "string" && c.origem.trim() ? c.origem.trim() : null,
        logo: logoDe.get(c.id) ?? null,
        posicao: 0,
        ...faixaDoValor(c.valor_mensal === null || c.valor_mensal === undefined ? null : numero(c.valor_mensal)),
        posicaoNaFaixa: 0,
        ultimos: [],
        totalRegistros: 0,
      });
    }
  // grupos de clientes (uma conversa só) viram um boneco: MRR somado, faixa pela soma
  const todosOsClientes = [...clientes];
  const agrupados = agruparClientes(clientes);
  clientes.splice(0, clientes.length, ...agrupados.sala);
  const naSala = (c: ClienteNaSala) => agrupados.grupoDe.get(c.id) ?? c;
  const sentados = sentarPorFaixa(clientes, salvas);
  for (const c of clientes) {
    c.posicaoNaFaixa = sentados.naFaixa.get(c.id) ?? 1;
    c.posicao = posicaoNaSala(c.faixa, c.posicaoNaFaixa, sentados.lugares);
  }
  clientes.sort((a, b) => a.posicao - b.posicao);
  const receitaTotal = clientes.reduce((s, c) => s + (c.mensalidade ?? 0), 0);
  const faixasDeClientes: FaixaDaSala[] = FAIXAS.map((faixa) => {
    const deles = clientes.filter((c) => c.faixa === faixa);
    const receita = deles.reduce((s, c) => s + (c.mensalidade ?? 0), 0);
    return { faixa, clientes: deles.length, lugares: sentados.lugares[faixa], receita, parte: receitaTotal > 0 ? receita / receitaTotal : 0 };
  });
  const maiorCliente = [...clientes].sort((a, b) => (b.mensalidade ?? 0) - (a.mensalidade ?? 0))[0];
  const concentracao = maiorCliente && receitaTotal > 0 ? { nome: maiorCliente.nome, parte: (maiorCliente.mensalidade ?? 0) / receitaTotal } : null;
  /** Boneco antigo da sala Clientes → o cliente dele (ou null: os registros vão para Sem dono). */
  const virouCliente = new Map<Boneco, ClienteNaSala | null>();
  for (const b of bonecos) if (b.sala === "Clientes") virouCliente.set(b, ((c) => (c ? naSala(c) : null))(clienteDoBoneco([b.nome, ...b.origens], todosOsClientes)));
  const clientePelaOrigem = new Map<string, ClienteNaSala>();
  // os registros de um cliente de grupo vão para o boneco do grupo
  const comApelidos = [...todosOsClientes.map((c) => ({ nome: c.nome, c: naSala(c) })), ...clientes.filter((c) => c.grupo).map((c) => ({ nome: c.nome, c }))];
  for (const { nome, c } of comApelidos) clientePelaOrigem.set(nomeBase(nome), c);
  const citados = comApelidos.map(({ nome, c }) => ({ c, chave: ` ${nomeBase(nome)} ` })).filter((x) => x.chave.trim().length >= 4);

  const semanaAtras = agora.getTime() - 7 * DIA;
  const daSemana = new Map<string, Set<number>>();
  const pendenciasDaSala = new Map<string, Set<number>>();
  const contar = (mapa: Map<string, Set<number>>, sala: string, id: number) => mapa.set(sala, (mapa.get(sala) ?? new Set()).add(id));

  const semDono: RegistroCurto[] = [];
  /** O registro mais antigo de cada boneco (os registros vêm do mais novo para o mais velho). */
  const primeiroDe = new Map<number, number>();
  const inicioDoMesMs = Date.parse(mes.instante);
  const propostas = { enviadas: 0, respondidas: 0, fechadas: 0 };
  const hojeIso = dataIsoEmSaoPaulo(agora);
  const catorzeDias = dataIsoEmSaoPaulo(agora, -13);
  type Balde = { hoje: ContagemDePropostas; d7: ContagemDePropostas; d30: ContagemDePropostas; eventos: { tipo: "enviada" | "fecha"; chave: string }[] };
  type DadosDoPainel = { baldes: Record<Plataforma | "Total", Balde>; porDia: Map<string, number>; rodadas: Partial<Record<Plataforma, RodadaAutomatica & { dia: string }>>; ultimoHoje: Partial<Record<Plataforma, string>>; caixas: Partial<Record<Plataforma, { quando: string; texto: string }>>; contaCaixas: Record<Plataforma | "Total", { hoje: number; d7: number; d30: number }> };
  const baldeVazio = (): Balde => ({ hoje: contagemVazia(), d7: contagemVazia(), d30: contagemVazia(), eventos: [] });
  const dadosDoPainel = new Map<number, DadosDoPainel>();
  const dadosDe = (id: number) => {
    let d = dadosDoPainel.get(id);
    if (!d) dadosDoPainel.set(id, (d = { baldes: { Workana: baldeVazio(), "99Freelas": baldeVazio(), Total: baldeVazio() }, porDia: new Map(), rodadas: {}, ultimoHoje: {}, caixas: {}, contaCaixas: { Workana: { hoje: 0, d7: 0, d30: 0 }, "99Freelas": { hoje: 0, d7: 0, d30: 0 }, Total: { hoje: 0, d7: 0, d30: 0 } } }));
    return d;
  };
  /** Os registros do Agente Instagram, do mais novo para o mais velho; contados no fim (a resposta precisa da abordagem, mais velha). */
  const registrosDoInstagram = new Map<number, { texto: string; ms: number; dia: string; quando: Date }[]>();
  const dadosDoLinkedIn = new Map<number, { hoje: ContagemLinkedIn; d7: ContagemLinkedIn; d30: ContagemLinkedIn; total: ContagemLinkedIn; ultima: (RodadaAutomatica & { dia: string }) | null; ultimoHoje: string | null }>();
  const bonecoDePropostas = bonecos.find((b) => normalizarOrigem(b.nome) === normalizarOrigem(BONECO_DAS_PROPOSTAS));
  /** Os registros de todos os bonecos (não arquivados) da sala Aquisição, para o painel da sala. */
  const registrosDaSala: RegistroDaSala[] = [];
  /** Os registros dos últimos 7 dias dos agentes com meta do dia. */
  const registrosDaSemanaDoAgente = new Map<number, { texto: string; quando: Date }[]>();
  const seisDiasAtras = dataIsoEmSaoPaulo(agora, -6);
  const dadosDoGoogle = new Map<number, { hoje: ContagemGoogle; d7: ContagemGoogle; d30: ContagemGoogle; total: ContagemGoogle; ultima: (RodadaAutomatica & { numeros: NumerosDaRodadaGoogle }) | null; ultimoHoje: string | null; campanha: StatusDaCampanha | null; leitura: { quando: string; texto: string } | null }>();
  if (registros.ok)
    for (const { id, sala_id, origem, bloco, tipo, texto, created_at } of registros.valor) {
      const quando = lerDataDoBanco(created_at);
      if (typeof id !== "number" || typeof texto !== "string" || !quando || !(TIPOS_REGISTRO as readonly unknown[]).includes(tipo)) continue;
      const origemTexto = typeof origem === "string" ? origem.trim() : "";
      const curto: RegistroCurto = { id, tipo: tipo as TipoRegistro, texto, origem: origemTexto, quando: formatarDataHora(quando) };
      const pelaOrigem = origemTexto ? (donos.get(normalizarOrigem(origemTexto)) ?? []).filter((b) => aceitaRegistro(b, origemTexto, texto, quando)) : [];
      // termômetro: os bonecos da Aquisição contam os próprios registros (pela origem)
      for (const b of pelaOrigem) {
        if (b.sala !== "Aquisição") continue;
        if (!b.arquivado) registrosDaSala.push({ id, boneco: b.id, texto, quando });
        const t = (b.termometro ??= { estado: "aprendendo", d7: contagemVazia(), d30: contagemVazia(), reaisNoMes: 0 });
        primeiroDe.set(b.id, quando.getTime());
        // "Última rodada: hoje HH:MM": a linha "Rodada automática:" mais nova de hoje desta origem
        if (ehRodadaAutomatica(texto) && dataIsoEmSaoPaulo(quando) === hojeIso) b.rodadaDeHoje ??= formatarHora(quando);
        if (!b.arquivado && dataIsoEmSaoPaulo(quando) >= seisDiasAtras && agenteComMeta(b)) registrosDaSemanaDoAgente.set(b.id, [...(registrosDaSemanaDoAgente.get(b.id) ?? []), { texto, quando }]);
        const ms = quando.getTime();
        // painel de desempenho: hoje, por dia, propostas em aberto e a última rodada automática
        if (ehBonecoDePropostas(b)) {
          // painel do Agente de Propostas: por plataforma (pelo texto) e no total
          const dp = dadosDe(b.id);
          // boneco de uma plataforma só: tudo o que ele recebeu é dessa plataforma
          const plataforma = plataformaDoBoneco(b) ?? plataformaDoTexto(texto);
          const diaDoRegistro = dataIsoEmSaoPaulo(quando);
          // o registro mais novo de hoje (vêm do mais novo para o mais velho) diz que o agente está rodando
          if (diaDoRegistro === hojeIso) for (const pl of plataforma ? [plataforma] : PLATAFORMAS) dp.ultimoHoje[pl] ??= formatarHora(quando);
          if (/^\s*caixa verificada\s*:/i.test(texto)) {
            const corpo = texto.slice(texto.indexOf(":") + 1).trim();
            for (const pl of plataforma ? [plataforma] : PLATAFORMAS) dp.caixas[pl] ??= { quando: formatarDataHora(quando), texto: corpo };
            for (const k of plataforma ? [plataforma, "Total" as const] : (["Total"] as const)) {
              const c = dp.contaCaixas[k];
              if (diaDoRegistro === hojeIso) c.hoje++;
              if (ms >= semanaAtras) c.d7++;
              if (ms >= agora.getTime() - 30 * DIA) c.d30++;
            }
          }
          if (ehRodadaAutomatica(texto)) {
            const corpo = texto.slice(texto.indexOf(":") + 1).trim();
            // uma rodada sem plataforma no texto vale para as duas
            for (const pl of plataforma ? [plataforma] : PLATAFORMAS) dp.rodadas[pl] ??= { quando: formatarDataHora(quando), texto: corpo, problema: problemaNaRodada(corpo), dia: diaDoRegistro };
          }
          const tp = tipoDeProposta(texto);
          const evento = tp === "enviada" ? ("enviada" as const) : tp === "respondida" || tp === "fechada" || /^proposta perdida\s*:/.test(normalizarOrigem(texto.slice(0, 30))) ? ("fecha" as const) : null;
          for (const balde of plataforma ? [dp.baldes[plataforma], dp.baldes.Total] : [dp.baldes.Total]) {
            if (diaDoRegistro === hojeIso) somarProposta(balde.hoje, texto);
            if (ms >= semanaAtras) somarProposta(balde.d7, texto);
            if (ms >= agora.getTime() - 30 * DIA) {
              somarProposta(balde.d30, texto);
              if (evento) balde.eventos.push({ tipo: evento, chave: chaveDaProposta(texto) });
            }
          }
          if (diaDoRegistro >= catorzeDias) {
            const c = contagemVazia();
            if (somarProposta(c, texto) && c.enviadas) dp.porDia.set(diaDoRegistro, (dp.porDia.get(diaDoRegistro) ?? 0) + c.enviadas);
          }
        }
        if (ehAgenteGoogle(b)) {
          let dg = dadosDoGoogle.get(b.id);
          if (!dg) dadosDoGoogle.set(b.id, (dg = { hoje: contagemGoogleVazia(), d7: contagemGoogleVazia(), d30: contagemGoogleVazia(), total: contagemGoogleVazia(), ultima: null, ultimoHoje: null, campanha: null, leitura: null }));
          dg.leitura ??= { quando: formatarDataHora(quando), texto };
          const st = dg.campanha ? null : statusDaCampanhaNoTexto(texto);
          if (st) dg.campanha = { estado: st, quando: formatarDataHora(quando), texto };
          const diaDoRegistro = dataIsoEmSaoPaulo(quando);
          if (diaDoRegistro === hojeIso) dg.ultimoHoje ??= formatarHora(quando);
          if (!dg.ultima && ehRodadaDoGoogle(texto)) {
            const corpo = texto.slice(texto.indexOf(":") + 1).trim();
            dg.ultima = { quando: formatarDataHora(quando), texto: corpo, problema: problemaNaRodada(corpo), numeros: lerRodadaGoogle(corpo) };
          }
          if (somarGoogle(dg.total, texto)) {
            if (diaDoRegistro === hojeIso) somarGoogle(dg.hoje, texto);
            if (ms >= semanaAtras) somarGoogle(dg.d7, texto);
            if (ms >= agora.getTime() - 30 * DIA) somarGoogle(dg.d30, texto);
          }
        }
        if (ehAgenteInstagram(b)) registrosDoInstagram.set(b.id, [...(registrosDoInstagram.get(b.id) ?? []), { texto, ms, dia: dataIsoEmSaoPaulo(quando), quando }]);
        if (ehAgenteLinkedIn(b)) {
          let dl = dadosDoLinkedIn.get(b.id);
          if (!dl) dadosDoLinkedIn.set(b.id, (dl = { hoje: contagemLinkedInVazia(), d7: contagemLinkedInVazia(), d30: contagemLinkedInVazia(), total: contagemLinkedInVazia(), ultima: null, ultimoHoje: null }));
          const diaDoRegistro = dataIsoEmSaoPaulo(quando);
          if (diaDoRegistro === hojeIso) dl.ultimoHoje ??= formatarHora(quando);
          // os registros vêm do mais novo para o mais velho: a primeira rodada é a última
          if (!dl.ultima && ehRodadaDoLinkedIn(texto)) {
            const corpo = texto.slice(texto.indexOf(":") + 1).trim();
            dl.ultima = { quando: formatarDataHora(quando), texto: corpo, problema: problemaNaRodada(corpo), dia: diaDoRegistro };
          }
          if (somarLinkedIn(dl.total, texto)) {
            if (diaDoRegistro === hojeIso) somarLinkedIn(dl.hoje, texto);
            if (ms >= semanaAtras) somarLinkedIn(dl.d7, texto);
            if (ms >= agora.getTime() - 30 * DIA) somarLinkedIn(dl.d30, texto);
          }
        }
        if (ms >= agora.getTime() - 30 * DIA) somarProposta(t.d30, texto);
        if (ms >= semanaAtras) somarProposta(t.d7, texto);
        if (ms >= inicioDoMesMs) {
          const mes_ = contagemVazia();
          if (somarProposta(mes_, texto)) t.reaisNoMes += mes_.reais;
        }
      }
      // propostas: contam pelo começo do texto, venham de qualquer chat, e aparecem também no boneco das propostas
      const proposta = typeof bloco === "string" && bloco.trim() === "Evoluze" ? tipoDeProposta(texto) : null;
      if (proposta === "enviada" && quando.getTime() >= semanaAtras) propostas.enviadas++;
      if (proposta === "respondida" && quando.getTime() >= semanaAtras) propostas.respondidas++;
      if (proposta === "fechada" && quando.getTime() >= inicioDoMesMs) propostas.fechadas++;
      const todos = proposta && bonecoDePropostas && !pelaOrigem.includes(bonecoDePropostas) ? [...pelaOrigem, bonecoDePropostas] : pelaOrigem;
      // os bonecos antigos da sala Clientes saíram do mapa: o registro vai para o cliente deles
      const deles = todos.filter((b) => !virouCliente.has(b));
      const sobre = new Set<ClienteNaSala>();
      for (const b of todos) {
        const c = virouCliente.get(b);
        if (c) sobre.add(c);
      }
      const pelaOrigemDoCliente = origemTexto ? clientePelaOrigem.get(nomeBase(origemTexto)) : undefined;
      if (pelaOrigemDoCliente) sobre.add(pelaOrigemDoCliente);
      const textoBase = ` ${nomeBase(texto)} `;
      for (const { c, chave } of citados) if (textoBase.includes(chave)) sobre.add(c);
      for (const c of sobre) {
        c.totalRegistros++;
        if (c.ultimos.length < NO_PAINEL) c.ultimos.push(curto);
      }
      const q = typeof sala_id === "number" ? quadroDaSala.get(sala_id) : undefined;
      if (q && curto.tipo === "decisao" && q.decisoes.length < 10) q.decisoes.push(curto);
      for (const b of deles) {
        if (!b.arquivado && quando.getTime() >= semanaAtras) contar(daSemana, b.sala, id);
        if (!b.arquivado && curto.tipo === "pendencia") contar(pendenciasDaSala, b.sala, id);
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
      const deClienteSemDono = todos.length > 0 && !deles.length && !sobre.size;
      if (!deles.length && !sobre.size && (!temBloco || deClienteSemDono)) semDono.push(curto);
    }

  for (const b of bonecos) {
    if (b.sala === "Aquisição") {
      b.termometro ??= { estado: "aprendendo", d7: contagemVazia(), d30: contagemVazia(), reaisNoMes: 0 };
      b.rodadaDeHoje ??= null;
      const primeiro = primeiroDe.get(b.id);
      b.termometro.estado = estadoDoTermometro(b.termometro.d30, primeiro === undefined ? null : Math.floor((agora.getTime() - primeiro) / DIA));
      if (ehBonecoDePropostas(b)) {
        const d = dadosDoPainel.get(b.id) ?? dadosDe(b.id);
        const numeros = (nome: Plataforma | "Total"): NumerosDaPlataforma => {
          const bd = d.baldes[nome];
          return {
            nome,
            hoje: bd.hoje,
            d7: bd.d7,
            d30: bd.d30,
            // os registros vêm do mais novo para o mais velho: a contagem precisa da ordem do tempo
            emAberto: contarEmAberto([...bd.eventos].reverse()),
            taxa: bd.d30.enviadas ? bd.d30.respondidas / bd.d30.enviadas : null,
            estadoDaTaxa: estadoDaTaxa(bd.d30.enviadas, bd.d30.respondidas),
            pdf: nome === "99Freelas" ? estadoDoPdf(bd.d30) : null,
            caixas: d.contaCaixas[nome],
          };
        };
        const so = plataformaDoBoneco(b);
        const total = so ? d.baldes[so] : d.baldes.Total;
        b.termometro.desempenho = {
          plataforma: so,
          plataformas: so ? [numeros(so)] : [numeros("Workana"), numeros("99Freelas"), numeros("Total")],
          rodadas: (so ? [so] : PLATAFORMAS).map((pl) => {
            const r = d.rodadas[pl];
            return { plataforma: pl, ultima: r ? { quando: r.quando, texto: r.texto, problema: r.problema } : null, ultimoHoje: d.ultimoHoje[pl] ?? null, ultimaCaixa: d.caixas[pl] ?? null, naoRodouHoje: horaEmSaoPaulo(agora) >= HORA_DA_RODADA && !d.ultimoHoje[pl] };
          }),
          daSemana: total.d7.enviadas,
          estadoDoVolume: estadoDoVolume(total.d7.enviadas),
          porDia: Array.from({ length: 14 }, (_, i) => {
            const dia = dataIsoEmSaoPaulo(agora, i - 13);
            return { dia: `${dia.slice(8, 10)}/${dia.slice(5, 7)}`, enviadas: d.porDia.get(dia) ?? 0 };
          }),
        };
        // na cabeça: a cor pela taxa de resposta total
        b.termometro.estado = b.termometro.desempenho.plataformas.at(-1)!.estadoDaTaxa;
      }
      if (ehAgenteLinkedIn(b)) {
        const dl = dadosDoLinkedIn.get(b.id) ?? { hoje: contagemLinkedInVazia(), d7: contagemLinkedInVazia(), d30: contagemLinkedInVazia(), total: contagemLinkedInVazia(), ultima: null, ultimoHoje: null };
        const tt = dl.total;
        b.termometro.linkedin = {
          hoje: dl.hoje,
          d7: dl.d7,
          d30: dl.d30,
          total: tt,
          taxaDeAceite: tt.convites ? tt.aceites / tt.convites : null,
          estadoDoAceite: estadoDaTaxaLinkedIn(tt.convites, tt.aceites),
          taxaDeResposta: tt.aceites ? tt.respostas / tt.aceites : null,
          estadoDaResposta: estadoDaTaxaLinkedIn(tt.aceites, tt.respostas),
          taxaDeCall: tt.respostas ? tt.calls / tt.respostas : null,
          ultima: dl.ultima ? { quando: dl.ultima.quando, texto: dl.ultima.texto, problema: dl.ultima.problema } : null,
          ultimoHoje: dl.ultimoHoje,
          naoRodouHoje: ehDiaUtil(hojeIso) && horaEmSaoPaulo(agora) >= HORA_DA_RODADA && !dl.ultimoHoje,
        };
        // na cabeça: a cor pela taxa de resposta (cinza com menos de 20 aceites)
        b.termometro.estado = b.termometro.linkedin.estadoDaResposta;
      }
      if (ehAgenteGoogle(b)) {
        const dg = dadosDoGoogle.get(b.id);
        b.termometro.google = {
          hoje: dg?.hoje ?? contagemGoogleVazia(),
          d7: dg?.d7 ?? contagemGoogleVazia(),
          d30: dg?.d30 ?? contagemGoogleVazia(),
          total: dg?.total ?? contagemGoogleVazia(),
          ultima: dg?.ultima ? { quando: dg.ultima.quando, texto: dg.ultima.texto, problema: dg.ultima.problema } : null,
          numeros: dg?.ultima?.numeros ?? null,
          ultimoHoje: dg?.ultimoHoje ?? null,
          naoRodouHoje: horaEmSaoPaulo(agora) >= HORA_DA_RODADA && !dg?.ultimoHoje,
          campanha: dg?.campanha ?? null,
          ultimaLeitura: dg?.leitura ?? null,
        };
      }
      if (ehAgenteInstagram(b)) {
        const hoje = contagemInstagramVazia();
        const d7 = contagemInstagramVazia();
        const d30 = contagemInstagramVazia();
        const total = contagemInstagramVazia();
        // o segmento de cada pessoa vem da abordagem dela (a mais recente vale)
        const segmentoDe = new Map<string, SegmentoInstagram>();
        const doInstagram = [...(registrosDoInstagram.get(b.id) ?? [])].reverse();
        for (const r of doInstagram) {
          const pessoa = tipoDoInstagram(r.texto) === "abordagem" ? pessoaDoRegistro(r.texto) : "";
          if (pessoa) segmentoDe.set(pessoa, ehOdonto(r.texto) ? "odonto" : "outras");
        }
        let ultima: (RodadaAutomatica & { dia: string }) | null = null;
        // doInstagram vai do mais velho para o mais novo: o último de hoje fica por último
        const deHoje = doInstagram.filter((r) => r.dia === hojeIso);
        const ultimoHoje = deHoje.length ? formatarHora(deHoje[deHoje.length - 1]!.quando) : null;
        for (const r of doInstagram) {
          if (ehRodadaDoInstagram(r.texto)) {
            const corpo = r.texto.slice(r.texto.indexOf(":") + 1).trim();
            ultima = { quando: formatarDataHora(r.quando), texto: corpo, problema: problemaNaRodada(corpo), dia: r.dia };
            continue;
          }
          const tipo = tipoDoInstagram(r.texto);
          if (!tipo) continue;
          const pessoa = pessoaDoRegistro(r.texto);
          const seg = tipo === "resposta" && pessoa ? (segmentoDe.get(pessoa) ?? null) : null;
          somarInstagram(total, r.texto, seg);
          if (r.dia === hojeIso) somarInstagram(hoje, r.texto, seg);
          if (r.ms >= semanaAtras) somarInstagram(d7, r.texto, seg);
          if (r.ms >= agora.getTime() - 30 * DIA) somarInstagram(d30, r.texto, seg);
        }
        b.termometro.instagram = {
          hoje,
          d7,
          d30,
          total,
          taxaDeResposta: total.abordagens ? total.respostas / total.abordagens : null,
          estadoDaResposta: estadoDaTaxaInstagram(total.abordagens, total.respostas),
          taxaDeDiagnostico: total.respostas ? total.diagnosticos / total.respostas : null,
          ultima: ultima ? { quando: ultima.quando, texto: ultima.texto, problema: ultima.problema } : null,
          ultimoHoje,
          naoRodouHoje: ehDiaUtil(hojeIso) && horaEmSaoPaulo(agora) >= HORA_DA_RODADA && !ultimoHoje,
        };
        // na cabeça: a cor pela taxa de resposta (cinza com menos de 20 abordagens)
        b.termometro.estado = b.termometro.instagram.estadoDaResposta;
      }
    }
    const desde = ultimoDe.get(b.id);
    b.diasParado = desde === undefined ? null : Math.max(0, Math.floor((agora.getTime() - desde) / DIA));
    b.sinal = sinalDosDias(b.diasParado);
    b.saude = saudeDoSinal(b.sinal);
    // em espera: sem alerta de dias parado e sem pesar na cor da sala
    if (ehBonecoEmEspera(b)) {
      b.emEspera = true;
      b.sinal = null;
      b.saude = "verde";
    }
  }

  const contagens = new Map<string, ContagemDaSala>(SALAS_DO_ESCRITORIO.map((s) => [s, { registrosDaSemana: daSemana.get(s)?.size ?? 0, pendencias: pendenciasDaSala.get(s)?.size ?? 0 }]));
  const contouPropostas = registros.ok;
  const criadoMs = (l: Record<string, unknown>) => (typeof l.created_at === "string" ? Date.parse(l.created_at) : NaN);
  // sem data (dados antigos), o lead conta no mês
  const listaDeLeads = leads.ok ? leads.valor.filter((l) => !(criadoMs(l) < inicioDoMesMs)) : null;
  const comProposta = (l: Record<string, unknown>) => l.proposta_valor !== null && l.proposta_valor !== undefined && numero(l.proposta_valor) > 0;
  const metas = metasLidas.ok ? metasLidas.valor.map(lerMeta).filter((m): m is Meta => m !== null) : [];
  const ativos_ = bonecos.filter((b) => !b.arquivado && !virouCliente.has(b));
  const painelDaAquisicao = registros.ok ? montarPainelDaAquisicao(ativos_.filter((b) => b.sala === "Aquisição").map((b) => ({ id: b.id, nome: b.nome, porPlataforma: ehBonecoDePropostas(b) && !plataformaDoBoneco(b), plataforma: plataformaDoBoneco(b) ?? undefined })), registrosDaSala, agora, registros.valor.flatMap((r) => { const quando = lerDataDoBanco(r.created_at); return typeof r.id === "number" && typeof r.texto === "string" && quando && /^\s*call realizada\s*:/i.test(r.texto) ? [{ id: r.id, texto: r.texto, quando }] : []; })) : null;
  const placas = montarPlacas(ativos_, contagens, {
    recebidoNoMes: recebidas.ok ? recebidas.valor.reduce((s, f) => s + numero(f.valor), 0) : null,
    mensalidadeAtiva: ativos.ok ? ativos.valor.reduce((s, c) => s + numero(c.valor_mensal), 0) : null,
    clientesAtivos: ativos.ok ? ativos.valor.length : null,
    faixasDeClientes,
    concentracao,
    faturasEmAberto: abertas.ok ? abertas.valor.length : null,
    maiorAtraso: abertas.ok
      ? abertas.valor.reduce((maior, f) => {
          if (typeof f.vencimento !== "string" || f.vencimento.slice(0, 10) >= diaDeHoje) return maior;
          const dias = Math.round((Date.parse(diaDeHoje) - Date.parse(f.vencimento.slice(0, 10))) / DIA);
          return Number.isFinite(dias) ? Math.max(maior, dias) : maior;
        }, 0)
      : null,
    saidasNoMes: saidas.ok ? saidas.valor.length : null,
    leadsDoMes: listaDeLeads ? listaDeLeads.length : null,
    propostasDoMes: listaDeLeads ? listaDeLeads.filter(comProposta).length : null,
    fechadosNoMes: contouPropostas ? propostas.fechadas : null,
    perdaNoMes: saidas.ok ? saidas.valor.reduce((s, c) => s + numero(c.valor_mensal), 0) : null,
    ultimasSaidas: ultimasSaidas.ok
      ? ultimasSaidas.valor.flatMap((c) => {
          const m = typeof c.churn_data === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(c.churn_data) : null;
          const motivo = typeof c.churn_motivo === "string" && c.churn_motivo.trim() ? resumoDoMotivo(c.churn_motivo) : "sem motivo anotado";
          return m ? [{ quando: `${m[3]}/${m[2]}`, motivo }] : [];
        })
      : null,
    propostasDaSemana: contouPropostas ? propostas.enviadas : null,
    respondidasDaSemana: contouPropostas ? propostas.respondidas : null,
    enviosDaSalaNaSemana: painelDaAquisicao ? painelDaAquisicao.periodos.d7.atual.envios : null,
    respostasDaSalaNaSemana: painelDaAquisicao ? painelDaAquisicao.periodos.d7.atual.respostas : null,
  }, metas, agora);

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
  const { ano, mes: mesAtual } = hoje;
  const valores: ValoresDasMetas = {
    perda_saidas_mes: saidas.ok ? saidas.valor.reduce((s, c) => s + numero(c.valor_mensal), 0) : null,
    clientes_ativos: ativos.ok ? ativos.valor.length : null,
    propostas_semana: contouPropostas ? propostas.enviadas : null,
    fechados_mes: contouPropostas ? propostas.fechadas : null,
    mensalidade_ativa: ativos.ok ? ativos.valor.reduce((s, c) => s + numero(c.valor_mensal), 0) : null,
    recebido_mes: recebidas.ok ? recebidas.valor.reduce((s, f) => s + numero(f.valor), 0) : null,
  };
  // meta do dia de cada agente da Aquisição, com a meta ativa de cerebro_metas
  for (const b of ativos_) {
    const agente = b.sala === "Aquisição" ? agenteComMeta(b) : null;
    if (!agente) continue;
    const m = metas.find((x) => x.ativa && x.periodo === "dia" && x.indicador === METAS_DO_DIA[agente].indicador);
    if (m) b.metaDoDia = montarMetaDoDia(agente, m.valorMeta, registrosDaSemanaDoAgente.get(b.id) ?? [], agora);
    const k = METAS_DO_DIA[agente].indicador as keyof ValoresDasMetas;
    const feito = b.metaDoDia?.feito ?? montarMetaDoDia(agente, 0, registrosDaSemanaDoAgente.get(b.id) ?? [], agora).feito;
    valores[k] = (valores[k] ?? 0) + feito;
  }
  for (const a of Object.values(METAS_DO_DIA)) (valores as Record<string, number | null>)[a.indicador] ??= 0;
  const comMeta = ativos_.filter((b) => b.metaDoDia);
  const metasDoDia = comMeta.length ? { batidas: comMeta.filter((b) => b.metaDoDia!.estado === "batida").length, total: comMeta.length } : null;
  // Vigia de Gasto: por cliente, com o teto do cadastro do painel (por plataforma e o total geral)
  const vigiaBoneco = ativos_.find(ehVigiaDeGasto);
  let vigia: VigiaDeGasto | null = null;
  if (contasMeta.ok && gastosMeta.ok) {
    const tetos = tetosDoPainel.ok ? tetosDoPainel.valor : [];
    const nomesDeClientes = new Map<string, string>();
    if (ativos.ok) for (const c of ativos.valor) if (typeof c.id === "string" && typeof c.nome === "string") nomesDeClientes.set(c.id, c.nome);
    vigia = montarVigia({ contas: contasMeta.valor, gastos: gastosMeta.valor, sincronizadoEm: sincronizacoes.ok ? sincronizacoes.valor[0]?.finished_at : null, nomesDeClientes, tetos, statusDeSaldo: saldosDoPainel.ok ? saldosDoPainel.valor : null, hojeIso: dataIsoEmSaoPaulo(agora), agora, formatarDataHora });
    if (!tetosDoPainel.ok) vigia.avisoDosTetos = "Não deu para ler o cadastro de tetos do painel: todos aparecem sem teto.";
  }
  // Leitor de WhatsApp: conexão, humor da última leitura e o sinal de cada cliente
  const registrosDoLeitor = registros.ok ? registros.valor.flatMap((r) => (typeof r.origem === "string" && typeof r.texto === "string" && typeof r.created_at === "string" ? [{ origem: r.origem, texto: r.texto, created_at: r.created_at }] : [])) : [];
  const { leitor: leitorDeWhatsApp, porCliente: whatsappPorCliente } = montarLeitor({
    mensagensDeHoje: mensagensDeHoje.ok ? mensagensDeHoje.valor : null,
    limiteDeHoje: LIMITE_DE_MENSAGENS_DE_HOJE,
    ultimaMensagem: ultimaMensagem.ok ? ultimaMensagem.valor : null,
    registros: registrosDoLeitor,
    clientes: todosOsClientes.map((c) => ({ id: c.id, nome: c.nome })),
    agora,
    formatarDataHora,
    formatarCurto: (d) => (dataIsoEmSaoPaulo(d) === dataIsoEmSaoPaulo(agora) ? formatarHora(d) : `${formatarDiaMes(d)} ${formatarHora(d)}`),
  });
  // semáforo de saúde de cada cliente ativo (sala Retenção)
  const saude = montarSaude({
    whatsapp: whatsappPorCliente,
    clientes: todosOsClientes.map((c) => ({ id: c.id, mensalidade: c.mensalidade })),
    contas: contasMeta.ok ? contasMeta.valor : null,
    metricas: gastosMeta.ok ? gastosMeta.valor : null,
    faturas: abertas.ok ? abertas.valor : null,
    relatorios: relatorios.ok ? relatorios.valor : null,
    vigia,
    marcacoes: marcacoesLidas.ok ? marcacoesLidas.valor : null,
    hojeIso: dataIsoEmSaoPaulo(agora),
    agora,
    dataIso: dataIsoEmSaoPaulo,
  });
  for (const c of clientes) c.saude = saude.porCliente.get(c.id);
  // grupo: cada cliente com a fatura do mês aberto e a saúde dele; o boneco fica com a pior
  for (const c of clientes)
    if (c.grupo) {
      for (const m of c.grupo.membros) {
        m.saude = saude.porCliente.get(m.id);
        m.fatura = financeiroDoMes.porCliente?.get(m.id) ?? null;
      }
      c.saude = saudeDoGrupo(c.grupo.membros);
    }
  const leitorDeReunioes = montarLeitorDeReunioes({ registros: registrosDoLeitor, agora, diaIso: (d) => dataIsoEmSaoPaulo(d), formatarCurto: (d) => (dataIsoEmSaoPaulo(d) === dataIsoEmSaoPaulo(agora) ? formatarHora(d) : `${formatarDiaMes(d)} ${formatarHora(d)}`) });
  // humor: a leitura mais recente de qualquer cliente do grupo vale para o grupo inteiro
  const humores = humorDosClientes({ registros: registrosDoLeitor, clientes: [...todosOsClientes.map((c) => ({ id: naSala(c).id, nome: c.nome })), ...clientes.filter((c) => c.grupo).map((c) => ({ id: c.id, nome: c.nome }))], agora, diaIso: dataIsoEmSaoPaulo });
  for (const c of clientes) c.humor = humores.get(c.id);
  if (vigiaBoneco) vigiaBoneco.vigia = vigia ?? { erro: "Não deu para ler as contas e o gasto do painel de tráfego." };
  const medidas = metas.map((m) => medirMeta(m, { ...valores, frentes_em_teste: ativos_.filter((b) => b.sala === m.sala && b.status === "em_teste").length }, ano, mesAtual));
  return { ok: true, bonecos: ativos_, arquivados: bonecos.filter((b) => b.arquivado && !virouCliente.has(b)), metas: medidas, clientes, lugaresDeClientes: FAIXAS.reduce((s, f) => s + sentados.lugares[f], 0), faixasDeClientes, saudeDosClientes: clientes.length ? { ...saude.resumo, saidasNoMes: saidas.ok ? saidas.valor.length : null } : null, blocos: listaDeBlocos, semDono, ligacoes: [...ligacoes.values()], placas, painelDaAquisicao, metasDoDia, leitorDeWhatsApp, statusDoWhatsapp, leitorDeReunioes, visaoDaDirecao: visaoMaisRecente(registrosDoLeitor, dataIsoEmSaoPaulo(agora), (d) => dataIsoEmSaoPaulo(d)), financeiro: { ...(({ porCliente: _, ...f }) => f)(financeiroDoMes), mrr: ativos.ok ? ativos.valor.reduce((s, c) => s + numero(c.valor_mensal), 0) : null }, lidoEmHora: formatarHora(agora) };
}
