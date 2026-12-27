"use client";

import { IconAlertTriangle } from "@tabler/icons-react";
import { Carregando } from "@/components/comum/carregando";
import { useNovaTentativa } from "@/components/comum/use-nova-tentativa";
import { fontes } from "./fontes";
import "./globals.css";

/**
 * Último recurso, para um erro fora do alcance das telas de erro de cada
 * página: por exemplo, a conexão que cai no começo da resposta, antes de o Next
 * saber que página ela traz. Ocupa o documento inteiro, por isso monta o
 * próprio <html>. Sem este arquivo apareceria a tela padrão do Next, em inglês.
 */
export default function ErroGeral({ error, retry }: { error: unknown; retry: () => void }) {
  const { esperando } = useNovaTentativa(error, retry);
  return (
    <html lang="pt-BR" className={`${fontes} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <title>{esperando ? "Escritório Virtual · Evoluze" : "Erro · Escritório Virtual"}</title>
        <div className="ev-app">
          {esperando ? (
            <main className="espera">
              <Carregando />
            </main>
          ) : (
            <main className="falha">
              <IconAlertTriangle className="ico" aria-hidden="true" />
              <div role="alert">
                <h1>Não foi possível abrir o escritório</h1>
                <p>Recarregue a página. Se continuar, tente de novo em alguns minutos.</p>
              </div>
              <button type="button" className="botao-principal" onClick={() => window.location.reload()}>
                Recarregar
              </button>
            </main>
          )}
        </div>
      </body>
    </html>
  );
}
