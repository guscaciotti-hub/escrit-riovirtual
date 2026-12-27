"use client";

import { useCallback, useLayoutEffect, useTransition } from "react";
import { codigoDoErro } from "./codigo-do-erro";
import { useRedeCaida } from "./use-sem-internet";

/**
 * Entre uma tentativa automática e outra. É mais do que qualquer resposta
 * demora: se a tentativa deu no mesmo erro, ele não pode disparar outra e virar
 * uma leitura do banco atrás da outra.
 */
const ENTRE_TENTATIVAS_MS = 60_000;
// Fora do componente: a cada novo erro a tela é montada de novo e não se lembraria.
let tentadaEm = 0;

/**
 * O que as telas de erro têm em comum: o código do erro e a nova tentativa.
 *
 * Erro do servidor tem código e só tenta de novo quando a pessoa pede. Sem
 * código, o erro nasceu no navegador, e o mais provável é a conexão ter caído
 * no meio do caminho: aí a tela tenta sozinha ao aparecer, ao ser reaberta e
 * quando a internet volta. Enquanto isso, `esperando`: não é hora de falar em erro.
 *
 * @param retry a função que o Next entrega à tela de erro: pede a página de novo e a remonta
 */
export function useNovaTentativa(erro: unknown, retry: () => void): { codigo: string; esperando: boolean; tentar: () => void } {
  const codigo = codigoDoErro(erro);
  const [tentando, iniciar] = useTransition();
  const redeCaida = useRedeCaida();
  const tentar = useCallback(() => iniciar(() => retry()), [retry]);

  // Antes de a tela ser pintada, para o erro não piscar quando a tentativa resolve.
  useLayoutEffect(() => {
    if (codigo || redeCaida) return;
    const tentarSozinha = () => {
      if (document.visibilityState !== "visible" || Date.now() - tentadaEm < ENTRE_TENTATIVAS_MS) return;
      tentadaEm = Date.now();
      tentar();
    };
    tentarSozinha();
    document.addEventListener("visibilitychange", tentarSozinha);
    return () => document.removeEventListener("visibilitychange", tentarSozinha);
  }, [codigo, redeCaida, tentar]);

  return { codigo, esperando: tentando || (!codigo && redeCaida), tentar };
}
