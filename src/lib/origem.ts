/**
 * Como um registro acha o seu dono: os chats gravam em cerebro_registros com
 * origem = o título do chat, e cada participante lista, na coluna origem, os
 * nomes pelos quais responde (vários, separados por vírgula). A comparação
 * ignora maiúsculas, acentos e espaços nas pontas: "RADAR" e "Radar" são o
 * mesmo, "SEQUENCIA 2.0" e "Sequência 2.0" também.
 */
export function normalizarOrigem(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Os nomes da coluna origem de um participante, já normalizados. */
export function separarOrigens(origem: unknown): string[] {
  return typeof origem === "string" ? [...new Set(origem.split(",").map(normalizarOrigem).filter(Boolean))] : [];
}

/** Os nomes da coluna origem como estão escritos, para mostrar. */
export function origensEscritas(origem: unknown): string[] {
  return typeof origem === "string" ? origem.split(",").map((o) => o.trim()).filter(Boolean) : [];
}

/** A coluna origem com mais um nome no fim, sem repetir um que já responde pelo mesmo nome. */
export function acrescentarOrigem(origem: string | null, nome: string): string {
  const atuais = origensEscritas(origem);
  const limpo = nome.trim();
  if (!limpo || separarOrigens(origem).includes(normalizarOrigem(limpo))) return atuais.join(",");
  return [...atuais, limpo].join(",");
}

/** Os blocos que a coluna bloco de cerebro_registros aceita. */
export const BLOCOS_DE_REGISTRO = ["Evoluze", "Incubadora", "Marca pessoal", "Estudos", "Pessoal", "Direção"] as const;
