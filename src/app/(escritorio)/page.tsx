import { Suspense } from "react";
import type { Metadata } from "next";
import { TelaCerebro } from "@/components/cerebro/tela-cerebro";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { lerCerebro } from "@/server/dados";

export const metadata: Metadata = { title: "Cérebro" };

/**
 * Lê o banco a cada abertura. Nada é guardado de uma visita para a outra.
 *
 * `lerCerebro` confere a sessão antes de ler. A leitura vai para a tela sem ser
 * esperada (sem `await`, e sem uma função assíncrona no caminho): a peça que
 * mostra a leitura chega ao navegador junto com o começo da página. Se a
 * conexão cair dali em diante, só a leitura se perde, e a tela sabe o que fazer
 * (ver components/comum/use-leitura.ts). Esperada aqui, a queda derrubaria a
 * página inteira.
 */
export default function PaginaCerebro() {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="cerebro" cheia />}>
      <TelaCerebro enviada={lerCerebro()} />
    </Suspense>
  );
}
