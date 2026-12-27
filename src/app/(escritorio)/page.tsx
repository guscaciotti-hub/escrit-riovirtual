import { Suspense } from "react";
import type { Metadata } from "next";
import { TelaCerebro } from "@/components/cerebro/tela-cerebro";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { lerCerebro } from "@/server/dados";
import { exigirSessao } from "@/server/sessao";

export const metadata: Metadata = { title: "Cérebro" };

export default function PaginaCerebro() {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="cerebro" cheia />}>
      <CerebroAoVivo />
    </Suspense>
  );
}

/**
 * Lê o banco a cada abertura. Nada aqui é guardado de uma visita para a outra.
 *
 * A leitura vai para a tela sem ser esperada (sem `await`). Assim, se a conexão
 * cair no meio, só a leitura se perde, e a tela sabe o que fazer (ver
 * components/comum/use-leitura.ts). Esperada aqui, a queda derrubaria a página inteira.
 */
async function CerebroAoVivo() {
  await exigirSessao();
  return <TelaCerebro enviada={lerCerebro()} />;
}
