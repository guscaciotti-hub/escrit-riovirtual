import { Suspense } from "react";
import type { Metadata } from "next";
import { TelaJames } from "@/components/james/tela-james";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { lerJames } from "@/server/dados";

export const metadata: Metadata = { title: "James" };

/** O James: a nota do negócio, os retratos e as promessas. Lê o banco a cada abertura. */
export default function PaginaJames() {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="james" />}>
      <TelaJames enviada={lerJames()} />
    </Suspense>
  );
}
