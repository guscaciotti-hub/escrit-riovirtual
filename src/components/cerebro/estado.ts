import type { RetratoArea, RetratoTabela } from "@/lib/tipos";
import { formatarInteiro } from "@/lib/formato";
import { plural } from "@/components/comum/classes";

/**
 * Quando a tela tem as duas colunas (rede e painel lado a lado): computador,
 * tablet deitado e celular deitado. Fora disso o painel sobe como folha.
 * As mesmas condições estão em estilos/cerebro.css.
 */
export const TELA_LARGA = "(min-width: 1024px), (min-width: 640px) and (max-height: 480px)";

/** O que a linha de uma tabela mostra no painel. */
export type EstadoLinha = "erro" | "lendo" | "errodata" | "vazia" | "semdata" | "vivo" | "parado";

export function estadoDaLinha(t: RetratoTabela): EstadoLinha {
  if (t.erro) return "erro";
  if (t.dataPendente) return "lendo";
  if (t.erroData) return "errodata";
  if (t.total === 0) return "vazia";
  if (!t.temData || !t.ultimaData) return "semdata";
  return t.vivo ? "vivo" : "parado";
}

export type EstadoPonta = "vivo" | "parado" | "erro";

/** Como a tabela aparece na rede: ponta cheia (viva), vazada (parada) ou com contorno de alerta (não lida). */
export function estadoDaPonta(t: RetratoTabela): EstadoPonta {
  if (t.erro) return "erro";
  return t.vivo ? "vivo" : "parado";
}

/** Quantas tabelas lidas da área estão sem a data, porque ela ainda não chegou ou falhou. Podem estar vivas ou não. */
export function datasQueFaltam(a: RetratoArea): number {
  return a.tabelas.filter((t) => t.dataPendente || t.erroData).length;
}

/** Frase que o leitor de tela diz no lugar do desenho de uma área. */
export function areaFalada(a: RetratoArea): string {
  if (a.total === null) return `${a.nome}: nenhuma tabela pôde ser lida`;
  const total = `${a.aproximado ? "aproximadamente " : ""}${formatarInteiro(a.total)} ${a.total === 1 ? "registro" : "registros"}`;
  const vivas = `${a.vivas} de ${plural(a.tabelas.length, "tabela viva", "tabelas vivas")}`;
  const semData = datasQueFaltam(a);
  const datas = semData > 0 ? `, ${plural(semData, "data não lida", "datas não lidas")}` : "";
  const falhas = a.comErro > 0 ? `, ${plural(a.comErro, "tabela não lida", "tabelas não lidas")}` : "";
  return `${a.nome}: ${total}, ${vivas}${datas}${falhas}`;
}
