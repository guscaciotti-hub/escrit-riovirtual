"use client";

import { useActionState } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { entrar } from "@/app/entrar/acoes";

/** A senha única do escritório. Quem confere é o servidor; aqui só vai o que foi digitado. */
export function FormularioEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, undefined);
  return (
    <>
      <h1 className="entrada-titulo">Entrar</h1>
      <p className="entrada-apoio">Acesso restrito. Digite a senha do escritório.</p>
      <form action={acao} className="entrada-form">
        <div className="campo">
          <label htmlFor="senha">Senha</label>
          <input id="senha" name="senha" type="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} required autoFocus />
        </div>
        <p role="alert" className="aviso-erro">
          {estado?.erro && (
            <>
              <IconAlertTriangle className="ico" aria-hidden="true" />
              <span>{estado.erro}</span>
            </>
          )}
        </p>
        <button type="submit" className="botao-principal" disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </>
  );
}
