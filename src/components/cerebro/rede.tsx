"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import type { Retrato, RetratoArea } from "@/lib/tipos";
import { cx } from "@/components/comum/classes";
import { Numero } from "@/components/comum/numero";
import { TELA_LARGA, areaFalada, estadoDaPonta } from "./estado";
import { impulsoDe, memoriaDaRede, type AreaDaRede, type GeometriaDaTela, type NoDaRede } from "./geometria";

const d1 = (v: number) => Math.round(v * 10) / 10;
const ORDEM_DOS_TRACOS = ["parado", "erro", "vivo"] as const;

/**
 * A rede de neurônios: o nó central e uma área por grupo de dados em volta.
 *
 * Cada área é um neurônio: o corpo cresce com o total de registros, cada
 * ponta é uma tabela (cheia quando viva, vazada quando parada) e o axônio
 * liga a área ao centro. Nas áreas vivas corre um impulso até o centro.
 *
 * A posição de tudo depende do tamanho da tela e do tamanho dos rótulos,
 * então a rede é medida e desenhada no navegador, e refeita quando a janela
 * muda de tamanho ou os números mudam.
 */
export function Rede({
  retrato,
  sel,
  realce,
  apontada,
  painelId,
  painelRef,
  aoAbrir,
  aoRealcar,
}: {
  retrato: Retrato;
  /** id da área aberta no painel */
  sel: string | null;
  /** id da área com o cursor ou o foco em cima */
  realce: string | null;
  /** chave da tabela apontada na lista do painel */
  apontada: string | null;
  painelId: string;
  painelRef: RefObject<HTMLElement | null>;
  aoAbrir: (id: string, peloTeclado: boolean) => void;
  aoRealcar: (id: string | null) => void;
}) {
  const redeRef = useRef<HTMLDivElement>(null);
  const [disporRede] = useState(memoriaDaRede);
  const [geo, setGeo] = useState<GeometriaDaTela | null>(null);
  const haloId = `halo-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  // Só o que muda a posição das coisas. Se a tabela está viva ou parada muda apenas a cor, e é visto na hora de desenhar.
  const areasDaRede = useMemo<AreaDaRede[]>(
    () => retrato.areas.map((a) => ({ id: a.id, total: a.total ?? 0, tabelas: a.tabelas.map((t) => ({ chave: t.chave, total: t.total })) })),
    [retrato.areas],
  );
  const areasPorId = useMemo(() => new Map(retrato.areas.map((a) => [a.id, a])), [retrato.areas]);
  const nosPorId = useMemo(() => new Map((geo?.nos ?? []).map((no) => [no.id, no])), [geo]);

  // Mede o palco e os rótulos e põe cada coisa no lugar. O observador avisa
  // logo ao ser ligado e de novo sempre que o palco muda de tamanho; números
  // novos religam o observador, porque mudam a largura dos rótulos.
  useEffect(() => {
    const rede = redeRef.current;
    if (!rede) return;
    let ligado = true;
    const dispor = () => {
      if (!ligado) return;
      const W = rede.clientWidth;
      const H = rede.clientHeight;
      if (W < 80 || H < 40) return;
      const rotulos = rede.querySelectorAll<HTMLElement>(".rotulo");
      if (rotulos.length !== areasDaRede.length) return;
      const caps = Array.from(rotulos, (r) => ({ w: Math.ceil(larguraDoRotulo(r)), h: Math.ceil(r.offsetHeight) }));
      setGeo(disporRede(areasDaRede, W, H, caps));
    };
    const observador = new ResizeObserver(dispor);
    observador.observe(rede);
    const largura = window.matchMedia(TELA_LARGA);
    largura.addEventListener("change", dispor);
    void document.fonts.ready.then(dispor); // a fonte da marca muda a largura dos rótulos
    return () => {
      ligado = false;
      observador.disconnect();
      largura.removeEventListener("change", dispor);
    };
  }, [areasDaRede, disporRede]);

  // Em tela estreita a folha cobre a parte de baixo: a rede sobe ou desce
  // para a área escolhida ficar à vista acima dela.
  useLayoutEffect(() => {
    const rede = redeRef.current;
    if (!rede) return;
    let deslocamento = 0;
    const no = sel ? nosPorId.get(sel) : undefined;
    const painel = painelRef.current;
    const palco = rede.parentElement;
    if (no && painel && palco && !window.matchMedia(TELA_LARGA).matches) {
      const faixa = window.innerHeight - painel.offsetHeight - palco.getBoundingClientRect().top; // o que sobra à vista acima da folha
      const c = no.caixa;
      const topo = Math.min(no.y - no.r - 6, no.rot.y - 2);
      const base = Math.max(no.y + no.r + 6, no.rot.y + no.rot.h + 2);
      let de = no.y - no.r - 6; // sem espaço: pelo menos o corpo
      let ate = no.y + no.r + 6;
      if (c.h <= faixa - 12) {
        de = c.y; // o neurônio inteiro cabe
        ate = c.y + c.h;
      } else if (base - topo <= faixa - 4) {
        de = topo; // cabem corpo e rótulo
        ate = base;
      }
      const rolado = rede.scrollTop;
      const jaVisivel = de - rolado >= 4 && ate - rolado <= faixa - 8; // já está à vista: a rede fica onde está
      deslocamento = jaVisivel ? 0 : Math.round(faixa / 2 - ((de + ate) / 2 - rolado));
    }
    rede.style.transform = deslocamento ? `translate3d(0, ${deslocamento}px, 0)` : "";
  }, [sel, nosPorId, painelRef]);

  return (
    <div className={cx("rede", geo && "pronta", sel && "tem-sel")} ref={redeRef}>
      <svg className="rede-svg" aria-hidden="true" focusable="false" width={geo?.W ?? 0} height={geo?.H ?? 0} viewBox={geo ? `0 0 ${geo.W} ${geo.H}` : undefined}>
        {geo && <Tracos geo={geo} areas={areasPorId} sel={sel} realce={realce} apontada={apontada} haloId={haloId} />}
      </svg>
      <div className="centro" aria-hidden="true" style={geo ? { left: d1(geo.cx), top: d1(geo.cy), width: d1(geo.m.Rc * 2), height: d1(geo.m.Rc * 2) } : undefined}>
        {retrato.centro}
      </div>
      <div className="nos">
        {retrato.areas.map((a) => {
          const no = nosPorId.get(a.id);
          return (
            <button
              key={a.id}
              type="button"
              className={cx("no", a.vivas > 0 ? "viva" : "parada", sel === a.id && "sel")}
              data-area={a.id}
              aria-expanded={sel === a.id}
              aria-controls={painelId}
              aria-label={areaFalada(a)}
              style={no ? { left: no.caixa.x, top: no.caixa.y, width: no.caixa.w, height: no.caixa.h } : undefined}
              onClick={(e) => {
                e.stopPropagation(); // o toque no palco, fora das áreas, fecha o painel
                aoAbrir(a.id, e.detail === 0);
              }}
              onPointerEnter={() => aoRealcar(a.id)}
              onPointerLeave={() => aoRealcar(null)}
              onFocus={() => aoRealcar(a.id)}
              onBlur={() => aoRealcar(null)}
            >
              <span className="rotulo" style={no ? { left: d1(no.rot.x + no.rot.w / 2 - no.caixa.x), top: d1(no.rot.y - no.caixa.y) } : undefined}>
                <span className="r-nome">{a.nome}</span>
                <span className="r-total">
                  <Numero valor={a.total} aprox={a.aproximado} />
                  {a.comErro > 0 && <IconAlertTriangle className="ico" aria-hidden="true" />}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Largura do que se lê no rótulo. Do nome vale o texto, e não a caixa: quebrado em duas linhas, ele é mais estreito que ela. */
function larguraDoRotulo(rotulo: HTMLElement): number {
  const [nome, total] = rotulo.children;
  if (!nome || !total) return rotulo.offsetWidth;
  const texto = document.createRange();
  texto.selectNodeContents(nome);
  return Math.max(texto.getBoundingClientRect().width, total.getBoundingClientRect().width);
}

/** Tudo o que é traço: axônios, impulsos, dendritos, corpos e pontas. */
function Tracos({
  geo,
  areas,
  sel,
  realce,
  apontada,
  haloId,
}: {
  geo: GeometriaDaTela;
  areas: Map<string, RetratoArea>;
  sel: string | null;
  realce: string | null;
  apontada: string | null;
  haloId: string;
}) {
  const halo = `url(#${haloId})`;
  return (
    <>
      <defs>
        <radialGradient id={haloId}>
          <stop offset="0" stopColor="#2a5bff" stopOpacity=".3" />
          <stop offset=".55" stopColor="#2a5bff" stopOpacity=".09" />
          <stop offset="1" stopColor="#2a5bff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {geo.nos.map((no) => {
        const area = areas.get(no.id);
        return area ? <Neuronio key={no.id} no={no} area={area} f={geo.m.f} sel={sel === no.id} realce={realce === no.id} apontada={apontada} halo={halo} /> : null;
      })}
      <circle className="halo-c" cx={d1(geo.cx)} cy={d1(geo.cy)} r={d1(geo.m.Rc * 2.2)} fill={halo} />
      <circle className="soma-c" cx={d1(geo.cx)} cy={d1(geo.cy)} r={d1(geo.m.Rc)} />
    </>
  );
}

function Neuronio({ no, area, f, sel, realce, apontada, halo }: { no: NoDaRede; area: RetratoArea; f: number; sel: boolean; realce: boolean; apontada: string | null; halo: string }) {
  const viva = area.vivas > 0;
  const impulso = viva ? impulsoDe(no.id, no.ax.comprimento, area.vivas, f) : null;
  const estados = new Map(area.tabelas.map((t) => [t.chave, estadoDaPonta(t)]));
  const pontas = no.pontas.map((p) => ({ ...p, estado: estados.get(p.chave) ?? "parado" }));
  const X = d1(no.x);
  const Y = d1(no.y);
  return (
    <g className={cx("area", viva ? "viva" : "parada", area.total === 0 && "vazia", sel && "sel", realce && "realce")}>
      <path className="trilho" d={no.ax.linha} />
      <path className="axonio" d={no.ax.fita} />
      {impulso && (
        <>
          <path
            className="impulso cauda"
            d={no.ax.linha}
            style={{ strokeDasharray: impulso.tracoCauda, animationDuration: `${impulso.duracao}s`, "--de": `${impulso.deCauda}px`, "--ate": `${impulso.ateCauda}px` } as CSSProperties}
          />
          <path
            className="impulso cabeca"
            d={no.ax.linha}
            style={{ strokeDasharray: impulso.tracoCabeca, animationDuration: `${impulso.duracao}s`, "--de": `${impulso.deCabeca}px`, "--ate": `${impulso.ateCabeca}px` } as CSSProperties}
          />
        </>
      )}
      <circle
        className="sinapse"
        cx={d1(no.ax.B[0])}
        cy={d1(no.ax.B[1])}
        r={d1(no.ax.rb)}
        style={impulso ? { animationName: `cerebro-faisca${impulso.faisca}`, animationDuration: `${impulso.duracao}s`, animationDelay: `${impulso.atrasoFaisca}s` } : undefined}
      />
      {ORDEM_DOS_TRACOS.map((estado) => pontas.filter((p) => p.estado === estado).map((p) => <path key={p.chave} className={`dend ${estado}`} d={p.d} />))}
      {viva && <circle className="halo" cx={X} cy={Y} r={d1(no.r * 2.3)} fill={halo} />}
      <circle className="anel-sel" cx={X} cy={Y} r={d1(no.r + 5.5)} />
      <circle className="soma" cx={X} cy={Y} r={d1(no.r)} />
      <circle className="nucleo" cx={X} cy={Y} r={d1(Math.max(2.6, no.r * 0.3))} />
      {pontas.map((p) => (
        <Fragment key={p.chave}>
          {p.estado === "vivo" && <circle className="halo-p" cx={d1(p.x)} cy={d1(p.y)} r={d1(p.rp * 2.7)} fill={halo} />}
          <circle className={cx("ponta", p.estado, apontada === p.chave && "apontada")} cx={d1(p.x)} cy={d1(p.y)} r={d1(p.rp)} />
        </Fragment>
      ))}
    </g>
  );
}
