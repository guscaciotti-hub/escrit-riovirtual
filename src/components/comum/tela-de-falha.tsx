"use client";

import { IconAlertTriangle, IconCircleDashed } from "@tabler/icons-react";
import { Moldura, type Secao } from "@/components/moldura/moldura";
import type { FalhaGeral } from "@/lib/tipos";

/** Página inteira para quando nada pôde ser lido. Tenta de novo pelo botão e, sozinha, quando a tela reaparece depois de um tempo. */
export function TelaDeFalha({ secao, falha, atualizando, aoTentar }: { secao: Secao; falha: FalhaGeral; atualizando: boolean; aoTentar: () => void }) {
  return (
    <Moldura secao={secao} leitura={{ esperando: atualizando }}>
      <main className="falha">
        <IconAlertTriangle className="ico" aria-hidden="true" />
        <div role="alert">
          <h1>{falha.titulo}</h1>
          <ul>
            {falha.detalhes.map((linha) => (
              <li key={linha}>{linha}</li>
            ))}
          </ul>
          <p>
            Última tentativa às <b>{falha.tentadoEmHora}</b>.
          </p>
        </div>
        <button type="button" className="botao-principal" aria-busy={atualizando} onClick={atualizando ? undefined : aoTentar}>
          {atualizando && <IconCircleDashed className="ico gira-lento" aria-hidden="true" />}
          {atualizando ? "Lendo de novo…" : "Tentar de novo"}
        </button>
      </main>
    </Moldura>
  );
}
