"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useOffline } from "next/offline";

/** O servidor sempre responde antes disto: a leitura do banco, que é o mais demorado, para em 12 segundos (PRAZO_DA_LEITURA_MS em lib/cerebro.ts). */
export const SEM_RESPOSTA_MS = 15_000;

const ouvirAparelho = (avisar: () => void) => {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
};

/**
 * true enquanto a rede está caída. Quem sabe é o Next, que descobre quando um
 * pedido falha e fica conferindo se o site responde (`useOffline`), ou o próprio
 * aparelho, que diz quando está sem rede nenhuma. Os dois porque o Next dá a
 * rede como de volta se a conferência dele demora 200 ms, o que acontece até no
 * modo avião quando o aparelho está ocupado.
 */
export function useRedeCaida(): boolean {
  const semResposta = useOffline();
  const semRede = useSyncExternalStore(ouvirAparelho, () => !navigator.onLine, () => false);
  return semResposta || semRede;
}

/**
 * true quando a tela deve dizer que falta internet.
 *
 * No Wi-Fi ligado que não leva a lugar nenhum, a rede parece ir e voltar, ou
 * nem parece ter caído, e o aviso piscaria. Por isso, enquanto a tela espera uma
 * resposta, o aviso que apareceu fica até ela chegar, e aparece também quando a
 * espera passa do tempo em que o servidor sempre responde.
 *
 * @param esperando há uma leitura, uma página ou um envio ainda sem resposta
 */
export function useSemInternet(esperando: boolean): boolean {
  const caiu = useRedeCaida();
  const [faltou, setFaltou] = useState(false);
  if (faltou ? !esperando : esperando && caiu) setFaltou(esperando);
  useEffect(() => {
    if (!esperando) return;
    const relogio = setTimeout(() => setFaltou(true), SEM_RESPOSTA_MS);
    return () => clearTimeout(relogio);
  }, [esperando]);
  return caiu || faltou;
}
