"use client";

import { IconLogout } from "@tabler/icons-react";
import { useFormStatus } from "react-dom";
import { sair } from "@/app/entrar/acoes";

/** Encerra a sessão e recarrega tudo, para nada da tela anterior ficar na memória do navegador. */
export function BotaoSair() {
  async function aoSair() {
    try {
      await sair();
    } finally {
      window.location.replace("/entrar");
    }
  }

  return (
    <form action={aoSair} className="sair-form">
      <Botao />
    </form>
  );
}

/** Sem internet a saída fica esperando a conexão: "Saindo…" mostra que ela ainda não aconteceu. */
function Botao() {
  const { pending: saindo } = useFormStatus();
  return (
    <button type="submit" className="sair" disabled={saindo}>
      <IconLogout className="ico" aria-hidden="true" />
      <span>{saindo ? "Saindo…" : "Sair"}</span>
    </button>
  );
}
