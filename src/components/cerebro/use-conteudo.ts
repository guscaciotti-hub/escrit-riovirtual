"use client";

import { useRef, useState } from "react";
import type { ConteudoArea } from "@/lib/tipos";
import { lerArea } from "@/server/cerebro-acoes";

/** Depois deste tempo, abrir a área de novo lê o banco de novo. */
const VALE_MS = 60_000;

const SEM_CONEXAO: ConteudoArea = { ok: false, mensagem: "Sem conexão com o escritório. Confira a internet e tente de novo." };

/** Pede o conteúdo de uma área. A promessa nunca rejeita por falta de conexão: vira uma falha para a tela mostrar. */
function pedir(id: string): Promise<ConteudoArea> {
  return lerArea(id).catch((erro: unknown) => {
    if (typeof erro === "object" && erro !== null && "digest" in erro) throw erro;
    return SEM_CONEXAO;
  });
}

/**
 * O conteúdo de cada área, lido do banco quando ela é aberta. O que já foi
 * lido vale por um minuto; depois, abrir a área lê de novo.
 *
 * @returns `conteudos` tem a promessa de cada área já pedida; `pedirSePreciso` vai no toque que abre a área
 */
export function useConteudos() {
  const [conteudos, setConteudos] = useState<Record<string, Promise<ConteudoArea>>>({});
  const pedidoEm = useRef<Record<string, number>>({});

  function renovar(id: string) {
    pedidoEm.current[id] = Date.now();
    setConteudos((c) => ({ ...c, [id]: pedir(id) }));
  }

  function pedirSePreciso(id: string) {
    const em = pedidoEm.current[id];
    if (em === undefined || Date.now() - em > VALE_MS) renovar(id);
  }

  return { conteudos, pedirSePreciso, renovar };
}
