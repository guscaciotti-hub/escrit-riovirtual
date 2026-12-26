import "server-only";

/**
 * Freio de tentativas de senha, guardado na memória do servidor.
 *
 * É um freio, não uma tranca: na hospedagem o servidor pode ter mais de uma
 * cópia rodando e cada uma conta por si, e a contagem zera quando a cópia
 * reinicia. A proteção de verdade contra adivinhação é a senha longa e o
 * custo de cada conferência (600 mil rodadas de PBKDF2).
 */

const JANELA_MS = 15 * 60_000;
const FALHAS_POR_ENDERECO = 5;
const JANELA_GERAL_MS = 60_000;
const CONFERENCIAS_POR_MINUTO = 20;
const MAXIMO_ENDERECOS = 5_000;

const falhas = new Map<string, number[]>();
let conferencias: number[] = [];

function recentes(marcas: number[], agora: number, janela: number): number[] {
  return marcas.filter((marca) => agora - marca < janela);
}

/** Motivo para recusar a tentativa antes de conferir a senha. null quando pode seguir. */
export function motivoParaEsperar(endereco: string, agora: number): string | null {
  const doEndereco = recentes(falhas.get(endereco) ?? [], agora, JANELA_MS);
  if (doEndereco.length >= FALHAS_POR_ENDERECO) return "Muitas tentativas. Aguarde 15 minutos e tente de novo.";
  conferencias = recentes(conferencias, agora, JANELA_GERAL_MS);
  if (conferencias.length >= CONFERENCIAS_POR_MINUTO) return "Muitas tentativas agora. Aguarde um minuto e tente de novo.";
  return null;
}

/** Anota que uma conferência de senha vai acontecer. */
export function anotarConferencia(agora: number): void {
  conferencias.push(agora);
}

export function anotarFalha(endereco: string, agora: number): void {
  if (falhas.size >= MAXIMO_ENDERECOS) {
    for (const [chave, marcas] of falhas) if (recentes(marcas, agora, JANELA_MS).length === 0) falhas.delete(chave);
    if (falhas.size >= MAXIMO_ENDERECOS) falhas.clear();
  }
  falhas.set(endereco, [...recentes(falhas.get(endereco) ?? [], agora, JANELA_MS), agora]);
}

export function limparFalhas(endereco: string): void {
  falhas.delete(endereco);
}
