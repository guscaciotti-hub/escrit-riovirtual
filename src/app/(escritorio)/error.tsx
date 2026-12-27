"use client";

import { useEffect, useTransition } from "react";
import { IconAlertTriangle, IconCircleDashed } from "@tabler/icons-react";
import { useOffline } from "next/offline";
import { codigoDoErro } from "@/components/comum/codigo-do-erro";
import { Moldura } from "@/components/moldura/moldura";

/** Entre uma tentativa automática e outra: um erro que não passa não pode virar uma leitura do banco atrás da outra. */
const ENTRE_TENTATIVAS_MS = 10_000;
// Fora do componente: a cada novo erro a tela é montada de novo e não se lembraria.
let tentadaEm = 0;

/**
 * Erro inesperado numa página protegida.
 *
 * O detalhe do erro do servidor fica só no registro dele; aqui aparece o código
 * para achá-lo. Sem código, o erro nasceu no navegador, e o mais provável é a
 * conexão ter caído bem no começo da resposta: a tela tenta de novo sozinha ao
 * aparecer, ao ser reaberta e quando a internet volta.
 */
export default function ErroInesperado({ error, retry }: { error: unknown; retry: () => void }) {
  const codigo = codigoDoErro(error);
  const [tentando, iniciar] = useTransition();
  const semInternet = useOffline();

  useEffect(() => {
    if (codigo || semInternet) return;
    const tentar = () => {
      if (document.visibilityState !== "visible" || Date.now() - tentadaEm < ENTRE_TENTATIVAS_MS) return;
      tentadaEm = Date.now();
      iniciar(() => retry());
    };
    tentar();
    document.addEventListener("visibilitychange", tentar);
    return () => document.removeEventListener("visibilitychange", tentar);
  }, [codigo, semInternet, retry]);

  return (
    <Moldura leitura={{ esperando: tentando }}>
      <main className="falha">
        <IconAlertTriangle className="ico" aria-hidden="true" />
        <div role="alert">
          <h1>Não foi possível montar esta tela</h1>
          {codigo ? (
            <>
              <p>Tente de novo. Se continuar, o código abaixo ajuda a achar o motivo no registro do servidor.</p>
              <code className="codigo">{codigo}</code>
            </>
          ) : (
            <p>A conexão pode ter caído no meio do caminho. Tente de novo ou recarregue a página.</p>
          )}
        </div>
        <button type="button" className="botao-principal" aria-busy={tentando} onClick={tentando ? undefined : () => iniciar(() => retry())}>
          {tentando && <IconCircleDashed className="ico gira-lento" aria-hidden="true" />}
          {tentando ? "Tentando de novo…" : "Tentar de novo"}
        </button>
      </main>
    </Moldura>
  );
}
