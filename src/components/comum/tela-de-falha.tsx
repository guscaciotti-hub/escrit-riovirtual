"use client";

import { IconAlertTriangle } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import type { FalhaGeral } from "@/lib/tipos";

/** Tela inteira para quando nada pôde ser lido. */
export function TelaDeFalha({ falha }: { falha: FalhaGeral }) {
  const router = useRouter();
  return (
    <main className="falha">
      <IconAlertTriangle className="ico" aria-hidden="true" />
      <div role="alert">
        <h1>{falha.titulo}</h1>
        <ul>
          {falha.detalhes.map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ul>
      </div>
      <button type="button" className="botao-principal" onClick={() => router.refresh()}>
        Tentar de novo
      </button>
    </main>
  );
}
