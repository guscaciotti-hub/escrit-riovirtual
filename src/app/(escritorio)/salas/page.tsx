import { Suspense } from "react";
import type { Metadata } from "next";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { TelaSalas } from "@/components/salas/tela-salas";
import { lerSalas } from "@/server/dados";

export const metadata: Metadata = { title: "Salas" };

/** Lê o banco a cada abertura. `lerSalas` confere a sessão antes de ler e vai para a tela sem ser esperada, pelo mesmo motivo do Cérebro (ver ../page.tsx). */
export default function PaginaSalas() {
  return (
    <Suspense fallback={<EsperaDaLeitura secao="salas" />}>
      <TelaSalas enviada={lerSalas()} />
    </Suspense>
  );
}
