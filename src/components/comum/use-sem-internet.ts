"use client";

import { useEffect, useState } from "react";
import { useOffline } from "next/offline";

/** O servidor sempre responde antes disto: a leitura do banco, que é o mais demorado, para em 12 segundos (PRAZO_DA_LEITURA_MS em lib/cerebro.ts). */
export const SEM_RESPOSTA_MS = 15_000;

/**
 * true quando falta internet.
 *
 * O Next avisa a queda (`useOffline`), mas dá a conexão como de volta assim que
 * uma conferência dele demora 200 ms. No Wi-Fi ligado que não leva a lugar
 * nenhum, o aviso piscava ou nem aparecia. Por isso, enquanto a tela espera uma
 * resposta, o aviso que apareceu fica até ela chegar, e aparece também quando a
 * espera passa do tempo em que o servidor sempre responde.
 *
 * @param esperando há uma leitura, uma página ou um envio ainda sem resposta
 */
export function useSemInternet(esperando: boolean): boolean {
  const caiu = useOffline();
  const [faltou, setFaltou] = useState(false);
  if (faltou ? !esperando : esperando && caiu) setFaltou(esperando);
  useEffect(() => {
    if (!esperando) return;
    const relogio = setTimeout(() => setFaltou(true), SEM_RESPOSTA_MS);
    return () => clearTimeout(relogio);
  }, [esperando]);
  return caiu || faltou;
}
