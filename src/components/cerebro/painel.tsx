"use client";

import { Suspense, use, useId, useRef, useState, type PointerEvent, type RefObject } from "react";
import { IconAlertTriangle, IconCircleDashed, IconRefresh, IconX } from "@tabler/icons-react";
import type { ConteudoArea, RetratoArea, RetratoTabela } from "@/lib/tipos";
import { cx, plural } from "@/components/comum/classes";
import { Aprox, Numero } from "@/components/comum/numero";
import { TELA_LARGA, datasQueFaltam, estadoDaLinha } from "./estado";
import { Carregando } from "@/components/comum/carregando";
import { Blocos } from "./blocos";
import { Legenda } from "./legenda";

/** Quantos pixels a folha precisa ser puxada para baixo, no celular, para fechar. */
const PUXAO_QUE_FECHA = 88;

/**
 * Painel de uma área: as tabelas com a contagem, a data do registro mais
 * recente e o sinal de vivo ou parado. No computador ocupa a coluna da
 * direita; em tela estreita sobe como uma folha, que fecha ao ser puxada
 * para baixo.
 *
 * @param area a área mostrada; continua a mesma enquanto o painel fecha
 */
export function Painel({
  id,
  ref,
  tituloRef,
  area,
  vivoAteDias,
  apontada,
  aoApontar,
  aoFechar,
  conteudo,
  aoTentarDeNovo,
}: {
  id: string;
  ref: RefObject<HTMLElement | null>;
  tituloRef: RefObject<HTMLHeadingElement | null>;
  area: RetratoArea | null;
  vivoAteDias: number;
  apontada: string | null;
  aoApontar: (chave: string | null) => void;
  aoFechar: (peloTeclado: boolean) => void;
  /** O conteúdo da área mostrada, pedido quando ela foi aberta. */
  conteudo: Promise<ConteudoArea> | undefined;
  aoTentarDeNovo: () => void;
}) {
  const tituloId = useId();
  // aberto uma vez, os detalhes técnicos continuam abertos ao trocar de área
  const [tecnicoAberto, setTecnicoAberto] = useState(false);
  const arrasto = useRef<{ y0: number; dy: number } | null>(null);

  function pegar(e: PointerEvent<HTMLElement>) {
    if (window.matchMedia(TELA_LARGA).matches || (e.target as Element).closest("button")) return;
    arrasto.current = { y0: e.clientY, dy: 0 };
    if (ref.current) ref.current.dataset.arrastando = "";
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function mover(e: PointerEvent<HTMLElement>) {
    const a = arrasto.current;
    if (!a || !ref.current) return;
    a.dy = Math.max(0, e.clientY - a.y0);
    ref.current.style.transform = `translateY(${a.dy}px)`;
  }
  function soltar() {
    const a = arrasto.current;
    if (!a) return;
    arrasto.current = null;
    if (ref.current) {
      delete ref.current.dataset.arrastando;
      ref.current.style.transform = "";
    }
    if (a.dy > PUXAO_QUE_FECHA) aoFechar(false);
  }
  const puxavel = { onPointerDown: pegar, onPointerMove: mover, onPointerUp: soltar, onPointerCancel: soltar };

  return (
    <section className="painel" id={id} ref={ref} aria-labelledby={area ? tituloId : undefined}>
      {area && (
        <>
          <div className="pega" aria-hidden="true" {...puxavel} />
          <div className="pn-cabeca" {...puxavel}>
            <p className="sobre">Área</p>
            <h2 className="pn-titulo" id={tituloId} tabIndex={-1} ref={tituloRef}>
              {area.nome}
            </h2>
            <p className="pn-total">
              {area.total !== null && (
                <span className="num">
                  <Numero valor={area.total} aprox={area.aproximado} />
                </span>
              )}
              <span className="un">{unidadeDoTotal(area)}</span>
            </p>
            <ul className="pn-fatos">
              <li className="selo">{plural(area.tabelas.length, "tabela", "tabelas")}</li>
              {area.vivas > 0 && (
                <li className="selo selo-vivo">
                  <span className="sinal sinal-vivo" />
                  {plural(area.vivas, "viva", "vivas")}
                </li>
              )}
              {/* faltando ler uma tabela ou uma data, não dá para afirmar que nenhuma está viva */}
              {area.vivas === 0 && area.comErro === 0 && datasQueFaltam(area) === 0 && (
                <li className="selo">
                  <span className="sinal sinal-parado" />
                  nenhuma viva
                </li>
              )}
              {area.aproximado && (
                <li className="selo">
                  <Aprox />
                  inclui estimativa
                </li>
              )}
              {area.comErro > 0 && (
                <li className="selo selo-erro">
                  <IconAlertTriangle className="ico" aria-hidden="true" />
                  {plural(area.comErro, "não lida", "não lidas")}
                </li>
              )}
            </ul>
            <button type="button" className="fechar" aria-label="Fechar o painel" onClick={(e) => aoFechar(e.detail === 0)}>
              <IconX className="ico" aria-hidden="true" />
            </button>
          </div>
          {/* a chave faz a lista voltar ao topo quando a área muda */}
          <div className="pn-rolagem" key={area.id}>
            <Suspense fallback={<LendoConteudo />}>
              {conteudo ? <ConteudoDaArea enviado={conteudo} aoTentarDeNovo={aoTentarDeNovo} /> : <LendoConteudo />}
            </Suspense>
            <details className="tecnico" open={tecnicoAberto} onToggle={(e) => setTecnicoAberto(e.currentTarget.open)}>
              <summary>Detalhes técnicos</summary>
              <ul className="tabelas">
                {area.tabelas.map((t) => (
                  <LinhaTabela key={t.chave} tabela={t} apontada={apontada === t.chave} aoApontar={aoApontar} />
                ))}
              </ul>
              <div className="pn-rodape">
                <Legenda vivoAteDias={vivoAteDias} comEstimativa={area.aproximado} />
              </div>
            </details>
          </div>
        </>
      )}
    </section>
  );
}

function LendoConteudo() {
  return (
    <div className="pn-conteudo pn-lendo" data-conteudo="lendo">
      <Carregando rotulo="Lendo" />
    </div>
  );
}

/** O que há dentro da área, lido do banco quando ela abre. */
function ConteudoDaArea({ enviado, aoTentarDeNovo }: { enviado: Promise<ConteudoArea>; aoTentarDeNovo: () => void }) {
  const conteudo = use(enviado);
  if (!conteudo.ok) {
    return (
      <div className="pn-conteudo" data-conteudo="falha" role="alert">
        <p className="bc-nota">
          <IconAlertTriangle className="ico" aria-hidden="true" />
          {conteudo.mensagem}
        </p>
        <button type="button" className="botao" onClick={aoTentarDeNovo}>
          <IconRefresh className="ico" aria-hidden="true" />
          Tentar de novo
        </button>
      </div>
    );
  }
  return (
    <div className="pn-conteudo" data-conteudo="pronto">
      <Blocos blocos={conteudo.blocos} />
    </div>
  );
}

/** O que acompanha o número grande da área. Com tabela não lida, deixa claro que o total é só do que foi lido. */
function unidadeDoTotal(area: RetratoArea): string {
  if (area.total === null) return "Nenhuma tabela pôde ser lida agora.";
  if (area.comErro > 0) return area.total === 1 ? "registro lido" : "registros lidos";
  return area.total === 1 ? "registro" : "registros";
}

function LinhaTabela({ tabela: t, apontada, aoApontar }: { tabela: RetratoTabela; apontada: boolean; aoApontar: (chave: string | null) => void }) {
  const estado = estadoDaLinha(t);
  return (
    <li
      className={cx("linha-t", `e-${estado}`, apontada && "apontada")}
      data-tabela={t.chave}
      // passar o cursor por uma linha acende a ponta correspondente na rede (só com mouse e com as duas colunas)
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch" && window.matchMedia(TELA_LARGA).matches) aoApontar(t.chave);
      }}
      onPointerLeave={() => aoApontar(null)}
    >
      <span className="t-nome">{t.nome}</span>
      <span className="t-total">{t.total === null ? <span className="t-vazio"><Numero valor={null} /></span> : <Numero valor={t.total} aprox={t.aproximado} />}</span>
      <span className="t-meta">
        <Situacao tabela={t} estado={estado} />
      </span>
      {t.aproximado && estado !== "erro" && <span className="t-nota">estimativa</span>}
    </li>
  );
}

function Situacao({ tabela: t, estado }: { tabela: RetratoTabela; estado: ReturnType<typeof estadoDaLinha> }) {
  switch (estado) {
    case "erro":
    case "errodata":
      return (
        <span className="t-erro">
          <IconAlertTriangle className="ico" aria-hidden="true" />
          {estado === "erro" ? t.erro : t.erroData}
        </span>
      );
    case "lendo":
      return (
        <span className="selo">
          <IconCircleDashed className="ico gira-lento" aria-hidden="true" />
          lendo…
        </span>
      );
    case "vazia":
      return (
        <span className="selo">
          <span className="sinal sinal-semdata" />
          sem registros
        </span>
      );
    case "semdata":
      return (
        <span className="selo">
          <span className="sinal sinal-semdata" />
          sem data
        </span>
      );
    default:
      return (
        <>
          <span className={`selo selo-${estado}`}>
            <span className={`sinal sinal-${estado}`} />
            {estado}
          </span>
          <span className="t-data">
            <time dateTime={t.ultimaData ?? undefined}>{t.dataTexto}</time> <span className="t-rel">· {t.haQuanto}</span>
          </span>
        </>
      );
  }
}
