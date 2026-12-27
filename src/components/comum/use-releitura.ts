"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useRedeCaida } from "./use-sem-internet";

/** Depois de quanto tempo uma leitura na tela é relida sozinha quando a tela reaparece. */
const VALIDADE_MS = 10_000;

/** O servidor encerra qualquer resposta neste tempo (`maxDuration` em app/(escritorio)/layout.tsx). */
const RESPOSTA_MAIS_LONGA_MS = 30_000;

/**
 * Quanto esperar para repetir sozinho uma leitura cortada. A primeira vez é na
 * hora. Se ela continua sendo cortada, cada espera é o dobro da anterior, até 5
 * minutos: uma rede que sempre corta no mesmo ponto não pode virar uma leitura
 * do banco atrás da outra.
 *
 * @param seguidas quantas repetições seguidas também foram cortadas
 */
export function esperaParaRepetir(seguidas: number): number {
  return seguidas === 0 ? 0 : Math.min(10_000 * 2 ** (seguidas - 1), 300_000);
}

const ouvirVisibilidade = (avisar: () => void) => {
  document.addEventListener("visibilitychange", avisar);
  return () => document.removeEventListener("visibilitychange", avisar);
};
const estaAVista = () => document.visibilityState === "visible";

/**
 * Mantém a tela lendo o banco "a cada abertura".
 *
 * Abrir a página, recarregar e navegar pelos links já disparam uma leitura
 * nova no servidor. Sobram os casos em que a tela precisa pedir outra:
 *
 * - ela reaparece com uma leitura de mais de 10 segundos (botão Voltar ou
 *   Avançar, aba que ficou em segundo plano). O navegador mostraria a tela
 *   antiga sem pedir nada. Vale também para a tela de falha: o banco pode ter
 *   voltado enquanto ela estava guardada;
 * - a conexão caiu no meio da leitura, que chegou cortada ou nem chegou.
 *
 * Com a aba escondida ou sem internet nada é pedido: a tela fica como está, e a
 * leitura que falta é pedida, uma vez só, quando ela volta. Pedir sem internet
 * faria o Next jogar fora as páginas que ele guarda, e aí nem Salas nem o botão
 * Voltar abririam até a volta.
 *
 * Devolve também a ação dos botões "Atualizar" e "Tentar de novo".
 *
 * @param leitura a leitura (ou a tentativa que falhou) que está na tela
 * @param cortada o que a conexão cortou, ou null se tudo chegou. Cada corte é um objeto diferente
 */
export function useReleitura(leitura: object | null, cortada: object | null): { atualizando: boolean; atualizar: () => void } {
  const router = useRouter();
  const [atualizando, iniciar] = useTransition();
  const redeCaida = useRedeCaida();
  const aVista = useSyncExternalStore(ouvirVisibilidade, estaAVista, () => true);
  // A leitura que venceu e ainda não foi pedida de novo. Quando chega outra, esta deixa de contar.
  const [vencida, setVencida] = useState<object | null>(null);
  // Quando ESTE navegador recebeu a leitura. Não depende do relógio do servidor.
  const recebida = useRef<{ leitura: object | null; em: number }>({ leitura: null, em: 0 });
  const repeticoes = useRef({ seguidas: 0, em: 0 });

  const atualizar = useCallback(() => {
    iniciar(() => router.refresh());
  }, [router]);

  useEffect(() => {
    if (recebida.current.leitura !== leitura) recebida.current = { leitura, em: Date.now() };
    const conferir = () => {
      if (estaAVista() && Date.now() - recebida.current.em > VALIDADE_MS) setVencida(leitura);
    };
    // O navegador também avisa `pageshow` no fim do carregamento normal, que pode
    // demorar: a data das tabelas grandes chega nessa mesma resposta. Só interessa
    // a página que ele guardou inteira e trouxe de volta (`persisted`).
    const aoRestaurar = (e: PageTransitionEvent) => {
      if (e.persisted) conferir();
    };
    conferir(); // roda ao montar e toda vez que a tela volta de escondida (Voltar/Avançar)
    const parar = ouvirVisibilidade(conferir); // aba ou aplicativo reaberto
    window.addEventListener("pageshow", aoRestaurar);
    return () => {
      parar();
      window.removeEventListener("pageshow", aoRestaurar);
    };
  }, [leitura]);

  const falta = cortada ?? (vencida === leitura ? vencida : null);
  useEffect(() => {
    if (falta === null || redeCaida || atualizando || !aVista) return;
    const repetindo = falta === cortada;
    // Passado o tempo da resposta mais longa, este corte já não é o da última repetição: a conta recomeça.
    const { em } = repeticoes.current;
    const seguidas = Date.now() - em > RESPOSTA_MAIS_LONGA_MS ? 0 : repeticoes.current.seguidas;
    const relogio = setTimeout(
      () => {
        if (repetindo) repeticoes.current = { seguidas: seguidas + 1, em: Date.now() };
        setVencida(null);
        atualizar();
      },
      repetindo ? Math.max(0, em + esperaParaRepetir(seguidas) - Date.now()) : 0,
    );
    return () => clearTimeout(relogio);
  }, [falta, cortada, redeCaida, atualizando, aVista, atualizar]);

  return { atualizando, atualizar };
}
