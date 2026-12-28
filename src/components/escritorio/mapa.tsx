"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as EventoPonteiro } from "react";
import { IconArrowsMinimize, IconMinus, IconPlus } from "@tabler/icons-react";
import mapa from "@/mapa/escritorio.json";
import type { Boneco, LigacaoEntreSalas } from "@/lib/escritorio";

/** Folha com um boneco por linha (você na primeira): parado olhando para baixo e para cima. */
const BONECOS = "Bonecos_32x32.png";

interface Conjunto {
  firstgid: number;
  image: string;
  columns: number;
}
interface Propriedade {
  name: string;
  value: unknown;
}
interface Objeto {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  properties?: Propriedade[];
}
type Camada = { type: "tilelayer"; name: string; data: number[] } | { type: "objectgroup"; name: string; objects: Objeto[] };

const camadas = mapa.layers as Camada[];
const objetos = (nome: string) => camadas.flatMap((c) => (c.type === "objectgroup" && c.name === nome ? c.objects : []));
const propriedade = (o: Objeto, nome: string) => o.properties?.find((p) => p.name === nome)?.value;
const LUGARES = objetos("lugares");
const SALAS = objetos("salas");
const { width: COLUNAS, height: LINHAS, tilewidth: T } = mapa;
const LARGURA = COLUNAS * T;
const ALTURA = LINHAS * T;
const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(4)}%`;

/** Ordem de desenho: quem olha para baixo fica atrás de "sobre"; quem olha para cima, atrás de "frente". */
const GRUPOS_DE_CAMADAS = [["chao", "paredes", "moveis"], ["sobre"], ["frente"]] as const;

function carregar(nome: string): Promise<HTMLImageElement> {
  return new Promise((pronto, falhou) => {
    const img = new Image();
    img.onload = () => pronto(img);
    img.onerror = () => falhou(new Error(nome));
    img.src = `/arte/${encodeURIComponent(nome)}`;
  });
}

export function textoDoSinal(b: Boneco): string {
  if (b.diasParado === null) return "sem registro ainda";
  if (b.diasParado === 0) return "registro hoje";
  return b.diasParado === 1 ? "1 dia sem registro" : `${b.diasParado} dias sem registro`;
}

export interface Sentado {
  boneco: Boneco;
  lugar: Objeto;
  olhaParaCima: boolean;
  /** Linha da folha de bonecos (a aparência). */
  linha: number;
}

/** Cada participante na próxima mesa livre da sala dele, na ordem do banco. Quem não cabe fica de fora do mapa. */
export function sentarBonecos(bonecos: Boneco[], linhasDaFolha: number): { sentados: Sentado[]; semMesa: Map<string, number> } {
  const porSala = new Map<string, Boneco[]>();
  for (const b of bonecos) porSala.set(b.sala, [...(porSala.get(b.sala) ?? []), b]);
  const usados = new Map<string, number>();
  const sentados: Sentado[] = [];
  let outros = 0;
  for (const lugar of LUGARES) {
    const sala = String(propriedade(lugar, "sala") ?? "");
    const k = usados.get(sala) ?? 0;
    const boneco = porSala.get(sala)?.[k];
    usados.set(sala, k + 1);
    if (!boneco) continue;
    // você (CEO) é a primeira linha da folha; os outros se revezam nas demais, vizinhos nunca iguais
    const linha = sala === "CEO" || linhasDaFolha < 2 ? 0 : 1 + (outros++ % (linhasDaFolha - 1));
    sentados.push({ boneco, lugar, olhaParaCima: propriedade(lugar, "olha") === "cima", linha });
  }
  const semMesa = new Map<string, number>();
  for (const [sala, lista] of porSala) {
    const sobra = lista.length - (usados.get(sala) ?? 0);
    if (sobra > 0) semMesa.set(sala, sobra);
  }
  return { sentados, semMesa };
}

function BonecoNoMapa({ s, linhas, aoTocar, escolhido }: { s: Sentado; linhas: number; aoTocar: (b: Boneco) => void; escolhido: boolean }) {
  const { boneco, lugar } = s;
  const eu = boneco.sala === "CEO";
  const estilo = {
    left: pct(lugar.x, LARGURA),
    top: pct(lugar.y, ALTURA),
    width: pct(T, LARGURA),
    height: pct(2 * T, ALTURA),
    "--linha": s.linha,
    "--linhas": Math.max(linhas, 1),
    "--coluna": s.olhaParaCima ? 1 : 0,
    "--atraso": `${-((boneco.id * 0.73) % 3).toFixed(2)}s`,
  } as CSSProperties;
  return (
    <button
      type="button"
      className="boneco"
      data-boneco={boneco.id}
      data-sinal={boneco.sinal ?? undefined}
      data-desempenho={boneco.desempenho ?? undefined}
      data-escolhido={escolhido || undefined}
      style={estilo}
      onClick={(e) => {
        e.stopPropagation();
        aoTocar(boneco);
      }}
      aria-label={eu ? `${boneco.nome}, minha mesa: abrir o painel geral` : `${boneco.nome}, ${boneco.sala}${boneco.mesa ? `, mesa ${boneco.mesa}` : ""}: ${textoDoSinal(boneco)}`}
    >
      <span className="boneco-corpo" aria-hidden="true" />
      <span className="boneco-nome" aria-hidden="true">
        {eu ? "Minha mesa" : boneco.nome}
      </span>
      {(boneco.sinal === "atencao" || boneco.sinal === "parado") && (
        <span className="zzz" data-sinal={boneco.sinal} aria-hidden="true">
          z<span>z</span>
          <span>z</span>
        </span>
      )}
    </button>
  );
}

/**
 * O mapa do escritório: as camadas do arquivo do Tiled (src/mapa/escritorio.json)
 * desenhadas em três canvas, com os bonecos entre elas, as placas das salas e
 * as linhas pontilhadas entre salas que conversam. Dá para aproximar, afastar
 * e arrastar.
 */
export function Mapa({ bonecos, ligacoes, aoTocar, escolhido = null }: { bonecos: Boneco[]; ligacoes: LigacaoEntreSalas[]; aoTocar: (b: Boneco) => void; escolhido?: number | null }) {
  const telas = useRef<(HTMLCanvasElement | null)[]>([]);
  const rolagem = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<"lendo" | "pronto" | "sem-arte" | "sem-bonecos">("lendo");
  const [linhasDaFolha, setLinhasDaFolha] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null);
  const { sentados, semMesa } = useMemo(() => sentarBonecos(bonecos, linhasDaFolha), [bonecos, linhasDaFolha]);

  useEffect(() => {
    let vivo = true;
    const conjuntos = [...(mapa.tilesets as Conjunto[])].sort((a, b) => b.firstgid - a.firstgid);
    Promise.all([Promise.all(conjuntos.map((c) => carregar(c.image))), carregar(BONECOS).catch(() => null)]).then(
      ([imagens, folha]) => {
        if (!vivo) return;
        GRUPOS_DE_CAMADAS.forEach((grupo, g) => {
          const ctx = telas.current[g]?.getContext("2d");
          if (!ctx) return;
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, LARGURA, ALTURA);
          for (const camada of camadas) {
            if (camada.type !== "tilelayer" || !(grupo as readonly string[]).includes(camada.name)) continue;
            camada.data.forEach((gid, i) => {
              if (!gid) return;
              const k = conjuntos.findIndex((c) => gid >= c.firstgid);
              const conjunto = conjuntos[k];
              const imagem = imagens[k];
              if (!conjunto || !imagem) return;
              const n = gid - conjunto.firstgid;
              ctx.drawImage(imagem, (n % conjunto.columns) * T, Math.floor(n / conjunto.columns) * T, T, T, (i % COLUNAS) * T, Math.floor(i / COLUNAS) * T, T, T);
            });
          }
        });
        if (folha) setLinhasDaFolha(Math.max(1, Math.floor(folha.naturalHeight / (2 * T))));
        setEstado(folha ? "pronto" : "sem-bonecos");
      },
      () => vivo && setEstado("sem-arte"),
    );
    return () => {
      vivo = false;
    };
  }, []);

  // zoom inicial: o mapa inteiro na largura da tela, sem ficar pequeno demais no celular
  const ajustar = () => {
    const w = rolagem.current?.clientWidth ?? LARGURA;
    setZoom(Math.min(2, Math.max(0.5, w / LARGURA)));
  };
  useLayoutEffect(() => {
    if (zoom === null) ajustar();
  });

  // arrastar para mover (mouse ou dedo); toque sem arraste continua sendo clique
  const arraste = useRef<{ x: number; y: number; esq: number; topo: number; moveu: boolean } | null>(null);
  const aoApertar = (e: EventoPonteiro<HTMLDivElement>) => {
    const el = rolagem.current;
    if (!el || e.button !== 0) return;
    arraste.current = { x: e.clientX, y: e.clientY, esq: el.scrollLeft, topo: el.scrollTop, moveu: false };
  };
  const aoMover = (e: EventoPonteiro<HTMLDivElement>) => {
    const a = arraste.current;
    const el = rolagem.current;
    if (!a || !el) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (!a.moveu && Math.hypot(dx, dy) < 6) return;
    if (!a.moveu) el.setPointerCapture(e.pointerId);
    a.moveu = true;
    el.scrollLeft = a.esq - dx;
    el.scrollTop = a.topo - dy;
  };
  const aoSoltar = (e: EventoPonteiro<HTMLDivElement>) => {
    const a = arraste.current;
    arraste.current = null;
    if (a?.moveu) {
      e.preventDefault();
      // o clique que vem depois de arrastar não abre nada
      const cancelar = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener("click", cancelar, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", cancelar, { capture: true }), 50);
    }
  };
  const mudarZoom = (fator: number) => {
    const el = rolagem.current;
    const atual = zoom ?? 1;
    const novo = Math.min(3, Math.max(0.3, atual * fator));
    if (el) {
      // mantém o centro da vista no lugar
      const cx = (el.scrollLeft + el.clientWidth / 2) / atual;
      const cy = (el.scrollTop + el.clientHeight / 2) / atual;
      requestAnimationFrame(() => {
        el.scrollLeft = cx * novo - el.clientWidth / 2;
        el.scrollTop = cy * novo - el.clientHeight / 2;
      });
    }
    setZoom(novo);
  };

  const centroDaSala = (nome: string) => {
    const s = SALAS.find((o) => propriedade(o, "sala") === nome);
    return s ? { x: s.x + s.width / 2, y: s.y + s.height / 2 } : null;
  };
  const desenhado = estado === "pronto" || estado === "sem-bonecos";
  const z = zoom ?? 1;

  return (
    <div className="mapa-caixa">
      <div className="mapa-zoom" role="group" aria-label="Zoom do mapa">
        <button type="button" onClick={() => mudarZoom(1 / 1.25)} aria-label="Afastar">
          <IconMinus size={16} aria-hidden="true" />
        </button>
        <span aria-live="polite">{Math.round(z * 100)}%</span>
        <button type="button" onClick={() => mudarZoom(1.25)} aria-label="Aproximar">
          <IconPlus size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={ajustar} aria-label="Ver o escritório inteiro">
          <IconArrowsMinimize size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="mapa-rolagem" ref={rolagem} onPointerDown={aoApertar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={() => (arraste.current = null)}>
        <div className="mapa" data-mapa={estado} style={{ width: LARGURA * z, height: ALTURA * z }}>
          {GRUPOS_DE_CAMADAS.map((grupo, g) => (
            <canvas
              key={grupo.join("-")}
              ref={(el) => {
                telas.current[g] = el;
              }}
              className={`mapa-camada mapa-camada-${g}`}
              width={LARGURA}
              height={ALTURA}
              {...(g === 0 ? { role: "img", "aria-label": "Mapa do escritório com as salas e um boneco por chat" } : { "aria-hidden": true })}
            />
          ))}
          {estado === "pronto" && (
            <>
              <div className="mapa-bonecos mapa-bonecos-baixo">
                {sentados.filter((s) => !s.olhaParaCima).map((s) => <BonecoNoMapa key={s.boneco.id} s={s} linhas={linhasDaFolha} aoTocar={aoTocar} escolhido={s.boneco.id === escolhido} />)}
              </div>
              <div className="mapa-bonecos mapa-bonecos-cima">
                {sentados.filter((s) => s.olhaParaCima).map((s) => <BonecoNoMapa key={s.boneco.id} s={s} linhas={linhasDaFolha} aoTocar={aoTocar} escolhido={s.boneco.id === escolhido} />)}
              </div>
            </>
          )}
          {desenhado && (
            <>
              <svg className="mapa-ligacoes" viewBox={`0 0 ${LARGURA} ${ALTURA}`} aria-hidden="true">
                {ligacoes.map((l) => {
                  const a = centroDaSala(l.de);
                  const b = centroDaSala(l.para);
                  if (!a || !b) return null;
                  return <line key={`${l.de}-${l.para}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-ligacao={`${l.de}→${l.para}`} />;
                })}
              </svg>
              {SALAS.map((s) => {
                const sala = String(propriedade(s, "sala") ?? "");
                const primeira = SALAS.find((o) => propriedade(o, "sala") === sala) === s;
                const sobra = primeira ? semMesa.get(sala) : undefined;
                return (
                  <span key={s.name} className="placa" data-sala={s.name} style={{ left: pct(s.x + T * 0.6, LARGURA), top: pct(s.y + T * 0.15, ALTURA) }}>
                    {s.name}
                    {sobra ? <small> +{sobra} sem mesa</small> : null}
                  </span>
                );
              })}
            </>
          )}
          {estado === "pronto" &&
            sentados
              .filter((s) => s.boneco.id === escolhido)
              .map((s) => (
                <span key="etiqueta" className="boneco-etiqueta" aria-hidden="true" style={{ left: pct(s.lugar.x + T / 2, LARGURA), top: pct(s.lugar.y, ALTURA) }}>
                  {s.boneco.sala === "CEO" ? "Minha mesa" : s.boneco.nome}
                </span>
              ))}
          {estado === "sem-arte" && (
            <p className="mapa-aviso" role="alert">
              A arte do escritório ainda não está na pasta privada <strong>escritorio-arte</strong> do Supabase.
            </p>
          )}
          {estado === "sem-bonecos" && (
            <p className="mapa-aviso mapa-aviso-canto" role="alert">
              Falta o arquivo <strong>{BONECOS}</strong> na pasta escritorio-arte do Supabase.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
