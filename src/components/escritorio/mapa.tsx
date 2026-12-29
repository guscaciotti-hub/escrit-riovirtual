"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as EventoPonteiro } from "react";
import { IconArrowsMinimize, IconInfoCircle, IconMinus, IconPlus } from "@tabler/icons-react";
import type { Boneco, ClienteNaSala, LigacaoEntreSalas, PlacaDaSala } from "@/lib/escritorio";
import { FOLHAS, montarPlanta, T, type Lugar, type NomeDaCamada, type Planta } from "@/lib/planta";

/** Folha com um boneco por linha (você na primeira): parado olhando para baixo e para cima. */
const BONECOS = "Bonecos_32x32.png";

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(4)}%`;

/** Ordem de desenho: quem olha para baixo fica atrás de "sobre"; quem olha para cima, atrás de "frente". */
const GRUPOS_DE_CAMADAS: readonly (readonly NomeDaCamada[])[] = [["chao", "paredes", "moveis"], ["sobre"], ["frente"]];

function carregar(nome: string): Promise<HTMLImageElement> {
  return new Promise((pronto, falhou) => {
    const img = new Image();
    img.onload = () => pronto(img);
    img.onerror = () => falhou(new Error(nome));
    img.src = `/arte/${encodeURIComponent(nome)}`;
  });
}

/** O selo curto da etapa (gravada pelo James) que o boneco mostra na sala. */
const ETAPA_CURTA = { ideia: "ideia", em_teste: "em teste", validado: "validado", pausado: "pausado", abandonado: "abandonado" } as const;

export function textoDoSinal(b: Boneco): string {
  if (b.diasParado === null) return "sem registro ainda";
  if (b.diasParado === 0) return "registro hoje";
  return b.diasParado === 1 ? "1 dia sem registro" : `${b.diasParado} dias sem registro`;
}

export interface Sentado {
  boneco: Boneco;
  lugar: Lugar;
  olhaParaCima: boolean;
  /** Linha da folha de bonecos (a aparência). */
  linha: number;
  /** Sentado como convidado nesta sala (a sala principal dele é outra). */
  convidado?: boolean;
}

/** Cada boneco na sala dele e, como convidado, nas salas para onde foi chamado. */
function ocupantes(bonecos: Boneco[]): { boneco: Boneco; sala: string; convidado: boolean }[] {
  const lista = bonecos.map((boneco) => ({ boneco, sala: boneco.sala, convidado: false }));
  for (const b of bonecos) for (const sala of b.convidadoEm ?? []) if (sala !== b.sala) lista.push({ boneco: b, sala, convidado: true });
  return lista;
}

const chaveDe = (s: Sentado) => (s.convidado ? `${s.boneco.id}@${s.lugar.sala}` : String(s.boneco.id));

/** Quantos bonecos há em cada sala: é o que a planta usa para pôr uma mesa para cada um. */
export function contarPorSala(bonecos: Boneco[]): Record<string, number> {
  const quantos: Record<string, number> = {};
  for (const o of ocupantes(bonecos)) quantos[o.sala] = (quantos[o.sala] ?? 0) + 1;
  return quantos;
}

/** Cada participante na próxima mesa livre da sala dele, na ordem do banco. Quem não cabe fica de fora do mapa. */
export function sentarBonecos(bonecos: Boneco[], linhasDaFolha: number, lugares: Lugar[]): { sentados: Sentado[]; semMesa: Map<string, number> } {
  // os principais primeiro, os convidados depois
  const porSala = new Map<string, { boneco: Boneco; convidado: boolean }[]>();
  for (const o of ocupantes(bonecos).sort((a, b) => Number(a.convidado) - Number(b.convidado))) porSala.set(o.sala, [...(porSala.get(o.sala) ?? []), o]);
  const usados = new Map<string, number>();
  const sentados: Sentado[] = [];
  let outros = 0;
  for (const lugar of lugares) {
    const sala = lugar.sala;
    const k = usados.get(sala) ?? 0;
    const ocupante = porSala.get(sala)?.[k];
    usados.set(sala, k + 1);
    if (!ocupante) continue;
    const { boneco, convidado } = ocupante;
    // você (CEO) é a primeira linha da folha; os outros se revezam nas demais, vizinhos nunca iguais
    const linha = sala === "CEO" || linhasDaFolha < 2 ? 0 : 1 + (outros++ % (linhasDaFolha - 1));
    sentados.push({ boneco, lugar, olhaParaCima: lugar.olhaParaCima, linha, ...(convidado ? { convidado: true } : {}) });
  }
  const semMesa = new Map<string, number>();
  for (const [sala, lista] of porSala) {
    const sobra = lista.length - (usados.get(sala) ?? 0);
    if (sobra > 0) semMesa.set(sala, sobra);
  }
  return { sentados, semMesa };
}

function BonecoNoMapa({ s, linhas, aoTocar, escolhido, largura, altura }: { s: Sentado; linhas: number; aoTocar: (b: Boneco) => void; escolhido: boolean; largura: number; altura: number }) {
  const { boneco, lugar } = s;
  const eu = boneco.sala === "CEO";
  const estilo = {
    left: pct(lugar.x, largura),
    top: pct(lugar.y, altura),
    width: pct(T, largura),
    height: pct(2 * T, altura),
    "--linha": s.linha,
    "--linhas": Math.max(linhas, 1),
    "--coluna": s.olhaParaCima ? 1 : 0,
    "--atraso": `${-((boneco.id * 0.73) % 3).toFixed(2)}s`,
  } as CSSProperties;
  return (
    <button
      type="button"
      className="boneco"
      data-boneco={s.convidado ? undefined : boneco.id}
      data-boneco-convidado={s.convidado ? boneco.id : undefined}
      data-convidado={s.convidado || undefined}
      data-sinal={boneco.sinal ?? undefined}
      data-saude={boneco.saude}
      data-desempenho={boneco.desempenho ?? undefined}
      data-escolhido={escolhido || undefined}
      style={estilo}
      onClick={(e) => {
        e.stopPropagation();
        aoTocar(boneco);
      }}
      aria-label={eu && !s.convidado ? `${boneco.nome}, minha mesa: abrir o painel geral` : s.convidado ? `${boneco.nome}, convidado na sala ${lugar.sala} (sala principal: ${boneco.sala})` : `${boneco.nome}, ${boneco.sala}${boneco.mesa ? `, mesa ${boneco.mesa}` : ""}: ${textoDoSinal(boneco)}`}
    >
      <span className="boneco-corpo" aria-hidden="true" />
      {(boneco.sinal === "atencao" || boneco.sinal === "parado") && (
        <span className="zzz" data-sinal={boneco.sinal} aria-hidden="true">
          z<span>z</span>
          <span>z</span>
        </span>
      )}
    </button>
  );
}

/** Um cliente ativo sentado na cadeira dele da sala Clientes, com o logo (ou as iniciais) na cabeça. */
function ClienteNoMapa({
  c,
  lugar,
  linha,
  linhas,
  escolhido,
  largura,
  altura,
  arraste,
  aoApertar,
  aoMover,
  aoSoltar,
  aoTocar,
}: {
  c: ClienteNaSala;
  lugar: Lugar;
  linha: number;
  linhas: number;
  escolhido: boolean;
  largura: number;
  altura: number;
  arraste: { dx: number; dy: number } | null;
  aoApertar: (e: EventoPonteiro<HTMLButtonElement>) => void;
  aoMover: (e: EventoPonteiro<HTMLButtonElement>) => void;
  aoSoltar: (e: EventoPonteiro<HTMLButtonElement>) => void;
  aoTocar: () => void;
}) {
  const estilo = {
    left: pct(lugar.x + (arraste?.dx ?? 0), largura),
    top: pct(lugar.y + (arraste?.dy ?? 0), altura),
    width: pct(T, largura),
    height: pct(2 * T, altura),
    "--linha": linha,
    "--linhas": Math.max(linhas, 1),
    "--coluna": 0,
    "--atraso": `${-((c.posicao * 0.73) % 3).toFixed(2)}s`,
  } as CSSProperties;
  return (
    <button
      type="button"
      className="boneco boneco-cliente"
      data-cliente={c.id}
      data-posicao={c.posicao}
      data-escolhido={escolhido || undefined}
      data-arrastando={arraste ? true : undefined}
      style={estilo}
      onPointerDown={aoApertar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onClick={(e) => {
        e.stopPropagation();
        aoTocar();
      }}
      aria-label={`${c.nome}, cliente na cadeira ${c.posicao}: abrir o painel do cliente (arraste para outra cadeira)`}
    >
      <span className="boneco-corpo" aria-hidden="true" />
      <span className="logo-cliente" data-logo={c.logo ? "imagem" : "iniciais"} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c.logo ? <img src={c.logo} alt="" referrerPolicy="no-referrer" draggable={false} /> : c.iniciais}
      </span>
    </button>
  );
}

/** Desenha as camadas da planta nos três canvas, a partir das folhas já carregadas. */
function desenhar(telas: (HTMLCanvasElement | null)[], planta: Planta, imagens: HTMLImageElement[]) {
  const conjuntos = FOLHAS.map((f, k) => ({ ...f, imagem: imagens[k] })).sort((a, b) => b.firstgid - a.firstgid);
  const largura = planta.colunas * T;
  const altura = planta.linhas * T;
  GRUPOS_DE_CAMADAS.forEach((grupo, g) => {
    const ctx = telas[g]?.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, largura, altura);
    for (const nome of grupo)
      planta.camadas[nome].forEach((gid, i) => {
        if (!gid) return;
        const conjunto = conjuntos.find((c) => gid >= c.firstgid);
        if (!conjunto?.imagem) return;
        const n = gid - conjunto.firstgid;
        ctx.drawImage(conjunto.imagem, (n % conjunto.columns) * T, Math.floor(n / conjunto.columns) * T, T, T, (i % planta.colunas) * T, Math.floor(i / planta.colunas) * T, T, T);
      });
  });
}

/** O nome sempre à mostra em cima do boneco, com a bolinha da cor dele. */
function NomeDoBoneco({ s, largura, altura }: { s: Sentado; largura: number; altura: number }) {
  const { boneco, lugar } = s;
  return (
    <span
      className="boneco-rotulo"
      data-rotulo={s.convidado ? undefined : boneco.id}
      data-rotulo-convidado={s.convidado ? boneco.id : undefined}
      data-convidado={s.convidado || undefined}
      data-saude={boneco.saude}
      data-com-selo={(!s.convidado && boneco.etapa) || undefined}
      title={s.convidado ? `${boneco.nome} (convidado)` : boneco.etapa ? `${boneco.nome} · ${ETAPA_CURTA[boneco.etapa]}` : boneco.nome}
      style={{ left: pct(lugar.x + T / 2, largura), top: pct(lugar.y, altura) }}
    >
      <i aria-hidden="true" />
      {boneco.nome}
      {s.convidado && <em className="rotulo-convidado">convidado</em>}
      {!s.convidado && boneco.etapa && (
        <em className="rotulo-etapa" data-etapa={boneco.etapa}>
          {ETAPA_CURTA[boneco.etapa]}
        </em>
      )}
    </span>
  );
}

const NOME_DA_SAUDE = { verde: "verde", amarelo: "amarela", vermelho: "vermelha" } as const;

/** O nome da sala, com o "i" que explica a cor, e a placa de números na porta. */
function PlacasDaSala({ sala, placa, largura, altura, sobra, aoGerenciar }: { sala: Planta["salas"][number]; placa?: PlacaDaSala; largura: number; altura: number; sobra?: number; aoGerenciar?: (sala: string) => void }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <span className="sala-luz" data-sala-luz={sala.sala} data-saude={placa?.saude} aria-hidden="true" style={{ left: pct(sala.x, largura), top: pct(sala.y, altura), width: pct(sala.largura, largura), height: pct(sala.altura, altura) }} />
      <span className="placa" data-sala={sala.sala} data-saude={placa?.saude} style={{ left: pct(sala.x + T * 0.6, largura), top: pct(sala.y + T * 0.15, altura) }}>
        <i className="placa-luz" aria-hidden="true" />
        {aoGerenciar && sala.sala !== "Reunião" && sala.sala !== "Clientes" ? (
          <button type="button" className="placa-nome" data-gerenciar={sala.sala} title={`Gerenciar a sala ${sala.sala}`} onClick={(e) => (e.stopPropagation(), aoGerenciar(sala.sala))}>
            {sala.sala}
          </button>
        ) : (
          sala.sala
        )}
        {sobra ? <small> +{sobra} sem mesa</small> : null}
        {placa && (
          <button type="button" className="placa-info" aria-expanded={aberta} aria-label={`Por que a sala ${sala.sala} está ${NOME_DA_SAUDE[placa.saude]}`} onClick={(e) => (e.stopPropagation(), setAberta(!aberta))}>
            <IconInfoCircle size={13} aria-hidden="true" />
          </button>
        )}
        {placa && aberta && (
          <span className="placa-regra" role="note" onClick={(e) => e.stopPropagation()}>
            <strong>Sala {NOME_DA_SAUDE[placa.saude]}</strong>
            {placa.motivos.length > 0 && (
              <span className="placa-motivos">
                {placa.motivos.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </span>
            )}
            {placa.regra.map((r) => (
              <span key={r}>{r}</span>
            ))}
          </span>
        )}
      </span>
      {placa?.linhas && placa.linhas.length > 0 && (
        // dentro da sala, no canto direito: na porta não cabe
        <span className="placa-linhas" data-placa-linhas={sala.sala} style={{ left: pct(sala.x + sala.largura - 8.4 * T, largura), top: pct(sala.y + 2.3 * T, altura), width: pct(7.6 * T, largura) }}>
          <em>Últimas saídas</em>
          {placa.linhas.map((l, k) => (
            <span key={k} title={l}>
              {l}
            </span>
          ))}
        </span>
      )}
      {placa && placa.numeros.length > 0 && (
        <span className="placa-porta" data-placa-porta={sala.sala} data-saude={placa.saude} style={{ left: pct(sala.portaX, largura), top: pct(sala.portaY, altura) }}>
          {placa.numeros.map((n) => (
            <span key={n.rotulo} data-numero={n.rotulo} data-dentro={n.dentro === undefined ? undefined : String(n.dentro)}>
              <b>{n.valor}</b>
              {n.meta && <span className="placa-meta"> / {n.meta}</span>} {n.rotulo}
              {n.dentro !== undefined && (
                <i className="placa-sinal" aria-label={n.dentro ? "dentro da meta" : "fora da meta"}>
                  {n.dentro ? "✓" : "✗"}
                </i>
              )}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

/**
 * O mapa do escritório: a planta (src/lib/planta.ts, montada com uma mesa
 * por boneco) desenhada em três canvas, com os bonecos entre eles, o nome e a
 * bolinha de cada um, as placas das salas com a cor da saúde e as linhas
 * pontilhadas entre salas que conversam. Dá para aproximar, afastar e arrastar.
 */
export function Mapa({
  bonecos,
  ligacoes,
  placas = [],
  aoTocar,
  escolhido = null,
  naReuniao = [],
  aoTocarMesa,
  aoGerenciar,
  clientes = [],
  lugaresDeClientes = 0,
  clienteEscolhido = null,
  aoTocarCliente,
  aoMoverCliente,
}: {
  /** Os clientes ativos da sala Clientes, cada um na posição dele. */
  clientes?: ClienteNaSala[];
  lugaresDeClientes?: number;
  clienteEscolhido?: string | null;
  aoTocarCliente?: (c: ClienteNaSala) => void;
  /** Leva o cliente para outra cadeira; false: não gravou (volta para onde estava). */
  aoMoverCliente?: (id: string, posicao: number) => Promise<boolean>;
  bonecos: Boneco[];
  ligacoes: LigacaoEntreSalas[];
  placas?: PlacaDaSala[];
  aoTocar: (b: Boneco) => void;
  escolhido?: number | null;
  /** Ids de quem está sentado na mesa da Reunião agora (a moderadora primeiro). */
  naReuniao?: number[];
  aoTocarMesa?: () => void;
  /** Tocar no nome de uma sala abre o painel Gerenciar sala. */
  aoGerenciar?: (sala: string) => void;
}) {
  const telas = useRef<(HTMLCanvasElement | null)[]>([]);
  const rolagem = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<"lendo" | "pronto" | "sem-arte" | "sem-bonecos">("lendo");
  const [imagens, setImagens] = useState<HTMLImageElement[] | null>(null);
  const [linhasDaFolha, setLinhasDaFolha] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null);
  const contagem = JSON.stringify({ ...contarPorSala(bonecos), Clientes: lugaresDeClientes });
  const planta = useMemo(() => montarPlanta(JSON.parse(contagem) as Record<string, number>), [contagem]);
  const LARGURA = planta.colunas * T;
  const ALTURA = planta.linhas * T;
  const chaveDaReuniao = naReuniao.join(",");
  const { sentados, semMesa } = useMemo(() => {
    const r = sentarBonecos(bonecos, linhasDaFolha, planta.lugares);
    // durante uma reunião, os convocados saem da mesa deles e sentam em volta da mesa grande
    const ids = chaveDaReuniao ? chaveDaReuniao.split(",").map(Number) : [];
    const sentados = r.sentados.map((s) => {
      const k = s.convidado ? -1 : ids.indexOf(s.boneco.id);
      const lugar = k >= 0 ? planta.reuniao.lugares[k] : undefined;
      return lugar ? { ...s, lugar, olhaParaCima: lugar.olhaParaCima } : s;
    });
    return { sentados, semMesa: r.semMesa };
  }, [bonecos, linhasDaFolha, planta, chaveDaReuniao]);

  useEffect(() => {
    let vivo = true;
    Promise.all([Promise.all(FOLHAS.map((f) => carregar(f.image))), carregar(BONECOS).catch(() => null)]).then(
      ([folhas, folha]) => {
        if (!vivo) return;
        setImagens(folhas);
        if (folha) setLinhasDaFolha(Math.max(1, Math.floor(folha.naturalHeight / (2 * T))));
        setEstado(folha ? "pronto" : "sem-bonecos");
      },
      () => vivo && setEstado("sem-arte"),
    );
    return () => {
      vivo = false;
    };
  }, []);

  // redesenha quando a planta muda (um boneco entrou, saiu ou mudou de sala)
  useLayoutEffect(() => {
    if (imagens) desenhar(telas.current, planta, imagens);
  }, [imagens, planta]);

  // zoom inicial: o mapa inteiro na largura da tela, sem ficar pequeno demais no celular
  const ajustar = () => {
    const w = rolagem.current?.clientWidth ?? LARGURA;
    setZoom(Math.min(2, Math.max(0.5, w / LARGURA)));
  };
  useLayoutEffect(() => {
    if (zoom === null) ajustar();
  });

  // quando uma reunião começa, o mapa rola até a mesa grande para ver quem está sentado
  useEffect(() => {
    const el = rolagem.current;
    if (!chaveDaReuniao || !el) return;
    const t = setTimeout(() => {
      const zz = zoom ?? 1;
      const m = planta.reuniao.mesa;
      el.scrollTo({ left: Math.max(0, (m.x + m.largura / 2) * zz - el.clientWidth / 2), top: Math.max(0, (m.y + m.altura / 2) * zz - el.clientHeight / 2), behavior: "smooth" });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveDaReuniao]);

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
    const s = planta.salas.find((o) => o.sala === nome);
    return s ? { x: s.x + s.largura / 2, y: s.y + s.altura / 2 } : null;
  };
  const desenhado = estado === "pronto" || estado === "sem-bonecos";
  const z = zoom ?? 1;

  // ---- sala Clientes: arrastar um cliente para outra cadeira (os dois trocam se a cadeira tem alguém)
  const caixaDoMapa = useRef<HTMLDivElement>(null);
  const chaveDosClientes = clientes.map((c) => `${c.id}:${c.posicao}`).join(",");
  const [mudancas, setMudancas] = useState<{ base: string; pos: Record<string, number> }>({ base: "", pos: {} });
  const posDe = (c: ClienteNaSala) => (mudancas.base === chaveDosClientes ? mudancas.pos[c.id] : undefined) ?? c.posicao;
  const [arrastado, setArrastado] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const arrasteCliente = useRef<{ id: string; x: number; y: number; moveu: boolean } | null>(null);
  const cadeiraNoPonto = (clientX: number, clientY: number): number | null => {
    const r = caixaDoMapa.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    const px = ((clientX - r.left) / r.width) * LARGURA;
    const py = ((clientY - r.top) / r.height) * ALTURA;
    let melhor: { k: number; d: number } | null = null;
    planta.cadeiras.forEach((l, k) => {
      const d = Math.hypot(px - (l.x + T / 2), py - (l.y + T));
      if (d < 1.6 * T && (!melhor || d < melhor.d)) melhor = { k, d };
    });
    return melhor ? (melhor as { k: number }).k + 1 : null;
  };
  const cancelarProximoClique = () => {
    const cancelar = (c: MouseEvent) => {
      c.stopPropagation();
      c.preventDefault();
    };
    window.addEventListener("click", cancelar, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", cancelar, { capture: true }), 50);
  };
  const apertarCliente = (c: ClienteNaSala) => (e: EventoPonteiro<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.button !== 0 || !aoMoverCliente) return;
    // segura o ponteiro já no toque: o boneco é pequeno e o dedo sai dele antes de contar como arraste
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasteCliente.current = { id: c.id, x: e.clientX, y: e.clientY, moveu: false };
  };
  const moverCliente = (e: EventoPonteiro<HTMLButtonElement>) => {
    const a = arrasteCliente.current;
    if (!a) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (!a.moveu && Math.hypot(dx, dy) < 6) return;
    a.moveu = true;
    setArrastado({ id: a.id, dx: dx / z, dy: dy / z });
  };
  const soltarCliente = (c: ClienteNaSala) => (e: EventoPonteiro<HTMLButtonElement>) => {
    const a = arrasteCliente.current;
    arrasteCliente.current = null;
    setArrastado(null);
    if (!a?.moveu || !aoMoverCliente) return;
    e.stopPropagation();
    cancelarProximoClique();
    const para = cadeiraNoPonto(e.clientX, e.clientY);
    const de = posDe(c);
    if (para === null || para === de) return;
    const antes = mudancas.base === chaveDosClientes ? mudancas.pos : {};
    const pos = { ...antes, [c.id]: para };
    const outro = clientes.find((o) => o.id !== c.id && posDe(o) === para);
    if (outro) pos[outro.id] = de;
    setMudancas({ base: chaveDosClientes, pos });
    void aoMoverCliente(c.id, para).then((ok) => {
      if (!ok) setMudancas({ base: chaveDosClientes, pos: antes });
    });
  };
  const ocupadas = new Map<number, ClienteNaSala>();
  for (const c of clientes) ocupadas.set(posDe(c), c);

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
        <div className="mapa" ref={caixaDoMapa} data-mapa={estado} style={{ width: LARGURA * z, height: ALTURA * z }}>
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
                {planta.cadeiras.map((lugar, k) => {
                  const c = ocupadas.get(k + 1);
                  if (!c) return <span key={`vazia-${k}`} className="cadeira-vazia" data-cadeira-vazia={k + 1} aria-hidden="true" style={{ left: pct(lugar.x - 4, LARGURA), top: pct(lugar.y + 6, ALTURA), width: pct(T + 8, LARGURA), height: pct(2 * T - 8, ALTURA) }} />;
                  return (
                    <ClienteNoMapa
                      key={c.id}
                      c={{ ...c, posicao: k + 1 }}
                      lugar={lugar}
                      linha={linhasDaFolha < 2 ? 0 : 1 + (k % (linhasDaFolha - 1))}
                      linhas={linhasDaFolha}
                      escolhido={c.id === clienteEscolhido}
                      largura={LARGURA}
                      altura={ALTURA}
                      arraste={arrastado?.id === c.id ? arrastado : null}
                      aoApertar={apertarCliente(c)}
                      aoMover={moverCliente}
                      aoSoltar={soltarCliente(c)}
                      aoTocar={() => aoTocarCliente?.(c)}
                    />
                  );
                })}
                {sentados.filter((s) => !s.olhaParaCima).map((s) => <BonecoNoMapa key={chaveDe(s)} s={s} linhas={linhasDaFolha} aoTocar={aoTocar} escolhido={!s.convidado && s.boneco.id === escolhido} largura={LARGURA} altura={ALTURA} />)}
              </div>
              <div className="mapa-bonecos mapa-bonecos-cima">
                {sentados.filter((s) => s.olhaParaCima).map((s) => <BonecoNoMapa key={chaveDe(s)} s={s} linhas={linhasDaFolha} aoTocar={aoTocar} escolhido={!s.convidado && s.boneco.id === escolhido} largura={LARGURA} altura={ALTURA} />)}
              </div>
              <div className="mapa-rotulos" aria-hidden="true">
                {sentados.map((s) => (
                  <NomeDoBoneco key={chaveDe(s)} s={s} largura={LARGURA} altura={ALTURA} />
                ))}
                {planta.cadeiras.map((lugar, k) => {
                  const c = ocupadas.get(k + 1);
                  if (!c || arrastado?.id === c.id) return null;
                  return (
                    <span key={c.id} className="boneco-rotulo rotulo-cliente" data-rotulo-cliente={c.id} title={c.nome} style={{ left: pct(lugar.x + T / 2, LARGURA), top: pct(lugar.y, ALTURA), maxWidth: pct(T * 2.9, LARGURA) }}>
                      {c.nome}
                    </span>
                  );
                })}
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
              {aoTocarMesa && (
                <button
                  type="button"
                  className="mesa-reuniao"
                  data-mesa-reuniao
                  aria-label="Mesa de reunião: convocar reunião"
                  title="Convocar reunião"
                  onClick={(e) => (e.stopPropagation(), aoTocarMesa())}
                  style={{ left: pct(planta.reuniao.mesa.x, LARGURA), top: pct(planta.reuniao.mesa.y, ALTURA), width: pct(planta.reuniao.mesa.largura, LARGURA), height: pct(planta.reuniao.mesa.altura, ALTURA) }}
                />
              )}
              {planta.salas.map((s) => (
                <PlacasDaSala key={s.sala} sala={s} placa={placas.find((p) => p.sala === s.sala)} largura={LARGURA} altura={ALTURA} sobra={semMesa.get(s.sala)} aoGerenciar={aoGerenciar} />
              ))}
            </>
          )}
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
