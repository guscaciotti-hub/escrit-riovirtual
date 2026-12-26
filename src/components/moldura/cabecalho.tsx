"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sair } from "@/app/entrar/acoes";

const PAGINAS = [
  { href: "/", nome: "Cérebro" },
  { href: "/salas", nome: "Salas" },
] as const;

/** Faixa do topo: nome do sistema, as duas páginas e o botão de sair. */
export function Cabecalho() {
  const caminho = usePathname();

  async function aoSair() {
    try {
      await sair();
    } finally {
      // Recarga completa: joga fora tudo o que estava na memória do navegador.
      window.location.replace("/entrar");
    }
  }

  return (
    <header className="flex items-center gap-4 border-b border-linha px-4 py-3">
      <span className="font-display font-semibold tracking-tight">Escritório Virtual</span>
      <nav aria-label="Páginas" className="flex gap-3">
        {PAGINAS.map((pagina) => (
          <Link key={pagina.href} href={pagina.href} aria-current={caminho === pagina.href ? "page" : undefined} className="aria-[current=page]:text-ciano">
            {pagina.nome}
          </Link>
        ))}
      </nav>
      <form action={aoSair} className="ml-auto">
        <button type="submit" className="text-tinta-suave">Sair</button>
      </form>
    </header>
  );
}
