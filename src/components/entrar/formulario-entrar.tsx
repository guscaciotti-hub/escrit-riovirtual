"use client";

import { Fragment, useActionState, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { IconAlertTriangle, IconWifiOff } from "@tabler/icons-react";
import { entrar } from "@/app/entrar/acoes";
import { useSemInternet } from "@/components/comum/use-sem-internet";

/** A senha única do escritório. Quem confere é o servidor; aqui só vai o que foi digitado. */
export function FormularioEntrar() {
  const [estado, acao, enviando] = useActionState(entrar, undefined);
  const semInternet = useSemInternet(enviando);
  const campoId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const campoRef = useRef<HTMLInputElement>(null);

  // Conta as respostas: errar duas vezes seguidas traz a mesma mensagem, e ela
  // precisa entrar na tela de novo para ser vista e lida em voz alta outra vez.
  const [respostas, setRespostas] = useState({ ultima: estado, quantas: 0 });
  if (respostas.ultima !== estado) setRespostas({ ultima: estado, quantas: respostas.quantas + 1 });

  // O botão fica travado durante o envio e perde o cursor; com erro, ele volta para o campo.
  useEffect(() => {
    if (estado?.erro) campoRef.current?.focus();
  }, [estado]);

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
          <input id={campoId} ref={campoRef} name="senha" type="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} required autoFocus />
        </div>
        <p role="alert" className="aviso-erro">
          {semInternet ? (
            <>
              <IconWifiOff className="ico" aria-hidden="true" />
              <span>{enviando ? "Sem internet. A entrada segue sozinha quando a conexão voltar." : "Sem internet. Espere a conexão voltar para entrar."}</span>
            </>
          ) : (
            estado?.erro && (
              <Fragment key={respostas.quantas}>
                <IconAlertTriangle className="ico" aria-hidden="true" />
                <span>{estado.erro}</span>
              </Fragment>
            )
          )}
        </p>
        <button type="submit" className="botao-principal" disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </>
  );
}
