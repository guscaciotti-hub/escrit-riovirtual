"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { IconAlertTriangle, IconSearch, IconX } from "@tabler/icons-react";
import { Carregando } from "@/components/comum/carregando";
import type { ConteudoArea } from "@/lib/tipos";
import { buscar } from "@/server/cerebro-acoes";
import { Blocos } from "./blocos";

/**
 * Busca do Cérebro: uma palavra procurada nos registros, nos itens de sala,
 * nos clientes e nas campanhas. Abre por cima da rede e fecha com Esc ou no X.
 */
export function Busca() {
  const [aberta, setAberta] = useState(false);
  const [termo, setTermo] = useState("");
  const [resultado, setResultado] = useState<{ termo: string; conteudo: ConteudoArea } | null>(null);
  const [procurando, iniciar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const tituloId = useId();

  useEffect(() => {
    if (!aberta) return;
    campo.current?.focus();
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      fechar();
    };
    document.addEventListener("keydown", aoTeclar, true);
    return () => document.removeEventListener("keydown", aoTeclar, true);
  }, [aberta]);

  function fechar() {
    setAberta(false);
    botao.current?.focus();
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const procurado = termo.trim();
    iniciar(async () => {
      try {
        setResultado({ termo: procurado, conteudo: await buscar(procurado) });
      } catch (erro) {
        if (typeof erro === "object" && erro !== null && "digest" in erro) throw erro;
        setResultado({ termo: procurado, conteudo: { ok: false, mensagem: "Sem conexão com o escritório. Confira a internet e tente de novo." } });
      }
    });
  }

  const encontrados = resultado?.conteudo.ok ? resultado.conteudo.blocos.reduce((s, b) => s + b.linhas.length, 0) : 0;

  return (
    <>
      <button ref={botao} type="button" className="busca-abrir" onClick={(e) => (e.stopPropagation(), setAberta(true))} aria-haspopup="dialog">
        <IconSearch className="ico" aria-hidden="true" />
        <span>Buscar</span>
      </button>
      {aberta && (
        <div className="busca" role="dialog" aria-modal="true" aria-labelledby={tituloId} onClick={(e) => e.stopPropagation()}>
          <div className="busca-cabeca">
            <h2 id={tituloId} className="so-leitor">
              Buscar no Cérebro
            </h2>
            <form className="busca-form" role="search" onSubmit={enviar}>
              <IconSearch className="ico" aria-hidden="true" />
              <label htmlFor={`${tituloId}-c`} className="so-leitor">
                Palavra
              </label>
              <input
                id={`${tituloId}-c`}
                ref={campo}
                type="search"
                enterKeyHint="search"
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                minLength={2}
                maxLength={60}
                required
                placeholder="Buscar: odonto, cliente, campanha…"
                autoCapitalize="none"
              />
              <button type="submit" className="botao" disabled={procurando}>
                Buscar
              </button>
            </form>
            <button type="button" className="fechar" aria-label="Fechar a busca" onClick={fechar}>
              <IconX className="ico" aria-hidden="true" />
            </button>
          </div>
          <div className="busca-resultado" aria-live="polite" data-busca={procurando ? "procurando" : resultado ? "pronta" : "vazia"}>
            {procurando ? (
              <Carregando rotulo="Procurando" />
            ) : resultado === null ? (
              <p className="bc-vazio">Procura nos registros dos chats, nos itens das salas, nos clientes e nas campanhas.</p>
            ) : !resultado.conteudo.ok ? (
              <p className="bc-nota" role="alert">
                <IconAlertTriangle className="ico" aria-hidden="true" />
                {resultado.conteudo.mensagem}
              </p>
            ) : (
              <>
                <p className="busca-total">
                  {encontrados === 0 ? `Nada encontrado com “${resultado.termo}”.` : `${encontrados} ${encontrados === 1 ? "resultado" : "resultados"} com “${resultado.termo}”.`}
                </p>
                <Blocos blocos={resultado.conteudo.blocos.filter((b) => b.linhas.length > 0 || b.nota)} />
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
