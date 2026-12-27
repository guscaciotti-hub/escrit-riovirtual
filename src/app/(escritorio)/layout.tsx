/**
 * Tempo máximo, em segundos, para a hospedagem manter um pedido destas páginas
 * aberto. A leitura do banco termina bem antes (ver PRAZO_DA_LEITURA_MS em
 * lib/cerebro.ts); a folga evita que a página seja cortada no meio.
 */
export const maxDuration = 30;

/**
 * Páginas protegidas (Cérebro e Salas).
 *
 * Este arquivo não mostra dado nenhum e não confere a sessão: quem barra o
 * acesso é o proxy, e cada leitura do banco confere de novo antes de começar. A
 * faixa do topo é montada por cada tela (components/moldura), porque leva a
 * hora da leitura, que só existe depois que o banco responde.
 */
export default function PaginasDoEscritorio({ children }: LayoutProps<"/">) {
  return children;
}
