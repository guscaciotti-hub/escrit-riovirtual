"use client";

import { IconAlertTriangle } from "@tabler/icons-react";
import { useNovaTentativa } from "@/components/comum/use-nova-tentativa";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { Moldura } from "@/components/moldura/moldura";

/**
 * Erro inesperado numa página protegida. Enquanto tenta de novo, ou espera a
 * internet voltar para tentar, mostra a mesma espera de quando a página abre.
 *
 * O detalhe do erro do servidor fica só no registro dele; aqui aparece o código
 * para achá-lo.
 */
export default function ErroInesperado({ error, retry }: { error: unknown; retry: () => void }) {
  const { codigo, esperando, tentar } = useNovaTentativa(error, retry);
  if (esperando) return <EsperaDaLeitura />;
  return (
    <Moldura>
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
        <button type="button" className="botao-principal" onClick={tentar}>
          Tentar de novo
        </button>
      </main>
    </Moldura>
  );
}
