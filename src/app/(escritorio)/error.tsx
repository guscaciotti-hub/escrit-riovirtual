"use client";

import { IconAlertTriangle } from "@tabler/icons-react";
import { Moldura } from "@/components/moldura/moldura";

/** Erro inesperado numa página protegida. O detalhe fica só no registro do servidor; aqui aparece o código para achá-lo. */
export default function ErroInesperado({ error, retry }: { error: unknown; retry: () => void }) {
  const codigo = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : "";
  return (
    <Moldura>
      <main className="falha">
        <IconAlertTriangle className="ico" aria-hidden="true" />
        <div role="alert">
          <h1>Não foi possível montar esta tela</h1>
          <p>Tente de novo. Se continuar, o código abaixo ajuda a achar o motivo no registro do servidor.</p>
          {codigo && <code className="codigo">{codigo}</code>}
        </div>
        <button type="button" className="botao-principal" onClick={() => retry()}>
          Tentar de novo
        </button>
      </main>
    </Moldura>
  );
}
