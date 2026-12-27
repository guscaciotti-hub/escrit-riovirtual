"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { SEM_RESPOSTA_MS } from "./use-sem-internet";

/**
 * Cuida da página que a conexão cortou enquanto abria. Não mostra nada.
 *
 * O navegador não avisa quando isso acontece: para ele a página segue
 * carregando para sempre, e "Lendo o banco…" ficaria na tela sem fim. Aqui, se
 * ela ainda está carregando depois do tempo em que o servidor sempre termina,
 * ou se a internet caiu e voltou no meio, o conteúdo é pedido de novo.
 */
export function AberturaCortada() {
  const router = useRouter();
  const semInternet = useOffline();
  const caiu = useRef(false);
  useEffect(() => {
    if (document.readyState !== "loading") return;
    if (semInternet) {
      caiu.current = true;
      return;
    }
    const relogio = setTimeout(
      () => {
        if (document.readyState === "loading") router.refresh();
      },
      caiu.current ? 0 : SEM_RESPOSTA_MS,
    );
    return () => clearTimeout(relogio);
  }, [router, semInternet]);
  return null;
}
