/**
 * O código que o servidor põe em todo erro dele, para achar o detalhe no
 * registro. Vazio quando o erro não veio do servidor: quase sempre é a
 * conexão, que caiu antes de a resposta chegar inteira.
 */
export function codigoDoErro(erro: unknown): string {
  return erro instanceof Error && "digest" in erro && typeof erro.digest === "string" ? erro.digest : "";
}
