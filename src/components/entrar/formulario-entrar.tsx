"use client";

import { useActionState } from "react";
import { entrar } from "@/app/entrar/acoes";

/** PROVISÓRIO: formulário de senha sem acabamento. */
export function FormularioEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <label htmlFor="senha">Senha</label>
      <input id="senha" name="senha" type="password" autoComplete="current-password" required className="rounded-cartao border border-linha bg-fundo-suave p-3" />
      <p role="alert" aria-live="polite" className="min-h-6 text-alerta">{estado?.erro}</p>
      <button type="submit" disabled={enviando} className="rounded-full bg-petroleo px-4 py-3 font-semibold text-sobre-petroleo">
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
