/**
 * O conteúdo de cada área do Cérebro e a busca: o que está dentro das
 * tabelas, e não só quantos registros elas têm. Só leitura.
 *
 * Cada área vira uma lista de blocos já prontos para a tela (textos,
 * números e datas escritos aqui). Telefone, e-mail e documento de pessoas
 * nunca saem daqui.
 */
import { dataIsoEmSaoPaulo, formatarDataCurta, formatarDataHora, formatarDinheiro, formatarHora, formatarInteiro, lerDataDoBanco } from "./formato.ts";
import { lerLinhas, type AcessoBanco, type Leitura } from "./postgrest.ts";
import { NOME_TIPO_REGISTRO } from "./sala-texto.ts";
import type { BlocoConteudo, ConteudoArea, LinhaConteudo, TipoRegistro } from "./tipos.ts";

type Linha = Record<string, unknown>;

const NAO_LIDO = "Não deu para ler esta parte agora.";

function txt(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}
function num(valor: unknown): number {
  if (typeof valor === "number") return valor;
  if (typeof valor === "string" && valor.trim() && !Number.isNaN(Number(valor))) return Number(valor);
  return 0;
}
function quando(valor: unknown, comHora = false): string | null {
  const d = lerDataDoBanco(valor);
  return d ? (comHora ? formatarDataHora(d) : formatarDataCurta(d)) : null;
}
function juntar(...partes: (string | null | undefined | false)[]): string | null {
  const ok = partes.filter((p): p is string => typeof p === "string" && p.length > 0);
  return ok.length ? ok.join(" · ") : null;
}
function linha(principal: string, extra: Partial<LinhaConteudo> = {}): LinhaConteudo {
  return { principal, detalhe: null, valor: null, quando: null, alerta: false, href: null, ...extra };
}
function bloco(titulo: string, extra: Partial<BlocoConteudo> = {}): BlocoConteudo {
  return { titulo, destaques: [], linhas: [], vazio: "Nada por aqui.", nota: null, ...extra };
}
/** Bloco de uma leitura que falhou: aparece com o aviso, sem derrubar o resto da área. */
function blocoFalho(titulo: string): BlocoConteudo {
  return bloco(titulo, { nota: NAO_LIDO, vazio: "" });
}

/** Início de hoje em São Paulo, como instante ISO: "2026-12-27T00:00:00-03:00". */
function inicioDoDia(agora: Date, dias = 0): string {
  return `${dataIsoEmSaoPaulo(agora, dias)}T00:00:00-03:00`;
}

type Leitor = (acesso: AcessoBanco, agora: Date) => Promise<BlocoConteudo[]>;

const ler = (acesso: AcessoBanco, tabela: string, select: string, order: string, limit: number, filtros?: Record<string, string>): Promise<Leitura<Linha[]>> =>
  lerLinhas(acesso, tabela, { select, order, limit, filtros });

/* ---------------------------------------------------------------- Chats */
const chats: Leitor = async (acesso) => {
  const [registros, salas] = await Promise.all([
    ler(acesso, "cerebro_registros", "id,tipo,texto,origem,sala_id,created_at", "created_at.desc,id.desc", 300),
    ler(acesso, "cerebro_salas", "id,nome", "id.asc", 500),
  ]);
  if (!registros.ok) return [blocoFalho("Registros dos chats")];
  const nomeSala = new Map<number, string>();
  if (salas.ok) for (const s of salas.valor) if (typeof s.id === "number" && typeof s.nome === "string") nomeSala.set(s.id, s.nome);
  return [
    bloco("Registros dos chats", {
      destaques: [{ rotulo: "registros", valor: formatarInteiro(registros.valor.length) }],
      vazio: "Nenhum registro ainda.",
      linhas: registros.valor.map((r) => {
        const sala = typeof r.sala_id === "number" ? nomeSala.get(r.sala_id) : undefined;
        return linha(txt(r.texto) ?? "(sem texto)", {
          detalhe: juntar(NOME_TIPO_REGISTRO[String(r.tipo) as TipoRegistro] ?? txt(r.tipo), txt(r.origem), sala ? `sala ${sala}` : null),
          quando: quando(r.created_at, true),
          href: typeof r.sala_id === "number" && sala ? `/salas/${r.sala_id}` : null,
        });
      }),
    }),
  ];
};

/* ----------------------------------------------------------- Financeiro */
/** A despesa entra no mês? Parceladas só entre a primeira e a última parcela. */
function despesaNoMes(d: Linha, mes: string): boolean {
  const inicio = txt(d.parcela_inicio);
  const total = num(d.parcelas_total);
  if (!inicio || !/^\d{4}-\d{2}$/.test(inicio) || total <= 0) return true;
  const [ai, mi] = inicio.split("-").map(Number) as [number, number];
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const desde = (a - ai) * 12 + (m - mi);
  return desde >= 0 && desde < total;
}

const financeiro: Leitor = async (acesso, agora) => {
  const hoje = dataIsoEmSaoPaulo(agora);
  const mes = hoje.slice(0, 7);
  const em7 = dataIsoEmSaoPaulo(agora, 7);
  const [doMes, pendentes, despesas] = await Promise.all([
    ler(acesso, "faturas", "valor,status,paga", "vencimento.asc", 2000, { mes_referencia: `eq.${mes}` }),
    ler(acesso, "faturas", "cliente_nome,item,valor,vencimento", "vencimento.asc", 500, { status: "eq.pendente", vencimento: `lte.${em7}` }),
    ler(acesso, "despesas", "nome,valor,categoria,dia_vencimento,pago_meses,parcela_inicio,parcelas_total", "dia_vencimento.asc.nullslast", 500, { ativo: "is.true" }),
  ]);
  const blocos: BlocoConteudo[] = [];

  if (doMes.ok) {
    let total = 0;
    let recebido = 0;
    for (const f of doMes.valor) {
      total += num(f.valor);
      if (f.status === "recebido" || f.paga === true) recebido += num(f.valor);
    }
    blocos.push(
      bloco(`Faturamento de ${mes.slice(5)}/${mes.slice(0, 4)}`, {
        destaques: [
          { rotulo: "faturado", valor: formatarDinheiro(total) },
          { rotulo: "recebido", valor: formatarDinheiro(recebido) },
          { rotulo: "a receber", valor: formatarDinheiro(total - recebido) },
        ],
        vazio: `${formatarInteiro(doMes.valor.length)} faturas no mês.`,
      }),
    );
  } else blocos.push(blocoFalho("Faturamento do mês"));

  if (pendentes.ok) {
    const fatura = (f: Linha, alerta: boolean) =>
      linha(txt(f.cliente_nome) ?? "Cliente sem nome", { detalhe: txt(f.item), valor: formatarDinheiro(num(f.valor)), quando: quando(f.vencimento), alerta });
    const vencidas = pendentes.valor.filter((f) => String(f.vencimento ?? "") < hoje);
    const proximas = pendentes.valor.filter((f) => String(f.vencimento ?? "") >= hoje);
    const soma = (lista: Linha[]) => formatarDinheiro(lista.reduce((s, f) => s + num(f.valor), 0));
    blocos.push(
      bloco("Faturas vencidas", {
        destaques: [{ rotulo: "em aberto", valor: soma(vencidas), alerta: vencidas.length > 0 }],
        linhas: vencidas.map((f) => fatura(f, true)),
        vazio: "Nenhuma fatura vencida.",
      }),
      bloco("Vencendo nos próximos 7 dias", {
        destaques: [{ rotulo: "a vencer", valor: soma(proximas) }],
        linhas: proximas.map((f) => fatura(f, false)),
        vazio: "Nenhuma fatura vence nos próximos 7 dias.",
      }),
    );
  } else blocos.push(blocoFalho("Faturas vencidas e a vencer"));

  if (despesas.ok) {
    const doMesDespesas = despesas.valor.filter((d) => despesaNoMes(d, mes));
    const paga = (d: Linha) => Array.isArray(d.pago_meses) && d.pago_meses.includes(mes);
    const total = doMesDespesas.reduce((s, d) => s + num(d.valor), 0);
    const pago = doMesDespesas.filter(paga).reduce((s, d) => s + num(d.valor), 0);
    blocos.push(
      bloco("Despesas do mês", {
        destaques: [
          { rotulo: "total", valor: formatarDinheiro(total) },
          { rotulo: "pago", valor: formatarDinheiro(pago) },
          { rotulo: "falta pagar", valor: formatarDinheiro(total - pago) },
        ],
        linhas: doMesDespesas.map((d) =>
          linha(txt(d.nome) ?? "Despesa", {
            detalhe: juntar(txt(d.categoria), typeof d.dia_vencimento === "number" ? `vence dia ${d.dia_vencimento}` : null, paga(d) ? "paga" : "não paga"),
            valor: formatarDinheiro(num(d.valor)),
          }),
        ),
        vazio: "Nenhuma despesa ativa.",
      }),
    );
  } else blocos.push(blocoFalho("Despesas do mês"));
  return blocos;
};

/* ------------------------------------------------------------ Campanhas */
const campanhas: Leitor = async (acesso, agora) => {
  const desde = dataIsoEmSaoPaulo(agora, -7);
  const [metricas, contas, clientes] = await Promise.all([
    ler(acesso, "metrics_daily", "account_id,spend,results,conversas", "date.desc", 20000, { date: `gte.${desde}` }),
    ler(acesso, "accounts", "id,nome,cliente_id,ativo,arquivado,last_sync", "nome.asc", 1000),
    ler(acesso, "clientes", "id,nome", "nome.asc", 2000),
  ]);
  const blocos: BlocoConteudo[] = [];
  const nomeCliente = new Map<string, string>();
  if (clientes.ok) for (const c of clientes.valor) if (typeof c.id === "string" && typeof c.nome === "string") nomeCliente.set(c.id, c.nome);
  const conta = new Map<string, Linha>();
  if (contas.ok) for (const c of contas.valor) if (typeof c.id === "string") conta.set(c.id, c);

  if (metricas.ok) {
    const porCliente = new Map<string, { gasto: number; leads: number; conversas: number }>();
    for (const m of metricas.valor) {
      const c = typeof m.account_id === "string" ? conta.get(m.account_id) : undefined;
      const nome = (c && typeof c.cliente_id === "string" && nomeCliente.get(c.cliente_id)) || txt(c?.nome) || "Conta sem nome";
      const soma = porCliente.get(nome) ?? { gasto: 0, leads: 0, conversas: 0 };
      soma.gasto += num(m.spend);
      soma.leads += num(m.results);
      soma.conversas += num(m.conversas);
      porCliente.set(nome, soma);
    }
    const ordenado = [...porCliente.entries()].filter(([, s]) => s.gasto > 0 || s.leads > 0).sort((a, b) => b[1].gasto - a[1].gasto);
    const gasto = ordenado.reduce((s, [, v]) => s + v.gasto, 0);
    const leads = ordenado.reduce((s, [, v]) => s + v.leads, 0);
    blocos.push(
      bloco("Últimos 7 dias, por cliente", {
        destaques: [
          { rotulo: "gasto", valor: formatarDinheiro(gasto) },
          { rotulo: "leads", valor: formatarInteiro(leads) },
          { rotulo: "custo por lead", valor: leads > 0 ? formatarDinheiro(gasto / leads) : "—" },
        ],
        linhas: ordenado.map(([nome, s]) =>
          linha(nome, {
            detalhe: juntar(`${formatarInteiro(s.leads)} leads`, s.conversas > 0 ? `${formatarInteiro(s.conversas)} conversas` : null, s.leads > 0 ? `${formatarDinheiro(s.gasto / s.leads)} por lead` : "sem leads"),
            valor: formatarDinheiro(s.gasto),
            alerta: s.gasto > 0 && s.leads === 0,
          }),
        ),
        vazio: "Nenhum gasto registrado nos últimos 7 dias.",
      }),
    );
  } else blocos.push(blocoFalho("Últimos 7 dias, por cliente"));

  if (contas.ok) {
    const limite = agora.getTime() - 24 * 3_600_000;
    const atrasadas = contas.valor.filter((c) => {
      if (c.ativo !== true || c.arquivado === true) return false;
      const d = lerDataDoBanco(c.last_sync);
      return !d || d.getTime() < limite;
    });
    blocos.push(
      bloco("Sincronização atrasada", {
        destaques: [{ rotulo: "contas sem atualizar há mais de 24 h", valor: formatarInteiro(atrasadas.length), alerta: atrasadas.length > 0 }],
        linhas: atrasadas.map((c) =>
          linha(txt(c.nome) ?? "Conta sem nome", {
            detalhe: typeof c.cliente_id === "string" ? (nomeCliente.get(c.cliente_id) ?? null) : null,
            quando: quando(c.last_sync, true) ?? "nunca sincronizou",
            alerta: true,
          }),
        ),
        vazio: "Todas as contas ativas sincronizaram nas últimas 24 h.",
      }),
    );
  } else blocos.push(blocoFalho("Sincronização atrasada"));
  return blocos;
};

/* ----------------------------------------------------------- Prospecção */
const prospeccao: Leitor = async (acesso, agora) => {
  const desde = inicioDoDia(agora, -7);
  const [envios, captados] = await Promise.all([
    ler(acesso, "sdr_log", "channel,subject,dry_run,sent_at", "sent_at.desc", 2000, { sent_at: `gte.${desde}` }),
    ler(acesso, "sdr_leads", "name,niche,region,status,created_at", "created_at.desc", 2000, { created_at: `gte.${desde}` }),
  ]);
  const blocos: BlocoConteudo[] = [];
  if (envios.ok) {
    const testes = envios.valor.filter((e) => e.dry_run === true).length;
    const reais = envios.valor.length - testes;
    blocos.push(
      bloco("Abordagens dos últimos 7 dias", {
        destaques: [
          { rotulo: "enviadas de verdade", valor: formatarInteiro(reais) },
          { rotulo: "em modo teste", valor: formatarInteiro(testes), alerta: testes > 0 && reais === 0 },
          { rotulo: "respostas", valor: "—" },
        ],
        nota: `Respostas: nenhuma tabela guarda as respostas dos leads, então não dá para contar.${testes > 0 && reais === 0 ? " Todos os envios da semana estão em modo teste: nenhum saiu de verdade." : ""}`,
        linhas: envios.valor.slice(0, 20).map((e) => linha(txt(e.subject) ?? "(sem assunto)", { detalhe: juntar(txt(e.channel), e.dry_run === true ? "teste" : "enviado"), quando: quando(e.sent_at, true) })),
        vazio: "Nenhuma abordagem nos últimos 7 dias.",
      }),
    );
  } else blocos.push(blocoFalho("Abordagens dos últimos 7 dias"));
  if (captados.ok) {
    blocos.push(
      bloco("Leads captados para prospecção", {
        destaques: [{ rotulo: "nos últimos 7 dias", valor: formatarInteiro(captados.valor.length) }],
        linhas: captados.valor.slice(0, 20).map((l) => linha(txt(l.name) ?? "Sem nome", { detalhe: juntar(txt(l.niche), txt(l.region), txt(l.status)), quando: quando(l.created_at) })),
        vazio: "Nenhum lead captado nos últimos 7 dias.",
      }),
    );
  } else blocos.push(blocoFalho("Leads captados para prospecção"));
  return blocos;
};

/* ---------------------------------------------------------------- Leads */
const leads: Leitor = async (acesso) => {
  const [clinicas, evoluze] = await Promise.all([
    ler(acesso, "leads", "nome,clinica,origem,source,campaign,status,created_at", "created_at.desc", 20),
    ler(acesso, "evoluze_leads", "nome,empresa,origem,canal,utm_source,utm_campaign,status,created_at", "created_at.desc", 20),
  ]);
  if (!clinicas.ok && !evoluze.ok) return [blocoFalho("Últimos 20 leads")];
  const todos: { data: number; linha: LinhaConteudo }[] = [];
  for (const l of clinicas.ok ? clinicas.valor : []) {
    todos.push({
      data: lerDataDoBanco(l.created_at)?.getTime() ?? 0,
      linha: linha(txt(l.nome) ?? "Sem nome", {
        detalhe: juntar(txt(l.clinica), `origem: ${txt(l.origem) ?? txt(l.source) ?? "não informada"}`, txt(l.campaign) ? `campanha: ${txt(l.campaign)}` : null, txt(l.status)),
        quando: quando(l.created_at, true),
      }),
    });
  }
  for (const l of evoluze.ok ? evoluze.valor : []) {
    todos.push({
      data: lerDataDoBanco(l.created_at)?.getTime() ?? 0,
      linha: linha(txt(l.nome) ?? "Sem nome", {
        detalhe: juntar(txt(l.empresa), `origem: ${txt(l.origem) ?? txt(l.canal) ?? txt(l.utm_source) ?? "não informada"}`, txt(l.utm_campaign) ? `campanha: ${txt(l.utm_campaign)}` : null, txt(l.status), "site Evoluze"),
        quando: quando(l.created_at, true),
      }),
    });
  }
  todos.sort((a, b) => b.data - a.data);
  return [
    bloco("Últimos 20 leads", {
      linhas: todos.slice(0, 20).map((t) => t.linha),
      vazio: "Nenhum lead ainda.",
      nota: !clinicas.ok || !evoluze.ok ? "Uma das listas de leads não pôde ser lida agora." : null,
    }),
  ];
};

/* ------------------------------------------------------------- Operação */
const operacao: Leitor = async (acesso, agora) => {
  const amanha = inicioDoDia(agora, 1);
  const hoje = inicioDoDia(agora);
  const [cartoes, listas] = await Promise.all([
    ler(acesso, "kanban_cartoes", "titulo,prioridade,data_entrega,lista_id", "data_entrega.asc", 500, { concluido: "is.false", arquivado: "is.false", data_entrega: `lt.${amanha}` }),
    ler(acesso, "kanban_listas", "id,nome", "ordem.asc", 500),
  ]);
  if (!cartoes.ok) return [blocoFalho("Cartões atrasados e de hoje")];
  const nomeLista = new Map<string, string>();
  if (listas.ok) for (const l of listas.valor) if (typeof l.id === "string" && typeof l.nome === "string") nomeLista.set(l.id, l.nome);
  const inicioHoje = lerDataDoBanco(hoje)?.getTime() ?? 0;
  const cartao = (c: Linha, alerta: boolean) =>
    linha(txt(c.titulo) ?? "Cartão sem título", {
      detalhe: juntar(typeof c.lista_id === "string" ? (nomeLista.get(c.lista_id) ?? null) : null, txt(c.prioridade) ? `prioridade ${txt(c.prioridade)}` : null),
      quando: quando(c.data_entrega, true),
      alerta,
    });
  const atrasados = cartoes.valor.filter((c) => (lerDataDoBanco(c.data_entrega)?.getTime() ?? 0) < inicioHoje);
  const deHoje = cartoes.valor.filter((c) => (lerDataDoBanco(c.data_entrega)?.getTime() ?? 0) >= inicioHoje);
  return [
    bloco("Cartões atrasados", {
      destaques: [{ rotulo: "atrasados", valor: formatarInteiro(atrasados.length), alerta: atrasados.length > 0 }],
      linhas: atrasados.map((c) => cartao(c, true)),
      vazio: "Nenhum cartão atrasado.",
    }),
    bloco("Vencem hoje", {
      destaques: [{ rotulo: "para hoje", valor: formatarInteiro(deHoje.length) }],
      linhas: deHoje.map((c) => cartao(c, false)),
      vazio: "Nenhum cartão vence hoje.",
    }),
  ];
};

/* ------------------------------------------- Conteúdo, Produtos e Time */
async function ultimos(acesso: AcessoBanco, titulo: string, tabela: string, select: string, data: string, montar: (l: Linha) => LinhaConteudo, limite = 10, filtros?: Record<string, string>): Promise<BlocoConteudo> {
  const lida = await ler(acesso, tabela, select, `${data}.desc.nullslast`, limite, filtros);
  if (!lida.ok) return blocoFalho(titulo);
  return bloco(titulo, { linhas: lida.valor.map(montar), vazio: "Nenhum registro ainda." });
}

const conteudo: Leitor = (acesso) =>
  Promise.all([
    ultimos(acesso, "Pesquisa viral", "pesquisa_viral", "tema,plataforma,criador,views,gancho,created_at", "created_at", (l) =>
      linha(txt(l.gancho) ?? txt(l.tema) ?? "Sem tema", { detalhe: juntar(txt(l.tema), txt(l.plataforma), txt(l.criador)), valor: num(l.views) ? `${formatarInteiro(num(l.views))} views` : null, quando: quando(l.created_at) }),
    ),
    ultimos(acesso, "Respostas automáticas no Instagram", "ig_comment_replies", "username,keyword,product_name,status,created_at", "created_at", (l) =>
      linha(txt(l.product_name) ?? txt(l.keyword) ?? "Resposta", { detalhe: juntar(txt(l.username) ? `@${txt(l.username)}` : null, txt(l.keyword) ? `palavra: ${txt(l.keyword)}` : null, txt(l.status)), quando: quando(l.created_at, true), alerta: l.status === "error" }),
    ),
  ]);

const produtos: Leitor = (acesso) =>
  Promise.all([
    ultimos(acesso, "Músicas personalizadas", "song_orders", "occasion,genre,status,created_at", "created_at", (l) =>
      linha(juntar(txt(l.occasion), txt(l.genre)) ?? "Pedido", { detalhe: txt(l.status), quando: quando(l.created_at, true) }),
    5),
    ultimos(acesso, "Assinaturas do jantar", "dinner_subs", "status,provider,paid_until,updated_at", "updated_at", (l) =>
      linha(txt(l.status) ?? "Assinatura", { detalhe: juntar(txt(l.provider), quando(l.paid_until) ? `pago até ${quando(l.paid_until)}` : null), quando: quando(l.updated_at, true) }),
    5),
    ultimos(acesso, "Fila da loja", "loja_fila", "product_name,page,status,created_at", "created_at", (l) =>
      linha(txt(l.product_name) ?? "Produto", { detalhe: juntar(txt(l.page), txt(l.status)), quando: quando(l.created_at, true) }),
    5),
    ultimos(acesso, "Panfletei", "panfletei_pedidos", "plano,segmento,status,created_at", "created_at", (l) =>
      linha(juntar(txt(l.plano), txt(l.segmento)) ?? "Pedido", { detalhe: txt(l.status), quando: quando(l.created_at, true) }),
    5),
  ]);

const time: Leitor = async (acesso) => {
  const vagas = await ler(acesso, "vagas", "id,titulo,status,created_at", "created_at.desc", 200);
  const nomeVaga = new Map<string, string>();
  if (vagas.ok) for (const v of vagas.valor) if (typeof v.id === "string" && typeof v.titulo === "string") nomeVaga.set(v.id, v.titulo);
  const [candidaturas, docs] = await Promise.all([
    ultimos(acesso, "Últimas candidaturas", "candidaturas", "nome,vaga_id,ia_nota,coluna,created_at", "created_at", (l) =>
      linha(txt(l.nome) ?? "Sem nome", {
        detalhe: juntar(typeof l.vaga_id === "string" ? (nomeVaga.get(l.vaga_id) ?? null) : null, txt(l.coluna)),
        valor: typeof l.ia_nota === "number" ? `nota ${l.ia_nota}` : null,
        quando: quando(l.created_at, true),
      }),
    ),
    ultimos(acesso, "Playbook", "playbook_docs", "titulo,tipo,created_at", "created_at", (l) => linha(txt(l.titulo) ?? "Documento", { detalhe: txt(l.tipo), quando: quando(l.created_at) })),
  ]);
  const blocoVagas = vagas.ok
    ? bloco("Vagas", { linhas: vagas.valor.slice(0, 10).map((v) => linha(txt(v.titulo) ?? "Vaga", { detalhe: txt(v.status), quando: quando(v.created_at) })), vazio: "Nenhuma vaga." })
    : blocoFalho("Vagas");
  return [candidaturas, blocoVagas, docs];
};

const LEITORES: Record<string, Leitor> = { chats, financeiro, campanhas, prospeccao, leads, operacao, conteudo, produtos, time };

/** As áreas que têm conteúdo próprio no painel. */
export const AREAS_COM_CONTEUDO = Object.keys(LEITORES);

/** O conteúdo de uma área, pelo id do arquivo de áreas. */
export async function lerConteudoDaArea(acesso: AcessoBanco, areaId: string, agora: Date): Promise<ConteudoArea> {
  const leitor = Object.hasOwn(LEITORES, areaId) ? LEITORES[areaId] : undefined;
  if (!leitor) return { ok: false, mensagem: "Esta área ainda não tem conteúdo montado." };
  const blocos = await leitor(acesso, agora);
  if (blocos.length > 0 && blocos.every((b) => b.nota === NAO_LIDO)) return { ok: false, mensagem: "Não deu para ler o banco agora. Tente de novo em instantes." };
  return { ok: true, blocos, lidoEmHora: formatarHora(agora) };
}

/* ---------------------------------------------------------------- Busca */
export const BUSCA_MINIMO = 2;
export const BUSCA_MAXIMO = 60;

/** Limpa o termo da busca: tira o que a API usaria como curinga ou separador. Devolve null se ficou curto demais. */
export function limparTermo(termo: unknown): string | null {
  if (typeof termo !== "string") return null;
  const limpo = termo.replace(/[*%,()"\\:]/g, " ").replace(/\s+/g, " ").trim();
  return limpo.length >= BUSCA_MINIMO && limpo.length <= BUSCA_MAXIMO ? limpo : null;
}

/** Procura a palavra nos registros, nos itens de sala, nos clientes e nas campanhas. */
export async function buscarNoCerebro(acesso: AcessoBanco, termo: string, agora: Date): Promise<ConteudoArea> {
  const padrao = `ilike.*${termo}*`;
  const [registros, itens, salas, clientes, camps, contas] = await Promise.all([
    ler(acesso, "cerebro_registros", "texto,tipo,origem,sala_id,created_at", "created_at.desc", 50, { texto: padrao }),
    ler(acesso, "cerebro_itens", "texto,tipo,sala_id,resolvido", "updated_at.desc", 50, { texto: padrao }),
    ler(acesso, "cerebro_salas", "id,nome", "id.asc", 500),
    ler(acesso, "clientes", "nome,status,plataforma,valor_mensal", "nome.asc", 50, { nome: padrao }),
    ler(acesso, "campaigns", "nome,status,objetivo,account_id", "created_at.desc", 50, { nome: padrao }),
    ler(acesso, "accounts", "id,nome", "nome.asc", 1000),
  ]);
  const nomeSala = new Map<number, string>();
  if (salas.ok) for (const s of salas.valor) if (typeof s.id === "number" && typeof s.nome === "string") nomeSala.set(s.id, s.nome);
  const nomeConta = new Map<string, string>();
  if (contas.ok) for (const c of contas.valor) if (typeof c.id === "string" && typeof c.nome === "string") nomeConta.set(c.id, c.nome);
  const TIPO_ITEM: Record<string, string> = { dentro: "existe", definido: "decidido", falta: "falta decidir", participante: "participante" };
  const sala = (id: unknown) => (typeof id === "number" ? nomeSala.get(id) : undefined);

  const blocos: BlocoConteudo[] = [
    registros.ok
      ? bloco("Registros", {
          linhas: registros.valor.map((r) => linha(txt(r.texto) ?? "", { detalhe: juntar(NOME_TIPO_REGISTRO[String(r.tipo) as TipoRegistro] ?? txt(r.tipo), txt(r.origem), sala(r.sala_id) ? `sala ${sala(r.sala_id)}` : null), quando: quando(r.created_at, true), href: sala(r.sala_id) ? `/salas/${String(r.sala_id)}` : null })),
          vazio: "Nenhum registro com essa palavra.",
        })
      : blocoFalho("Registros"),
    itens.ok
      ? bloco("Itens de sala", {
          linhas: itens.valor.map((i) => linha(txt(i.texto) ?? "", { detalhe: juntar(sala(i.sala_id) ? `sala ${sala(i.sala_id)}` : null, TIPO_ITEM[String(i.tipo)] ?? null, i.resolvido === true ? "resolvido" : null), href: sala(i.sala_id) ? `/salas/${String(i.sala_id)}` : null })),
          vazio: "Nenhum item de sala com essa palavra.",
        })
      : blocoFalho("Itens de sala"),
    clientes.ok
      ? bloco("Clientes", {
          linhas: clientes.valor.map((c) => linha(txt(c.nome) ?? "", { detalhe: juntar(txt(c.status), txt(c.plataforma)), valor: num(c.valor_mensal) ? `${formatarDinheiro(num(c.valor_mensal))}/mês` : null })),
          vazio: "Nenhum cliente com essa palavra.",
        })
      : blocoFalho("Clientes"),
    camps.ok
      ? bloco("Campanhas", {
          linhas: camps.valor.map((c) => linha(txt(c.nome) ?? "", { detalhe: juntar(typeof c.account_id === "string" ? (nomeConta.get(c.account_id) ?? null) : null, txt(c.objetivo), txt(c.status)) })),
          vazio: "Nenhuma campanha com essa palavra.",
        })
      : blocoFalho("Campanhas"),
  ];
  if (blocos.every((b) => b.nota === NAO_LIDO)) return { ok: false, mensagem: "Não deu para ler o banco agora. Tente de novo em instantes." };
  return { ok: true, blocos, lidoEmHora: formatarHora(agora) };
}
