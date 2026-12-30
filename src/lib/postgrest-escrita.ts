/**
 * Escrita no banco pela API do Supabase (PostgREST).
 *
 * Só grava nas tabelas do escritório, e só nas colunas listadas abaixo.
 * Qualquer outra tabela ou coluna é recusada antes de sair qualquer pedido:
 * as tabelas do painel continuam só para leitura (ver postgrest.ts).
 *
 * Alterar e apagar sempre miram um registro só, pelo id.
 */
import { cabecalhosDaChave } from "./chave-supabase.ts";
import type { AcessoBanco } from "./postgrest.ts";

/** O que cada tabela aceita: colunas que podem ser gravadas e operações permitidas. */
const PERMISSOES = {
  cerebro_itens: { colunas: ["sala_id", "tipo", "texto", "ordem", "resolvido", "updated_at"], inserir: true, alterar: true, apagar: true },
  cerebro_registros: { colunas: ["sala_id", "origem", "tipo", "texto", "bloco"], inserir: true, alterar: false, apagar: false },
  cerebro_salas: { colunas: ["estado", "etapa", "updated_at"], inserir: false, alterar: true, apagar: false },
  cerebro_links: { colunas: ["sala_id", "titulo", "url", "tipo", "ordem"], inserir: true, alterar: false, apagar: true },
  cerebro_participantes: {
    colunas: ["nome", "sala", "mesa", "bloco_id", "ordem", "etapa", "status", "desempenho", "motivo_desempenho", "url_chat", "origem", "salas_convidado", "arquivado", "atualizado_em"],
    inserir: true,
    alterar: true,
    apagar: true,
  },
  // o site só grava o link da conversa com o James; retratos e promessas são do próprio James
  // metas: a tela só muda valor, subida, teto e se está ativa
  cerebro_metas: { colunas: ["valor_meta", "subida_mensal", "teto", "ativa"], inserir: false, alterar: true, apagar: false },
  cerebro_reunioes: { colunas: ["pauta", "participantes", "transcricao", "consideracoes", "conclusao", "status", "custo_usd"], inserir: true, alterar: true, apagar: false },
  cerebro_james_config: { colunas: ["link_conversa", "atualizado_em"], inserir: true, alterar: true, apagar: false },
} as const;

/** Tabelas do escritório cuja chave é o id (uuid) de um cliente: gravam e apagam só pela chave. */
const POR_CLIENTE = {
  cerebro_cadeiras_clientes: ["cliente_id", "posicao", "atualizado_em"],
  cerebro_logos_clientes: ["cliente_id", "logo_url", "atualizado_em"],
  cerebro_marcacoes_clientes: ["cliente_id", "cor", "motivo", "atualizado_em"],
} as const;
export type TabelaPorCliente = keyof typeof POR_CLIENTE;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigirClientes(tabela: TabelaPorCliente, linhas: Record<string, unknown>[]): void {
  const aceitas: readonly string[] | undefined = POR_CLIENTE[tabela];
  if (!aceitas) throw new Error("Operação não permitida nesta tabela.");
  for (const linha of linhas) {
    if (typeof linha.cliente_id !== "string" || !UUID.test(linha.cliente_id)) throw new Error("Cliente inválido.");
    for (const coluna of Object.keys(linha)) if (!aceitas.includes(coluna)) throw new Error("Coluna não permitida nesta tabela.");
  }
}

export type TabelaGravavel = keyof typeof PERMISSOES;
type Operacao = "inserir" | "alterar" | "apagar";

export type Escrita = { ok: true } | { ok: false; mensagem: string };

const TEMPO_MS = 8_000;

function exigirPermissao(tabela: TabelaGravavel, operacao: Operacao, campos: Record<string, unknown> = {}): void {
  const regra = PERMISSOES[tabela];
  if (!regra || !regra[operacao]) throw new Error("Operação não permitida nesta tabela.");
  const aceitas: readonly string[] = regra.colunas;
  for (const coluna of Object.keys(campos)) {
    if (!aceitas.includes(coluna)) throw new Error("Coluna não permitida nesta tabela.");
  }
}

function exigirId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Id inválido.");
}

async function enviar(
  acesso: AcessoBanco,
  metodo: "POST" | "PATCH" | "DELETE",
  tabela: TabelaGravavel | TabelaPorCliente,
  filtroId: number | null,
  corpo: unknown,
  devolver = false,
  extra: { filtros?: Record<string, string>; mesclar?: string } = {},
): Promise<Escrita & { id?: number }> {
  const endereco = new URL(`/rest/v1/${tabela}`, acesso.url);
  if (filtroId !== null) endereco.searchParams.set("id", `eq.${filtroId}`);
  for (const [k, v] of Object.entries(extra.filtros ?? {})) endereco.searchParams.set(k, v);
  if (extra.mesclar) endereco.searchParams.set("on_conflict", extra.mesclar);
  if (devolver) endereco.searchParams.set("select", "id");
  const cabecalhos: Record<string, string> = { ...cabecalhosDaChave(acesso.chave), Prefer: (devolver ? "return=representation" : "return=minimal") + (extra.mesclar ? ",resolution=merge-duplicates" : "") };
  if (corpo !== undefined) cabecalhos["Content-Type"] = "application/json";
  let resposta: Response;
  try {
    resposta = await (acesso.buscar ?? fetch)(endereco, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TEMPO_MS),
    });
  } catch (erro) {
    if (typeof erro === "object" && erro !== null && "digest" in erro) throw erro;
    const nome = erro instanceof Error ? erro.name : "";
    return { ok: false, mensagem: nome === "TimeoutError" || nome === "AbortError" ? "O banco demorou demais para responder." : "Não foi possível falar com o banco." };
  }
  if (resposta.ok && devolver) {
    const linhas: unknown = await resposta.json().catch(() => null);
    const id = Array.isArray(linhas) ? (linhas[0] as { id?: unknown } | undefined)?.id : undefined;
    return typeof id === "number" ? { ok: true, id } : { ok: false, mensagem: "O banco deu uma resposta inesperada." };
  }
  if (resposta.ok) return { ok: true };
  if (resposta.status === 401 || resposta.status === 403) return { ok: false, mensagem: "O banco recusou a chave configurada." };
  if (resposta.status === 409 || resposta.status === 400) return { ok: false, mensagem: "O banco não aceitou esse valor." };
  return { ok: false, mensagem: "O banco deu uma resposta inesperada." };
}

/** Insere uma linha. */
export function inserir(acesso: AcessoBanco, tabela: TabelaGravavel, linha: Record<string, unknown>): Promise<Escrita> {
  exigirPermissao(tabela, "inserir", linha);
  return enviar(acesso, "POST", tabela, null, linha);
}

/** Insere uma linha e devolve o id dela. */
export async function inserirComId(acesso: AcessoBanco, tabela: TabelaGravavel, linha: Record<string, unknown>): Promise<{ ok: true; id: number } | { ok: false; mensagem: string }> {
  exigirPermissao(tabela, "inserir", linha);
  const r = await enviar(acesso, "POST", tabela, null, linha, true);
  return r.ok && typeof r.id === "number" ? { ok: true, id: r.id } : { ok: false, mensagem: r.ok ? "O banco deu uma resposta inesperada." : r.mensagem };
}

/** Altera um registro, pelo id. */
export function alterar(acesso: AcessoBanco, tabela: TabelaGravavel, id: number, campos: Record<string, unknown>): Promise<Escrita> {
  exigirPermissao(tabela, "alterar", campos);
  exigirId(id);
  if (Object.keys(campos).length === 0) throw new Error("Nada para alterar.");
  return enviar(acesso, "PATCH", tabela, id, campos);
}

/** Apaga um registro, pelo id. */
export function apagar(acesso: AcessoBanco, tabela: TabelaGravavel, id: number): Promise<Escrita> {
  exigirPermissao(tabela, "apagar");
  exigirId(id);
  return enviar(acesso, "DELETE", tabela, id, undefined);
}

/** Grava linhas de uma tabela por cliente: a que já existe para o cliente é substituída. */
export function gravarPorCliente(acesso: AcessoBanco, tabela: TabelaPorCliente, linhas: Record<string, unknown>[]): Promise<Escrita> {
  exigirClientes(tabela, linhas);
  if (!linhas.length) throw new Error("Nada para gravar.");
  return enviar(acesso, "POST", tabela, null, linhas, false, { mesclar: "cliente_id" });
}

/** Apaga as linhas destes clientes numa tabela por cliente. */
export function apagarPorCliente(acesso: AcessoBanco, tabela: TabelaPorCliente, ids: string[]): Promise<Escrita> {
  exigirClientes(tabela, ids.map((cliente_id) => ({ cliente_id })));
  if (!ids.length) throw new Error("Nada para apagar.");
  return enviar(acesso, "DELETE", tabela, null, undefined, false, { filtros: { cliente_id: `in.(${ids.join(",")})` } });
}
