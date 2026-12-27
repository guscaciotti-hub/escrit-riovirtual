import "server-only";

/**
 * Freio de tentativas de senha, guardado na memória do servidor.
 *
 * É um freio, não uma tranca: na hospedagem o servidor pode ter mais de uma
 * cópia rodando e cada uma conta por si, e a contagem zera quando a cópia
 * reinicia. A proteção de verdade contra adivinhação é a senha longa e o
 * custo de cada conferência (600 mil rodadas de PBKDF2).
 *
 * Cada tentativa cai em uma de duas contas:
 *
 * - Navegador desconhecido: conta pelo endereço de quem pede (5 senhas
 *   erradas em 15 minutos e aquele endereço espera) e também num teto geral
 *   de 20 conferências por minuto, somando todos os desconhecidos. O teto
 *   segura adivinhação espalhada por muitos endereços.
 * - Aparelho conhecido (navegador onde a senha certa já entrou e que traz a
 *   marca assinada): conta só pela própria marca, 5 erradas em 15 minutos.
 *   Não passa pelo teto geral nem pela conta do endereço. Sem isso, alguém de
 *   fora poderia manter o teto cheio, ou gastar as tentativas de um endereço
 *   compartilhado, e deixar o dono do lado de fora.
 */

const JANELA_MS = 15 * 60_000;
const ERRADAS_POR_CONTA = 5;
const JANELA_GERAL_MS = 60_000;
const CONFERENCIAS_POR_MINUTO = 20;
const MAXIMO_DE_CONTAS = 5_000;

const ESPERA_DA_CONTA = "Muitas tentativas. Aguarde 15 minutos e tente de novo.";
const ESPERA_GERAL = "Muitas tentativas agora. Aguarde um minuto e tente de novo.";

/** Tentativas ainda não confirmadas como certas, por conta. */
const erradas = new Map<string, number[]>();
/** Conferências de navegadores desconhecidos no último minuto. */
let conferencias: number[] = [];

function recentes(marcas: number[], agora: number, janela: number): number[] {
  return marcas.filter((marca) => agora - marca < janela);
}

/** A conta em que a tentativa é cobrada: a marca do aparelho, quando há, ou o endereço. */
function contaDe(endereco: string, aparelho: string | null): string {
  return aparelho === null ? `endereco:${endereco}` : `aparelho:${aparelho}`;
}

/**
 * Pede a vez para conferir uma senha. Devolve o motivo para esperar, ou null
 * quando a conferência pode seguir.
 *
 * Confere os limites e já reserva a tentativa na mesma passada, sem nenhuma
 * espera no meio: pedidos simultâneos não passam juntos pelo limite. A
 * tentativa entra na conta como errada; `anotarAcerto` desfaz quando a senha
 * confere. Pedido recusado aqui não gasta nada.
 */
export function pedirVez(endereco: string, aparelho: string | null, agora: number): string | null {
  const conta = contaDe(endereco, aparelho);
  const daConta = recentes(erradas.get(conta) ?? [], agora, JANELA_MS);
  if (daConta.length >= ERRADAS_POR_CONTA) return ESPERA_DA_CONTA;

  if (aparelho === null) {
    conferencias = recentes(conferencias, agora, JANELA_GERAL_MS);
    if (conferencias.length >= CONFERENCIAS_POR_MINUTO) return ESPERA_GERAL;
    conferencias.push(agora);
  }

  if (!erradas.has(conta) && erradas.size >= MAXIMO_DE_CONTAS) {
    for (const [chave, marcas] of erradas) if (recentes(marcas, agora, JANELA_MS).length === 0) erradas.delete(chave);
    if (erradas.size >= MAXIMO_DE_CONTAS) erradas.clear();
  }
  erradas.set(conta, [...daConta, agora]);
  return null;
}

/** A senha conferiu: a conta que pagou a tentativa volta a zero. */
export function anotarAcerto(endereco: string, aparelho: string | null): void {
  erradas.delete(contaDe(endereco, aparelho));
}
