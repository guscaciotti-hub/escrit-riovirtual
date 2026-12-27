"use client";

import { IconLogout } from "@tabler/icons-react";
import { unstable_rethrow } from "next/navigation";
import { useFormStatus } from "react-dom";
import { sair } from "@/app/entrar/acoes";
import { useSemInternet } from "@/components/comum/use-sem-internet";

/** Encerra a sessão e recarrega tudo, para nada da tela anterior ficar na memória do navegador. */
export function BotaoSair() {
  async function aoSair() {
    try {
      await sair();
    } catch (erro) {
      unstable_rethrow(erro); // a saída que deu certo também passa por aqui: o Next leva à entrada por meio de uma exceção
      // Página aberta desde antes de uma publicação: o servidor pode não reconhecer mais a ação dela.
      await fetch("/sair", { method: "POST" }).catch(() => null);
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

/** Sem internet a saída fica esperando a conexão, e só acontece se a página continuar aberta. */
function Botao() {
  const { pending: saindo } = useFormStatus();
  const semInternet = useSemInternet(saindo);
  return (
    <>
      <button type="submit" className="sair" disabled={saindo}>
        <IconLogout className="ico" aria-hidden="true" />
        <span>{saindo ? "Saindo…" : "Sair"}</span>
      </button>
      <span role="status" className="sair-aviso">
        {saindo && semInternet && "Você ainda não saiu. A saída acontece quando a internet voltar: deixe esta página aberta."}
      </span>
    </>
  );
}
