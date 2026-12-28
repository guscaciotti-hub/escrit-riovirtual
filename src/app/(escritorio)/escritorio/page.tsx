import { Suspense } from "react";
import type { Metadata } from "next";
import { TelaEscritorio } from "@/components/escritorio/tela-escritorio";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { lerEscritorio } from "@/server/dados";

export const metadata: Metadata = { title: "Escritório" };

/** O escritório em pixel art. Lê o banco a cada abertura, como as outras páginas (ver ../page.tsx). */
export default function PaginaEscritorio() {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="escritorio" />}>
      <TelaEscritorio enviada={lerEscritorio()} />
    </Suspense>
  );
}
