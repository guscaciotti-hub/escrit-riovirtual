"use client";

import Link from "next/link";
import {
  type CSSProperties,
  Suspense,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { IconArrowRight, IconX } from "@tabler/icons-react";
import type { Bloco, ConexaoEntreSalas, LeituraReator, Status } from "@/lib/reator";
import { lerBlocosDoReator } from "@/server/cerebro-acoes";
import { NOME_TIPO_REGISTRO } from "@/lib/sala-texto";
import { TelaDeFalhaCurta } from "./falha";
import { contornoDoCampo, inicioDoCampo, medidasDoAnel, RAZAO_ROTULO } from "./anel";
import { montarGrafo } from "./grafo";
import { Nucleo } from "./nucleo";

const NOME_STATUS: Record<Status, string> = {
  ideia: "ideia",
  em_teste: "em teste",
  validado: "validado",
  pausado: "pausado",
  abandonado: "abandonado",
};

function Palco({ blocos, conexoes, aberto, aoAbrir, toque }: { blocos: Bloco[] | null; conexoes?: ConexaoEntreSalas[]; aberto: number | null; aoAbrir: (id: number) => void; toque: number }) {
  const palco = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    const observador = new ResizeObserver(([e]) => e && setTamanho({ w: e.contentRect.width, h: e.contentRect.height }));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);
  const lista = blocos ?? [];
  const n = Math.max(lista.length, 1);
  const { cx, cy, R, r, estreito } = medidasDoAnel(tamanho.w, tamanho.h);
  const folga = Math.min(0.03, 6 / Math.max(R, 1)); // espaço entre um campo e outro, em radianos
  const meio = R * RAZAO_ROTULO;
  const largura = Math.min(estreito ? 120 : 200, ((2 * Math.PI * meio) / n) * 0.7);
  const alturaDoTexto = estreito ? 8 : 10;
  const grafo = useMemo(() => (blocos ? montarGrafo(blocos, conexoes ?? []) : null), [blocos, conexoes]);
  const indiceAberto = lista.findIndex((b) => b.id === aberto);
  const rotulos = useRef<(HTMLElement | null)[]>([]);
  const abrirPorIndice = (i: number) => {
    const b = lista[i];
    if (b) aoAbrir(b.id);
  };

  return (
    <div className="reator-palco" ref={palco}>
      <Nucleo toque={toque} campos={lista.length} ativo={indiceAberto >= 0 ? indiceAberto : null} rotulos={rotulos} aoCampo={abrirPorIndice} grafo={grafo} />
      {tamanho.w > 0 && (
        <svg className="reator-anel" width={tamanho.w} height={tamanho.h} aria-hidden="true">
          <defs>
            <filter id="anel-brilho" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="anel-campo" cx={cx} cy={cy} r={R} gradientUnits="userSpaceOnUse">
              <stop offset={r / R} stopColor="#2a5bff" stopOpacity="0.16" />
              <stop offset="1" stopColor="#0f1b3d" stopOpacity="0.7" />
            </radialGradient>
          </defs>
          {/* régua girando por fora e tracejado girando por dentro */}
          <g className="anel-gira" style={{ transformOrigin: `${cx}px ${cy}px` }}>
            <circle cx={cx} cy={cy} r={R + 14} className="anel-regua" />
          </g>
          <g className="anel-gira-volta" style={{ transformOrigin: `${cx}px ${cy}px` }}>
            <circle cx={cx} cy={cy} r={r - 16} className="anel-tracejado" />
          </g>
          {/* os campos */}
          {lista.map((bloco, i) => {
            const a0 = inicioDoCampo(i, n) + folga;
            const a1 = inicioDoCampo(i + 1, n) - folga;
            return (
              <path
                key={bloco.id}
                d={contornoDoCampo(cx, cy, R, r, a0, a1)}
                className={bloco.id === aberto ? "anel-campo ativo" : "anel-campo"}
                onClick={(e) => {
                  e.stopPropagation();
                  aoAbrir(bloco.id);
                }}
              />
            );
          })}
          {/* as bordas do anel e os traços que separam os campos */}
          <g filter="url(#anel-brilho)">
            <circle cx={cx} cy={cy} r={R} className="anel-borda" />
            <circle cx={cx} cy={cy} r={r} className="anel-borda" />
            {lista.map((_, i) => {
              const a = inicioDoCampo(i, n);
              return <line key={i} x1={cx + Math.cos(a) * (r - 12)} y1={cy + Math.sin(a) * (r - 12)} x2={cx + Math.cos(a) * (R + 18)} y2={cy + Math.sin(a) * (R + 18)} className="anel-traco" />;
            })}
          </g>
          {/* feixe de energia do núcleo até o campo aberto */}
          {indiceAberto >= 0 && (
            <g key={`${aberto}-${toque}`} className="anel-feixe" filter="url(#anel-brilho)">
              {(() => {
                const a = inicioDoCampo(indiceAberto, n) + Math.PI / n;
                return (
                  <>
                    <line x1={cx + Math.cos(a) * r * 0.25} y1={cy + Math.sin(a) * r * 0.25} x2={cx + Math.cos(a) * r} y2={cy + Math.sin(a) * r} />
                    <path d={contornoDoCampo(cx, cy, R, r, inicioDoCampo(indiceAberto, n) + folga, inicioDoCampo(indiceAberto + 1, n) - folga)} className="anel-onda" />
                  </>
                );
              })()}
            </g>
          )}
        </svg>
      )}
      {tamanho.w > 0 &&
        lista.map((bloco, i) => {
          const a = inicioDoCampo(i, n) + Math.PI / n;
          // o nome corre em arco pela faixa de fora; na metade de baixo o arco vira para o texto ficar de pé
          const deCima = Math.sin(a) < 0.01;
          const giro = deCima ? a + Math.PI / 2 : a - Math.PI / 2;
          const meioArco = largura / 2 / Math.max(meio, 1);
          const flecha = meio * (1 - Math.cos(meioArco));
          const altura = Math.ceil(flecha + alturaDoTexto + 6);
          const x = meio * Math.sin(meioArco);
          const y = deCima ? flecha / 2 : -flecha / 2;
          const arco = `M ${-x} ${y} A ${meio} ${meio} 0 0 ${deCima ? 1 : 0} ${x} ${y}`;
          return (
            <button
              key={bloco.id}
              ref={(el) => {
                rotulos.current[i] = el;
              }}
              type="button"
              className={estreito ? "reator-bloco compacto" : "reator-bloco"}
              data-bloco={bloco.nome}
              aria-pressed={bloco.id === aberto}
              style={{ left: cx + Math.cos(a) * meio, top: cy + Math.sin(a) * meio, width: largura, height: altura, transform: `translate(-50%, -50%) rotate(${giro}rad)` }}
              onClick={(e) => {
                e.stopPropagation();
                aoAbrir(bloco.id);
              }}
            >
              <svg className="rb-arco" viewBox={`${-largura / 2} ${-altura / 2} ${largura} ${altura}`} aria-hidden="true">
                <path id={`rb-arco-${bloco.id}`} d={arco} fill="none" />
                <text dominantBaseline="middle" style={{ fontSize: alturaDoTexto }}>
                  <textPath href={`#rb-arco-${bloco.id}`} startOffset="50%" textAnchor="middle">
                    {bloco.nome.toUpperCase()}
                    <tspan className="rb-arco-numero">{`  ${bloco.principal.valor}`}</tspan>
                  </textPath>
                </text>
              </svg>
              <span className="rb-nome">{bloco.nome}</span>
              <span className="rb-numero">{bloco.principal.valor}</span>
              <span className="rb-rotulo">{bloco.principal.rotulo}</span>
              <span className="rb-data">{bloco.ultimoRegistro ? `último registro ${bloco.ultimoRegistro}` : "sem registro ainda"}</span>
            </button>
          );
        })}
      {blocos === null && <p className="reator-lendo">Lendo os blocos…</p>}
    </div>
  );
}

function PainelDoBloco({
  bloco,
  aoFechar,
}: {
  bloco: Bloco;
  aoFechar: () => void;
}) {
  const salaNoEscritorio = bloco.salasDoEscritorio[0];
  return (
    <section className="reator-painel" aria-labelledby="reator-painel-titulo">
      <div className="rp-topo">
        <p className="sobre">Bloco</p>
        <button
          type="button"
          className="rp-fechar"
          aria-label="Fechar"
          onClick={aoFechar}
        >
          <IconX className="ico" aria-hidden="true" />
        </button>
      </div>
      <h2 className="rp-titulo" id="reator-painel-titulo" tabIndex={-1}>
        {bloco.nome}
      </h2>
      <p className="rp-principal">
        <strong>{bloco.principal.valor}</strong> {bloco.principal.rotulo}
        <span>
          {bloco.ultimoRegistro
            ? ` · último registro ${bloco.ultimoRegistro}`
            : " · sem registro ainda"}
        </span>
      </p>

      {bloco.numeros.length > 0 && (
        <dl className="rp-numeros">
          {bloco.numeros.map((n) => (
            <div key={n.rotulo}>
              <dt>{n.rotulo}</dt>
              <dd>{n.valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {bloco.caminho && (
        <p className="rp-caminho" data-caminho={bloco.caminho.noCaminho ? "no" : "abaixo"}>
          {bloco.caminho.texto}
        </p>
      )}

      {bloco.frentes.length > 0 && (
        <>
          <h3 className="rp-secao">Frentes</h3>
          <ul className="rp-frentes">
            {bloco.frentes.map((f, i) => (
              <li key={f.nome} style={{ "--i": i } as CSSProperties}>
                <span className="rp-frente-nome">{f.nome}</span>
                {f.status && (
                  <span className="rp-status" data-status={f.status}>
                    {NOME_STATUS[f.status]}
                  </span>
                )}
                {f.chats.length > 1 && (
                  <span className="rp-frente-chats">{f.chats.join(", ")}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {salaNoEscritorio && (
        <Link
          className="botao botao-principal rp-escritorio"
          href={`/escritorio?sala=${encodeURIComponent(salaNoEscritorio)}`}
        >
          Abrir no escritório
          <IconArrowRight className="ico" aria-hidden="true" />
        </Link>
      )}

      <h3 className="rp-secao">O que entra aqui</h3>
      <ul className="rp-fontes">
        {bloco.fontes.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>

      {bloco.salas.length > 0 && (
        <>
          <h3 className="rp-secao">Salas</h3>
          <ul className="rp-salas">
            {bloco.salas.map((s) => (
              <li key={s.id}>
                <Link href={`/salas/${s.id}`}>{s.nome}</Link>
                <span>
                  {s.registros} {s.registros === 1 ? "registro" : "registros"}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="rp-secao">Chats e agentes ({bloco.participantes.length})</h3>
      {bloco.participantes.length === 0 ? (
        <p className="rp-vazio">Nenhum chat ligado a este bloco ainda.</p>
      ) : (
        <ul className="rp-chats">
          {bloco.participantes.map((p, i) => (
            <li key={`${p.nome}-${i}`} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <span className="rp-chat-topo">
                <span className="rp-chat-nome">{p.nome}</span>
                {p.status && (
                  <span className="rp-status" data-status={p.status}>
                    {NOME_STATUS[p.status]}
                  </span>
                )}
              </span>
              <span className="rp-chat-onde">
                {p.sala}
                {p.mesa ? ` · mesa ${p.mesa}` : ""}
                {p.origens.length > 0 ? ` · origem ${p.origens.join(", ")}` : ""}
              </span>
              <span className="rp-chat-numeros">
                {p.registros} {p.registros === 1 ? "registro" : "registros"} · {p.pendencias} {p.pendencias === 1 ? "pendência" : "pendências"}
                {p.ultimoRegistro ? ` · último ${p.ultimoRegistro}` : " · nenhum registro ainda"}
              </span>
              {p.link ? (
                <a className="rp-chat-link" href={p.link} target="_blank" rel="noopener noreferrer">
                  Abrir chat
                </a>
              ) : (
                <span className="rp-chat-sem">sem link do chat ainda</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <h3 className="rp-secao">Registros</h3>
      {bloco.registros.length === 0 ? (
        <p className="rp-vazio">Nenhum registro neste bloco ainda.</p>
      ) : (
        <ul className="rp-registros">
          {bloco.registros.map((r, i) => (
            <li key={r.id} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <span className="rp-reg-topo">
                <span className="rp-tipo" data-tipo={r.tipo}>
                  {NOME_TIPO_REGISTRO[r.tipo]}
                </span>
                {r.quando}
                {r.origem && <span className="rp-origem">{r.origem}</span>}
              </span>
              {r.texto}
            </li>
          ))}
        </ul>
      )}
      {bloco.avisos.map((a) => (
        <p key={a} className="rp-aviso">
          {a}
        </p>
      ))}
    </section>
  );
}

function Lido({
  leitura,
  aberto,
  aoAbrir,
  aoFechar,
  toque,
}: {
  leitura: Promise<LeituraReator>;
  aberto: number | null;
  toque: number;
  aoAbrir: (id: number) => void;
  aoFechar: () => void;
}) {
  const lido = use(leitura);
  if (!lido.ok) return <TelaDeFalhaCurta falha={lido.falha} />;
  const bloco = lido.blocos.find((b) => b.id === aberto) ?? null;
  return (
    <>
      <Palco
        blocos={lido.blocos}
        conexoes={lido.conexoes}
        aberto={bloco?.id ?? null}
        aoAbrir={aoAbrir}
        toque={toque}
      />
      <aside className={bloco ? "reator-lateral aberto" : "reator-lateral"}>
        {bloco && <PainelDoBloco key={`${bloco.id}-${toque}`} bloco={bloco} aoFechar={aoFechar} />}
      </aside>
    </>
  );
}

// Uma leitura dos blocos por leitura da página: quando o Cérebro se atualiza
// (o retrato muda), o Reator lê de novo; trocar de vista não lê outra vez.
const leituras = new WeakMap<object, Promise<LeituraReator>>();
function leituraDe(chave: object) {
  let p = leituras.get(chave);
  if (!p) {
    p = lerBlocosDoReator().catch(() => ({
      ok: false as const,
      falha: {
        tipo: "sem-conexao" as const,
        titulo: "Não deu para ler os blocos agora.",
        detalhes: ["A conexão caiu no meio da leitura."],
        tentadoEmHora: "",
      },
    }));
    leituras.set(chave, p);
  }
  return p;
}

const nadaMuda = () => () => {};

/**
 * O Reator: o núcleo de energia no centro e, no anel em volta, um campo para
 * cada bloco. Tocar num campo acende o campo, dá um pulso no núcleo, solta um
 * feixe até o campo e abre o painel com o que tem dentro.
 */
export function Reator({ chave }: { chave: object }) {
  // a leitura começa no navegador; no servidor sai só o palco vazio
  const noNavegador = useSyncExternalStore(
    nadaMuda,
    () => true,
    () => false,
  );
  const [aberto, setAberto] = useState<number | null>(null);
  // conta os toques: cada um dá um pulso no núcleo e reabre o painel animado
  const [toque, setToque] = useState(0);
  const abrir = (id: number) => {
    setAberto(id);
    setToque((t) => t + 1);
  };
  useEffect(() => {
    if (aberto === null) return;
    const aoTeclar = (e: KeyboardEvent) =>
      e.key === "Escape" && setAberto(null);
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);
  return (
    <section
      className="reator"
      aria-label="Reator: o núcleo e os blocos em volta"
      onClick={() => setAberto(null)}
    >
      <h1 className="so-leitor">
        Reator: os blocos do trabalho em volta do núcleo
      </h1>
      <Suspense
        fallback={<Palco blocos={null} aberto={null} aoAbrir={() => {}} toque={0} />}
      >
        {noNavegador && (
          <Lido
            leitura={leituraDe(chave)}
            aberto={aberto}
            aoAbrir={abrir}
            aoFechar={() => setAberto(null)}
            toque={toque}
          />
        )}
      </Suspense>
    </section>
  );
}
