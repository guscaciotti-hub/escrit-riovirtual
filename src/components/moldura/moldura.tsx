import Link from "next/link";
import type { ReactNode } from "react";
import { BotaoSair } from "./botao-sair";
import { Leitura, type LeituraDaTela } from "./leitura";

const PAGINAS = [
  { secao: "cerebro", href: "/", nome: "Cérebro", menu: true },
  // as páginas /salas continuam existindo, só sem link no menu: o conteúdo delas aparece no painel de cada boneco
  { secao: "salas", href: "/salas", nome: "Salas", menu: false },
  { secao: "escritorio", href: "/escritorio", nome: "Escritório", menu: true },
  { secao: "james", href: "/james", nome: "James", menu: true },
] as const;

export type Secao = (typeof PAGINAS)[number]["secao"];

/**
 * Moldura das páginas protegidas: a faixa do topo (nome do sistema, as duas
 * páginas, a hora da leitura e o botão de sair) e, abaixo, a página.
 *
 * Não mostra dado nenhum e não confere a sessão: quem barra o acesso é o
 * proxy, e cada leitura do banco confere de novo antes de começar. Cada tela monta
 * a sua moldura, porque a hora da leitura só existe depois que o banco responde.
 *
 * @param cheia a página ocupa exatamente a janela e não rola (Cérebro)
 */
export function Moldura({ secao, leitura, cheia = false, children }: { secao?: Secao; leitura?: LeituraDaTela; cheia?: boolean; children: ReactNode }) {
  return (
    <div className={cheia ? "ev-app ev-cheia" : "ev-app"}>
      <header className="topo">
        <div className="marca">Escritório Virtual</div>
        <nav className="nav" aria-label="Páginas">
          {PAGINAS.filter((pagina) => pagina.menu).map((pagina) => (
            <Link key={pagina.href} href={pagina.href} aria-current={pagina.secao === secao ? "page" : undefined}>
              {pagina.nome}
            </Link>
          ))}
        </nav>
        <Leitura {...leitura} />
        <BotaoSair />
      </header>
      {children}
    </div>
  );
}
