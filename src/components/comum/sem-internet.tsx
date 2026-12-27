"use client";

import { IconWifiOff } from "@tabler/icons-react";
import { useOffline } from "next/offline";

/**
 * Aviso de que a internet caiu, na faixa do topo.
 *
 * A tela fica como estava, com a última leitura. O que for pedido enquanto
 * isso (leitura nova, outra página, sair) espera e é refeito pelo Next quando
 * a conexão volta: ver `useOffline` em next.config.ts.
 */
export function SemInternet() {
  const semInternet = useOffline();
  return (
    <span role="status" className="sem-internet">
      {semInternet && (
        <>
          <IconWifiOff className="ico" aria-hidden="true" />
          Sem internet
        </>
      )}
    </span>
  );
}
