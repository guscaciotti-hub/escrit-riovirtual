"use client";

import { IconCircleDashed } from "@tabler/icons-react";
import { useOffline } from "next/offline";

/** Espera neutra. Não mostra nenhum dado: este trecho faz parte da casca pública da página. */
export function Carregando({ rotulo = "Lendo o banco" }: { rotulo?: string }) {
  const semInternet = useOffline();
  return (
    <div role="status" aria-live="polite" className="espera">
      <IconCircleDashed className="ico gira-lento" aria-hidden="true" />
      {semInternet ? "Esperando a internet voltar" : rotulo}…
    </div>
  );
}
