"use client";

import { useCallback, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Depois de quanto tempo uma leitura na tela é relida sozinha quando a tela reaparece. */
const VALIDADE_MS = 10_000;

/**
 * Mantém a tela lendo o banco "a cada abertura".
 *
 * Abrir a página, recarregar e navegar pelos links já disparam uma leitura
 * nova no servidor. Sobram dois casos em que o navegador mostraria a tela
 * antiga sem pedir nada: o botão Voltar/Avançar e a aba que ficou aberta em
 * segundo plano. Aqui, quando a tela reaparece com uma leitura de mais de
 * 10 segundos, ela é relida.
 *
 * Devolve também a ação do botão "Atualizar".
 *
 * @param lidoEm instante da leitura que está na tela (ISO), vindo do servidor
 */
export function useReleitura(lidoEm: string): { atualizando: boolean; atualizar: () => void } {
  const router = useRouter();
  const [atualizando, iniciar] = useTransition();
  // Quando ESTE navegador recebeu a leitura. Não depende do relógio do servidor.
  const recebido = useRef({ lidoEm: "", em: 0 });

  const atualizar = useCallback(() => {
    iniciar(() => router.refresh());
  }, [router]);

  useEffect(() => {
    if (recebido.current.lidoEm !== lidoEm) recebido.current = { lidoEm, em: Date.now() };
    const conferir = () => {
      if (document.visibilityState === "visible" && Date.now() - recebido.current.em > VALIDADE_MS) {
        recebido.current.em = Date.now(); // evita pedir duas vezes enquanto a resposta não chega
        atualizar();
      }
    };
    // O navegador também avisa `pageshow` no fim do carregamento normal, que pode
    // demorar: a data das tabelas grandes chega nessa mesma resposta. Só interessa
    // a página que ele guardou inteira e trouxe de volta (`persisted`).
    const aoRestaurar = (e: PageTransitionEvent) => {
      if (e.persisted) conferir();
    };
    conferir(); // roda ao montar e toda vez que a tela volta de escondida (Voltar/Avançar)
    document.addEventListener("visibilitychange", conferir); // aba ou aplicativo reaberto
    window.addEventListener("pageshow", aoRestaurar);
    return () => {
      document.removeEventListener("visibilitychange", conferir);
      window.removeEventListener("pageshow", aoRestaurar);
    };
  }, [lidoEm, atualizar]);

  return { atualizando, atualizar };
}
