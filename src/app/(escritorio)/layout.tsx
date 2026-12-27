/**
 * Páginas protegidas (Cérebro e Salas).
 *
 * Este arquivo não mostra dado nenhum e não confere a sessão: quem barra o
 * acesso é o proxy, e cada página confere de novo antes de ler o banco. A
 * faixa do topo é montada por cada tela (components/moldura), porque leva a
 * hora da leitura, que só existe depois que o banco responde.
 */
export default function PaginasDoEscritorio({ children }: LayoutProps<"/">) {
  return children;
}
