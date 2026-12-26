import { Suspense } from "react";
import type { Metadata } from "next";
import { Cerebro } from "@/components/cerebro/cerebro";
import { Carregando } from "@/components/comum/carregando";
import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { lerCerebro } from "@/server/dados";
import { exigirSessao } from "@/server/sessao";

export const metadata: Metadata = { title: "Cérebro" };

export default function PaginaCerebro() {
  return (
    <Suspense fallback={<Carregando />}>
      <CerebroAoVivo />
    </Suspense>
  );
}

/** Lê o banco a cada abertura. Nada aqui é guardado de uma visita para a outra. */
async function CerebroAoVivo() {
  await exigirSessao();
  const leitura = await lerCerebro();
  if (!leitura.ok) return <TelaDeFalha falha={leitura.falha} />;
  return <Cerebro retrato={leitura.retrato} datasTardias={leitura.datasTardias} />;
}
