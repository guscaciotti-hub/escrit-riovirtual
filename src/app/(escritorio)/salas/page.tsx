import { Suspense } from "react";
import type { Metadata } from "next";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { TelaSalas } from "@/components/salas/tela-salas";
import { lerSalas } from "@/server/dados";
import { exigirSessao } from "@/server/sessao";

export const metadata: Metadata = { title: "Salas" };

export default function PaginaSalas() {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="salas" />}>
      <SalasAoVivo />
    </Suspense>
  );
}

/** A leitura vai para a tela sem ser esperada, pelo mesmo motivo do Cérebro (ver ../page.tsx). */
async function SalasAoVivo() {
  await exigirSessao();
  return <TelaSalas enviada={lerSalas()} />;
}
