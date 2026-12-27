"use client";

import { IconRefresh, IconWifiOff } from "@tabler/icons-react";
import { useSemInternet } from "@/components/comum/use-sem-internet";

export interface LeituraDaTela {
  /** Hora da leitura que está na tela ("08:07"). */
  hora?: string;
  /** Há uma leitura pedida e ainda sem resposta. */
  esperando?: boolean;
  /** Lê o banco de novo. Sem ela, não há botão. */
  aoAtualizar?: () => void;
}

/**
 * O lado direito da faixa do topo: "Lido às 08:07" e o botão que lê o banco de
 * novo. Quando falta internet, o aviso ocupa o lugar do botão.
 *
 * A tela fica como estava, com a última leitura. O que for pedido enquanto isso
 * (outra página, sair) espera e é refeito pelo Next quando a conexão volta: ver
 * `useOffline` em next.config.ts.
 */
export function Leitura({ hora, esperando = false, aoAtualizar }: LeituraDaTela) {
  const semInternet = useSemInternet(esperando);
  return (
    <div className="leitura">
      {hora && (
        <span className="lido">
          Lido às <b data-lido-em>{hora}</b>
        </span>
      )}
      {aoAtualizar && !semInternet && (
        <button type="button" className={esperando ? "botao girando" : "botao"} aria-label="Atualizar" aria-busy={esperando || undefined} onClick={esperando ? undefined : aoAtualizar}>
          <IconRefresh className="ico" aria-hidden="true" />
          <span className="txt">Atualizar</span>
        </button>
      )}
      <span role="status" className="sem-internet">
        {semInternet && (
          <>
            <IconWifiOff className="ico" aria-hidden="true" />
            Sem internet
          </>
        )}
      </span>
    </div>
  );
}
