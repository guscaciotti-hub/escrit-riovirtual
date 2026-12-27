"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";

/** Depois de quanto tempo uma leitura na tela é relida sozinha quando a tela reaparece. */
const VALIDADE_MS = 10_000;

/** Se a conexão continua caindo no meio da leitura, o tempo entre um novo pedido automático e outro. */
const ENTRE_REPETICOES_MS = 10_000;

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
 * Sem internet nada é pedido na hora: a tela fica como está e a leitura que
 * falta é pedida, uma vez só, quando a conexão volta. Pedir antes faria o Next
 * jogar fora as páginas que ele guarda, e aí nem Salas nem o botão Voltar
 * abririam até a volta.
 *
 * Devolve também a ação dos botões "Atualizar" e "Tentar de novo".
 *
 * @param leitura a leitura (ou a tentativa que falhou) que está na tela
 * @param cortada o que a conexão cortou, ou null se tudo chegou. Cada corte é um objeto diferente
 */
export function useReleitura(leitura: object | null, cortada: object | null): { atualizando: boolean; atualizar: () => void } {
  const router = useRouter();
  const [atualizando, iniciar] = useTransition();
  const semInternet = useOffline();
  // A leitura que venceu e ainda não foi pedida de novo. Quando chega outra, esta deixa de contar.
  const [vencida, setVencida] = useState<object | null>(null);
  // Quando ESTE navegador recebeu a leitura. Não depende do relógio do servidor.
  const recebida = useRef<{ leitura: object | null; em: number }>({ leitura: null, em: 0 });
  const repetidaEm = useRef(0);

  const atualizar = useCallback(() => {
    iniciar(() => router.refresh());
  }, [router]);

  useEffect(() => {
    if (recebida.current.leitura !== leitura) recebida.current = { leitura, em: Date.now() };
    const conferir = () => {
      if (document.visibilityState === "visible" && Date.now() - recebida.current.em > VALIDADE_MS) setVencida(leitura);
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
  }, [leitura]);

  const falta = cortada ?? (vencida === leitura ? vencida : null);
  useEffect(() => {
    if (falta === null || semInternet || atualizando) return;
    const repetindo = falta === cortada;
    const relogio = setTimeout(
      () => {
        if (repetindo) repetidaEm.current = Date.now();
        setVencida(null);
        atualizar();
      },
      // Leitura cortada é pedida de novo na hora. Se a conexão cortar outra vez, espera.
      repetindo ? Math.max(0, repetidaEm.current + ENTRE_REPETICOES_MS - Date.now()) : 0,
    );
    return () => clearTimeout(relogio);
  }, [falta, cortada, semInternet, atualizando, atualizar]);

  return { atualizando, atualizar };
}
