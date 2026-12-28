/** Leitura das salas: a lista e a página de cada uma. Só leitura; a escrita fica em server/salas-acoes.ts. */
import { formatarDataHora, formatarDiaMes, formatarHora, lerDataDoBanco } from "./formato.ts";
import { lerLinhas, type AcessoBanco, type ErroLeitura } from "./postgrest.ts";
import type { Etapa, FalhaGeral, ItemSala, LeituraSala, LeituraSalas, LinkSala, RegistroSala, SalaNaLista, SalaResumo, TipoItem, TipoLink, TipoRegistro } from "./tipos.ts";

export const ESTADOS_SALA = ["aberta", "parcial", "fechada"] as const;
export const ETAPAS: readonly Etapa[] = ["ideia", "em_teste", "validado", "pausado", "abandonado"];
export const NOME_ETAPA: Record<Etapa, string> = { ideia: "ideia", em_teste: "em teste", validado: "validado", pausado: "pausado", abandonado: "abandonado" };
export const TIPOS_ITEM: readonly TipoItem[] = ["dentro", "definido", "falta", "participante"];
export const TIPOS_REGISTRO: readonly TipoRegistro[] = ["decisao", "achado", "pendencia", "resultado"];
export const TIPOS_LINK: readonly TipoLink[] = ["site", "chat", "campanha", "planilha", "outro"];

const ESTADOS = new Set<string>(ESTADOS_SALA);

function falhaDeLeitura(erro: ErroLeitura, agora: Date, titulo: string): FalhaGeral {
  const chave = erro.tipo === "chave-recusada";
  return {
    tipo: chave ? "chave-recusada" : "sem-conexao",
    titulo: chave ? "O banco recusou a chave" : titulo,
    detalhes: [erro.mensagem],
    tentadoEmHora: formatarHora(agora),
  };
}

function lerSalaResumo(linha: Record<string, unknown>): SalaResumo | null {
  const { id, nome, estado, canal, etapa } = linha;
  if (typeof id !== "number" || typeof nome !== "string" || typeof estado !== "string" || !ESTADOS.has(estado)) return null;
  return { id, nome, estado: estado as SalaResumo["estado"], canal: typeof canal === "string" && canal ? canal : null, etapa: (ETAPAS as readonly unknown[]).includes(etapa) ? (etapa as Etapa) : null };
}

/** A lista de salas, com o número de pendências (itens que faltam decidir e não foram resolvidos). */
export async function listarSalas(acesso: AcessoBanco, agora: Date): Promise<LeituraSalas> {
  const [lida, pendentes] = await Promise.all([
    lerLinhas(acesso, "cerebro_salas", { select: "id,nome,estado,canal,etapa", filtros: { arquivada: "is.false" }, order: "ordem.asc,id.asc", limit: 200 }),
    lerLinhas(acesso, "cerebro_itens", { select: "sala_id", filtros: { tipo: "eq.falta", resolvido: "is.false" }, order: "id.asc", limit: 5000 }),
  ]);
  if (!lida.ok) return { ok: false, falha: falhaDeLeitura(lida.erro, agora, "Não deu para ler as salas agora") };
  const porSala = new Map<number, number>();
  // Sem a contagem de pendências a lista ainda serve: mostra as salas sem o número.
  if (pendentes.ok) for (const { sala_id } of pendentes.valor) if (typeof sala_id === "number") porSala.set(sala_id, (porSala.get(sala_id) ?? 0) + 1);
  const salas: SalaNaLista[] = [];
  for (const linha of lida.valor) {
    const sala = lerSalaResumo(linha);
    if (sala) salas.push({ ...sala, pendencias: porSala.get(sala.id) ?? 0 });
  }
  return { ok: true, salas, lidoEmHora: formatarHora(agora) };
}

/** Uma sala inteira: itens, registros e links. `sala` vem null quando a sala não existe ou foi arquivada. */
export async function lerSalaCompleta(acesso: AcessoBanco, id: number, agora: Date): Promise<LeituraSala> {
  const filtro = { sala_id: `eq.${id}` };
  const [salaLida, itensLidos, registrosLidos, linksLidos] = await Promise.all([
    lerLinhas(acesso, "cerebro_salas", { select: "id,nome,estado,canal,etapa", filtros: { id: `eq.${id}`, arquivada: "is.false" }, order: "id.asc", limit: 1 }),
    lerLinhas(acesso, "cerebro_itens", { select: "id,tipo,texto,resolvido", filtros: filtro, order: "ordem.asc,id.asc", limit: 1000 }),
    lerLinhas(acesso, "cerebro_registros", { select: "id,tipo,texto,origem,created_at", filtros: filtro, order: "created_at.desc,id.desc", limit: 200 }),
    lerLinhas(acesso, "cerebro_links", { select: "id,titulo,url,tipo", filtros: filtro, order: "ordem.asc,id.asc", limit: 200 }),
  ]);
  for (const lida of [salaLida, itensLidos, registrosLidos, linksLidos]) {
    if (!lida.ok) return { ok: false, falha: falhaDeLeitura(lida.erro, agora, "Não deu para ler a sala agora") };
  }
  if (!salaLida.ok || !itensLidos.ok || !registrosLidos.ok || !linksLidos.ok) throw new Error("inalcançável");
  const resumo = salaLida.valor[0] ? lerSalaResumo(salaLida.valor[0]) : null;
  if (!resumo) return { ok: true, sala: null, lidoEmHora: formatarHora(agora) };

  const itens: ItemSala[] = [];
  for (const { id: itemId, tipo, texto, resolvido } of itensLidos.valor) {
    if (typeof itemId !== "number" || typeof texto !== "string" || !TIPOS_ITEM.includes(tipo as TipoItem)) continue;
    itens.push({ id: itemId, tipo: tipo as TipoItem, texto, resolvido: resolvido === true });
  }
  const registros: RegistroSala[] = [];
  for (const { id: regId, tipo, texto, origem, created_at } of registrosLidos.valor) {
    const data = lerDataDoBanco(created_at);
    if (typeof regId !== "number" || typeof texto !== "string" || !TIPOS_REGISTRO.includes(tipo as TipoRegistro) || !data) continue;
    registros.push({ id: regId, tipo: tipo as TipoRegistro, texto, origem: typeof origem === "string" ? origem : "", quando: formatarDataHora(data), dia: formatarDiaMes(data) });
  }
  const links: LinkSala[] = [];
  for (const { id: linkId, titulo, url, tipo } of linksLidos.valor) {
    if (typeof linkId !== "number" || typeof titulo !== "string" || typeof url !== "string" || !/^https?:\/\//i.test(url)) continue;
    links.push({ id: linkId, titulo, url, tipo: TIPOS_LINK.includes(tipo as TipoLink) ? (tipo as TipoLink) : "outro" });
  }
  return { ok: true, sala: { ...resumo, itens, registros, links }, lidoEmHora: formatarHora(agora) };
}
