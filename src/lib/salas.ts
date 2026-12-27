/** Lista as salas gravadas no banco, para a página Salas. Só leitura. */
import { formatarHora } from "./formato.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";
import type { LeituraSalas, SalaResumo } from "./tipos.ts";

const ESTADOS = new Set(["aberta", "parcial", "fechada"]);

export async function listarSalas(acesso: AcessoBanco, agora: Date): Promise<LeituraSalas> {
  const lida = await lerLinhas(acesso, "cerebro_salas", {
    select: "id,nome,estado,canal",
    filtros: { arquivada: "is.false" },
    order: "ordem.asc,id.asc",
    limit: 200,
  });
  if (!lida.ok) {
    const chave = lida.erro.tipo === "chave-recusada";
    return {
      ok: false,
      falha: {
        tipo: chave ? "chave-recusada" : "sem-conexao",
        titulo: chave ? "O banco recusou a chave" : "Não deu para ler as salas agora",
        detalhes: [lida.erro.mensagem],
        tentadoEm: agora.toISOString(),
        tentadoEmHora: formatarHora(agora),
      },
    };
  }
  const salas: SalaResumo[] = [];
  for (const linha of lida.valor) {
    const { id, nome, estado, canal } = linha;
    if (typeof id !== "number" || typeof nome !== "string" || typeof estado !== "string" || !ESTADOS.has(estado)) continue;
    salas.push({ id, nome, estado: estado as SalaResumo["estado"], canal: typeof canal === "string" && canal ? canal : null });
  }
  return { ok: true, salas, lidoEm: agora.toISOString(), lidoEmHora: formatarHora(agora) };
}
