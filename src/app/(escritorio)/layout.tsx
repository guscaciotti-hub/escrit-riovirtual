import { Cabecalho } from "@/components/moldura/cabecalho";

/**
 * Moldura das páginas protegidas. Não mostra dado nenhum e não confere a
 * sessão: quem barra o acesso é o proxy, e cada página confere de novo
 * antes de ler o banco.
 */
export default function MolduraDoEscritorio({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Cabecalho />
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
