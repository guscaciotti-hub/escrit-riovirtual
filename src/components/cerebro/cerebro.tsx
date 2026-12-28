"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { DataTardia, Retrato } from "@/lib/tipos";
import { Moldura } from "@/components/moldura/moldura";
import { Busca } from "./busca";
import { Legenda } from "./legenda";
import { Painel } from "./painel";
import { Reator } from "./reator/reator";
import { SeletorDeVista, useVista } from "./reator/vista";
import { Rede } from "./rede";
import { Resumo } from "./resumo";
import { useConteudos } from "./use-conteudo";
import { useRetratoCompleto } from "./use-retrato-completo";

/**
 * Tela Cérebro: a empresa como uma rede de neurônios.
 *
 * O nó central fica no meio e cada área de dados em volta, com o total de
 * registros. Tocar numa área abre o painel com o conteúdo dela; a busca
 * procura uma palavra em registros, salas, clientes e campanhas. Todos os
 * números chegam do servidor, lidos do banco naquela abertura; aqui só se
 * decide o que está aberto e o que está em destaque.
 *
 * @param aoCortar a conexão caiu antes de as datas que vêm depois chegarem
 */
export function Cerebro({
  retrato: lido,
  datasTardias,
  atualizando,
  aoAtualizar,
  aoCortar,
}: {
  retrato: Retrato;
  datasTardias: Promise<DataTardia[]> | null;
  atualizando: boolean;
  aoAtualizar: () => void;
  aoCortar: () => void;
}) {
  const retrato = useRetratoCompleto(lido, datasTardias, aoCortar);
  const [vista, escolherVista] = useVista();

  const tituloPaginaId = useId();
  const painelId = useId();
  const palcoRef = useRef<HTMLElement>(null);
  const painelRef = useRef<HTMLElement>(null);
  const tituloDoPainelRef = useRef<HTMLHeadingElement>(null);
  const focarTitulo = useRef(false);

  const [escolhida, setEscolhida] = useState<string | null>(null);
  // A área cujo conteúdo está no painel. Continua a mesma enquanto ele fecha, para a folha não esvaziar no caminho.
  const [mostrada, setMostrada] = useState<string | null>(null);
  const [realce, setRealce] = useState<string | null>(null);
  const [apontada, setApontada] = useState<string | null>(null);
  const { conteudos, pedirSePreciso, renovar } = useConteudos();

  // Uma área que saiu do arquivo de áreas entre uma leitura e outra deixa de estar aberta.
  const sel = retrato.areas.some((a) => a.id === escolhida) ? escolhida : null;
  const areaMostrada = retrato.areas.find((a) => a.id === mostrada) ?? null;

  function abrir(id: string, peloTeclado: boolean) {
    focarTitulo.current = peloTeclado;
    pedirSePreciso(id);
    setEscolhida(id);
    setMostrada(id);
    setApontada(null);
  }

  function fechar(devolverFoco: boolean) {
    if (sel === null) return;
    setEscolhida(null);
    setApontada(null);
    if (devolverFoco) focarArea(palcoRef.current, sel);
  }

  // Quem abriu pelo teclado cai no título do painel, para o leitor de tela começar dali.
  useEffect(() => {
    if (sel !== null && focarTitulo.current) {
      focarTitulo.current = false;
      tituloDoPainelRef.current?.focus({ preventScroll: true });
    }
  }, [sel]);

  // Esc fecha o painel e devolve o foco à área.
  useEffect(() => {
    if (sel === null) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setEscolhida(null);
      setApontada(null);
      focarArea(palcoRef.current, sel);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [sel]);

  return (
    <Moldura
      secao="cerebro"
      cheia
      leitura={{
        hora: retrato.lidoEmHora,
        esperando: atualizando,
        aoAtualizar,
      }}
    >
      <main
        className={vista === "reator" ? "cerebro cerebro-reator" : "cerebro"}
      >
        <Busca />
        <SeletorDeVista vista={vista} aoEscolher={escolherVista} />
        {vista === "reator" ? (
          <Reator chave={lido} />
        ) : (
          <>
            {/* tocar no palco, fora das áreas, fecha o painel; pelo teclado, Esc ou o botão de fechar */}
            <section
              className="palco"
              ref={palcoRef}
              aria-labelledby={tituloPaginaId}
              onClick={() => fechar(false)}
            >
              <h1 className="so-leitor" id={tituloPaginaId}>
                Cérebro: {retrato.centro} no centro e as áreas em volta
              </h1>
              <Rede
                retrato={retrato}
                sel={sel}
                realce={realce}
                apontada={apontada}
                painelId={painelId}
                painelRef={painelRef}
                aoAbrir={abrir}
                aoRealcar={setRealce}
              />
              <Legenda
                className="legenda-palco"
                vivoAteDias={retrato.vivoAteDias}
                comEstimativa={retrato.aproximado}
              />
            </section>

            <aside className={sel === null ? "lateral" : "lateral aberto"}>
              <Resumo
                retrato={retrato}
                realce={realce}
                aoAbrir={abrir}
                aoRealcar={setRealce}
              />
              <Painel
                id={painelId}
                ref={painelRef}
                tituloRef={tituloDoPainelRef}
                area={areaMostrada}
                vivoAteDias={retrato.vivoAteDias}
                apontada={apontada}
                aoApontar={setApontada}
                aoFechar={fechar}
                conteudo={mostrada ? conteudos[mostrada] : undefined}
                aoTentarDeNovo={() => mostrada && renovar(mostrada)}
              />
            </aside>
          </>
        )}
      </main>
    </Moldura>
  );
}

function focarArea(palco: HTMLElement | null, id: string) {
  palco
    ?.querySelector<HTMLElement>(`[data-area="${CSS.escape(id)}"]`)
    ?.focus({ preventScroll: true });
}
