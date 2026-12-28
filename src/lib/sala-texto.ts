/** Textos montados a partir de uma sala: a linha de resumo do topo e o resumo para levar à Direção. */
import type { ItemSala, SalaCompleta, TipoRegistro } from "./tipos.ts";

export const NOME_TIPO_REGISTRO: Record<TipoRegistro, string> = {
  decisao: "decisão",
  achado: "achado",
  pendencia: "pendência",
  resultado: "resultado",
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Itens que faltam decidir e ainda não foram resolvidos. */
export function pendencias(itens: ItemSala[]): ItemSala[] {
  return itens.filter((i) => i.tipo === "falta" && !i.resolvido);
}

/** "Sala parcial · 3 decididos · 2 pendências · último registro em 27/12". */
export function linhaDeResumo(sala: SalaCompleta): string {
  const decididos = sala.itens.filter((i) => i.tipo === "definido").length;
  const partes = [`Sala ${sala.estado}`, plural(decididos, "decidido", "decididos"), plural(pendencias(sala.itens).length, "pendência", "pendências")];
  partes.push(sala.registros[0] ? `último registro em ${sala.registros[0].dia}` : "nenhum registro ainda");
  return partes.join(" · ");
}

/** O resumo que o botão "Levar para a Direção" copia: estado, decidido, pendências e últimos registros. */
export function resumoParaDirecao(sala: SalaCompleta, endereco: string | null, ultimos = 5): string {
  const lista = (itens: ItemSala[]) => (itens.length ? itens.map((i) => `- ${i.texto}`).join("\n") : "- (nada)");
  const linhas = [
    `SALA: ${sala.nome}`,
    `Estado: ${sala.estado}`,
    linhaDeResumo(sala),
    "",
    "JÁ DECIDIDO",
    lista(sala.itens.filter((i) => i.tipo === "definido")),
    "",
    `FALTA DECIDIR (${pendencias(sala.itens).length})`,
    lista(pendencias(sala.itens)),
  ];
  const existe = sala.itens.filter((i) => i.tipo === "dentro");
  if (existe.length) linhas.push("", "O QUE EXISTE", lista(existe));
  linhas.push("", "ÚLTIMOS REGISTROS");
  const registros = sala.registros.slice(0, ultimos);
  linhas.push(registros.length ? registros.map((r) => `- ${r.dia} · ${NOME_TIPO_REGISTRO[r.tipo]}: ${r.texto}`).join("\n") : "- (nenhum)");
  if (endereco) linhas.push("", `Sala no escritório: ${endereco}`);
  return linhas.join("\n");
}
