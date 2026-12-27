"use client";

import { IconRefresh } from "@tabler/icons-react";

/** "Lido às 08:07" e o botão que lê o banco de novo. Fica na faixa do topo. */
export function Leitura({ hora, atualizando, aoAtualizar }: { hora: string; atualizando: boolean; aoAtualizar: () => void }) {
  return (
    <>
      <span className="lido">
        Lido às <b data-lido-em>{hora}</b>
      </span>
      <button type="button" className={atualizando ? "botao girando" : "botao"} aria-label="Atualizar" aria-busy={atualizando || undefined} onClick={atualizando ? undefined : aoAtualizar}>
        <IconRefresh className="ico" aria-hidden="true" />
        <span className="txt">Atualizar</span>
      </button>
    </>
  );
}
