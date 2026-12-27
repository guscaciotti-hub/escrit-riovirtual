"use client";

import { IconLogout } from "@tabler/icons-react";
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
      <button type="submit" className="sair">
        <IconLogout className="ico" aria-hidden="true" />
        <span>Sair</span>
      </button>
    </form>
  );
}
