"use client";

import { useSyncExternalStore } from "react";

export type Vista = "reator" | "rede";

const CHAVE = "ev-cerebro-vista";
const AVISO = "ev-cerebro-vista-mudou";

function lerVista(): Vista {
  try {
    // o app instalado abre em /?vista=reator
    if (new URLSearchParams(location.search).get("vista") === "reator") return "reator";
    return localStorage.getItem(CHAVE) === "rede" ? "rede" : "reator";
  } catch {
    return "reator";
  }
}

function assinar(aoMudar: () => void) {
  window.addEventListener(AVISO, aoMudar);
  window.addEventListener("storage", aoMudar);
  return () => {
    window.removeEventListener(AVISO, aoMudar);
    window.removeEventListener("storage", aoMudar);
  };
}

/** A vista da página Cérebro (Reator ou Rede neural), guardada no aparelho. Abre no Reator. */
export function useVista(): [Vista, (v: Vista) => void] {
  const vista = useSyncExternalStore(
    assinar,
    lerVista,
    () => "reator" as const,
  );
  const escolher = (v: Vista) => {
    try {
      localStorage.setItem(CHAVE, v);
    } catch {
      // sem armazenamento (aba anônima, por exemplo): a escolha vale só até recarregar
    }
    // tira o ?vista= do endereço, para a escolha de agora valer
    if (new URLSearchParams(location.search).has("vista")) history.replaceState(history.state, "", location.pathname + location.hash);
    window.dispatchEvent(new Event(AVISO));
  };
  return [vista, escolher];
}

/** O seletor ao lado do botão Buscar. */
export function SeletorDeVista({
  vista,
  aoEscolher,
}: {
  vista: Vista;
  aoEscolher: (v: Vista) => void;
}) {
  return (
    <div className="vista-seletor" role="group" aria-label="Vista do Cérebro">
      <button
        type="button"
        aria-pressed={vista === "reator"}
        onClick={() => aoEscolher("reator")}
      >
        Reator
      </button>
      <button
        type="button"
        aria-pressed={vista === "rede"}
        onClick={() => aoEscolher("rede")}
      >
        Rede neural
      </button>
    </div>
  );
}
