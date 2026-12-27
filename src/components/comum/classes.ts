/** Junta nomes de classe, ignorando os que vierem falsos. */
export const cx = (...partes: (string | false | null | undefined)[]): string => partes.filter(Boolean).join(" ");

/** "1 tabela", "3 tabelas". */
export const plural = (n: number, um: string, varios: string): string => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
