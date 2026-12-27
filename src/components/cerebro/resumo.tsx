"use client";

import { useId, useLayoutEffect, useRef, type CSSProperties } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { formatarInteiro } from "@/lib/formato";
import type { Retrato } from "@/lib/tipos";
import { cx } from "@/components/comum/classes";
import { Numero } from "@/components/comum/numero";
import { TELA_LARGA, areaFalada, estadoDaPonta } from "./estado";
import { Legenda } from "./legenda";

/**
 * Visão geral: o total do banco, quantas tabelas estão vivas e a lista de áreas.
 * No computador é a coluna da direita; em tela estreita vira a barra de baixo.
 */
export function Resumo({
  retrato,
  realce,
  aoAbrir,
  aoRealcar,
}: {
  retrato: Retrato;
  realce: string | null;
  aoAbrir: (id: string, peloTeclado: boolean) => void;
  aoRealcar: (id: string | null) => void;
}) {
  const rotuloId = useId();
  const ref = useRef<HTMLElement>(null);
  const areas = retrato.areas.length;
  const incompleto = retrato.tabelasComErro > 0;
  // Largura da coluna dos totais: a do maior número da lista (em larguras de algarismo), mais os sinais que vêm antes dele.
  const maiorTotal = Math.max(0, ...retrato.areas.map((a) => formatarInteiro(a.total ?? 0).length + (a.aproximado ? 2 : 0) + (a.comErro > 0 ? 2 : 0)));

  // Lista de áreas: linhas de 44 px que encolhem até 30 px antes de a coluna precisar rolar.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || areas === 0) return;
    const ajustar = () => {
      el.style.removeProperty("--alt-area");
      delete el.dataset.justo;
      if (!window.matchMedia(TELA_LARGA).matches) return;
      const falta = el.scrollHeight - el.clientHeight;
      if (falta <= 0) return;
      el.style.setProperty("--alt-area", `${Math.max(30, Math.floor(44 - falta / areas))}px`);
      if (el.scrollHeight > el.clientHeight) el.dataset.justo = ""; // ainda não coube: a dica de uso cede o lugar
    };
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(el);
    return () => observador.disconnect();
  }, [areas, retrato.tabelasComErro]);

  return (
    <section className="resumo" ref={ref} aria-labelledby={rotuloId}>
      <div className="res-topo">
        <h2 className="sobre" id={rotuloId}>
          Visão geral
        </h2>
        <p className="res-heroi">
          <span className="num" data-total-geral data-aproximado={retrato.aproximado ? "" : undefined}>
            <Numero valor={retrato.totalGeral} aprox={retrato.aproximado} />
          </span>
          <span className="un">
            {retrato.totalGeral === 1 ? "registro" : "registros"}
            {incompleto ? (retrato.totalGeral === 1 ? " lido" : " lidos") : <span> no banco</span>}
          </span>
        </p>
        <dl className="res-fatos">
          <div className="f-areas">
            <dt>{areas === 1 ? "área" : "áreas"}</dt>
            <dd>{formatarInteiro(areas)}</dd>
          </div>
          <div>
            <dt>{retrato.totalTabelas === 1 ? "tabela" : "tabelas"}</dt>
            <dd>{formatarInteiro(retrato.totalTabelas)}</dd>
          </div>
          <div className="f-vivas">
            <dt>{retrato.tabelasVivas === 1 ? "viva" : "vivas"}</dt>
            <dd>
              <span className="sinal sinal-vivo" />
              {formatarInteiro(retrato.tabelasVivas)}
            </dd>
          </div>
        </dl>
      </div>

      {incompleto && (
        <p className="res-aviso">
          <IconAlertTriangle className="ico" aria-hidden="true" />
          {retrato.tabelasComErro === 1
            ? "1 tabela não pôde ser lida e ficou fora do total."
            : `${formatarInteiro(retrato.tabelasComErro)} tabelas não puderam ser lidas e ficaram fora do total.`}
        </p>
      )}

      <div className="res-areas-bloco">
        <h3 className="res-sub">Áreas</h3>
        <ul style={{ "--col-total": `${maiorTotal}ch` } as CSSProperties}>
          {retrato.areas.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className={cx("res-area", a.vivas > 0 && "viva", realce === a.id && "realce")}
                aria-label={areaFalada(a)}
                onClick={(e) => aoAbrir(a.id, e.detail === 0)}
                onPointerEnter={() => aoRealcar(a.id)}
                onPointerLeave={() => aoRealcar(null)}
                onFocus={() => aoRealcar(a.id)}
                onBlur={() => aoRealcar(null)}
              >
                <span className="ra-nome">{a.nome}</span>
                <span className="ra-pontos" aria-hidden="true">
                  {a.tabelas.map((t) => {
                    const estado = estadoDaPonta(t);
                    return <i key={t.chave} className={estado === "vivo" ? "v" : estado === "erro" ? "e" : undefined} />;
                  })}
                </span>
                <span className="ra-total">
                  {a.comErro > 0 && <IconAlertTriangle className="ico" aria-hidden="true" />}
                  <Numero valor={a.total} aprox={a.aproximado} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <p className="res-dica">Toque em uma área para ver as tabelas.</p>
      <Legenda vivoAteDias={retrato.vivoAteDias} comEstimativa={retrato.aproximado} />
    </section>
  );
}
