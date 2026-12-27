"use client";

import { useActionState, useEffect, useId, useLayoutEffect, useRef } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { entrar } from "@/app/entrar/acoes";

/** A senha única do escritório. Quem confere é o servidor; aqui só vai o que foi digitado. */
export function FormularioEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, undefined);
  const campoId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  // O Next guarda as telas visitadas escondidas na página. Quando esta sai de
  // cena, depois de entrar, a senha digitada não pode ficar guardada no campo.
  useLayoutEffect(() => {
    const form = formRef.current;
    return () => form?.reset();
  }, []);

  // Sessão que acabou com a aba aberta: a tela de entrada aparece por cima da
  // que estava em uso. Recarrega, para nenhum número ficar guardado na página.
  // Depois da recarga não sobra tela anterior, então isto não se repete.
  useEffect(() => {
    if (document.querySelector(".ev-app")) window.location.replace("/entrar");
  }, []);

  return (
    <>
      <h1 className="entrada-titulo">Entrar</h1>
      <p className="entrada-apoio">Acesso restrito. Digite a senha do escritório.</p>
      <form action={acao} className="entrada-form" ref={formRef}>
        <div className="campo">
          <label htmlFor={campoId}>Senha</label>
          <input id={campoId} name="senha" type="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} required autoFocus />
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
