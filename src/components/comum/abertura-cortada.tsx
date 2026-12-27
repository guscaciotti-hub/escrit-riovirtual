"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { SEM_RESPOSTA_MS, useRedeCaida } from "./use-sem-internet";

/**
 * Cuida da página que a conexão cortou enquanto abria. Não mostra nada.
 *
 * O navegador não avisa quando isso acontece: para ele a página segue
 * carregando para sempre, e "Lendo o banco…" ficaria na tela sem fim. Aqui, se
 * ela ainda está carregando depois do tempo em que o servidor sempre termina,
 * ou se a internet caiu e voltou no meio, o conteúdo é pedido de novo. Uma vez
 * só: dali em diante quem cuida da leitura é a própria tela.
 */
export function AberturaCortada() {
  const router = useRouter();
  const redeCaida = useRedeCaida();
  const caiu = useRef(false);
  const pedida = useRef(false);
  useEffect(() => {
    if (pedida.current || document.readyState !== "loading") return;
    if (redeCaida) {
      caiu.current = true;
      return;
    }
    const relogio = setTimeout(
      () => {
        if (document.readyState !== "loading") return;
        pedida.current = true;
        router.refresh();
      },
      caiu.current ? 0 : SEM_RESPOSTA_MS,
    );
    return () => clearTimeout(relogio);
  }, [router, redeCaida]);
  return null;
}
