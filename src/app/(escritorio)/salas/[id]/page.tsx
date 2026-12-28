import { Suspense } from "react";
import type { Metadata } from "next";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { TelaSala } from "@/components/salas/tela-sala";
import { lerSala } from "@/server/dados";

export const metadata: Metadata = { title: "Sala" };

/** Uma sala, com link próprio. Lê o banco a cada abertura; `lerSala` confere a sessão antes de ler (ver ../../page.tsx). */
export default function PaginaSala({ params }: PageProps<"/salas/[id]">) {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="salas" />}>
      <TelaSala enviada={lerSala(params)} />
    </Suspense>
  );
}
