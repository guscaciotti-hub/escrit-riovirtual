"use client";

import { IconRefresh } from "@tabler/icons-react";
import { useOffline } from "next/offline";

/**
 * "Lido às 08:07" e o botão que lê o banco de novo. Fica na faixa do topo.
 * Sem internet o botão sai e o aviso da moldura ocupa o lugar dele.
 */
export function Leitura({ hora, atualizando, aoAtualizar }: { hora: string; atualizando: boolean; aoAtualizar: () => void }) {
  const semInternet = useOffline();
  return (
    <>
      <span className="lido">
        Lido às <b data-lido-em>{hora}</b>
      </span>
      {!semInternet && (
        <button type="button" className={atualizando ? "botao girando" : "botao"} aria-label="Atualizar" aria-busy={atualizando || undefined} onClick={atualizando ? undefined : aoAtualizar}>
          <IconRefresh className="ico" aria-hidden="true" />
          <span className="txt">Atualizar</span>
        </button>
      )}
    </>
  );
}
