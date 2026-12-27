/**
 * Geometria da rede do Cérebro: onde fica cada área, cada ponta e cada rótulo.
 *
 * Só contas: recebe o tamanho do palco e o dos rótulos e devolve posições.
 * Nada aqui toca na tela, e a mesma entrada dá sempre o mesmo desenho (a
 * irregularidade dos traços sai do id da área e da chave da tabela, não de
 * sorteio), então a rede não muda de lugar entre uma abertura e outra.
 */

export interface TabelaDaRede {
  chave: string;
  total: number | null;
}

export interface AreaDaRede {
  id: string;
  total: number;
  tabelas: TabelaDaRede[];
}

export interface Tamanho {
  w: number;
  h: number;
}

export interface Caixa extends Tamanho {
  x: number;
  y: number;
}

type Pt = [number, number];

interface Circulo {
  x: number;
  y: number;
  r: number;
}

/** A ponta de um dendrito: uma tabela. */
export interface Ponta {
  chave: string;
  x: number;
  y: number;
  /** Raio da ponta: cresce com a quantidade de dígitos do total. */
  rp: number;
  /** Traço do dendrito, do corpo da área até a ponta. */
  d: string;
  ang: number;
  comp: number;
}

/** A ligação de uma área com o centro. */
export interface Axonio {
  /** Centro do botão que encosta no nó central. */
  B: Pt;
  rb: number;
  pts: Pt[];
  /** Linha de centro, por onde corre o impulso. */
  linha: string;
  /** Contorno da fita que afina ao chegar ao centro. */
  fita: string;
  comprimento: number;
}

export interface NoDaRede extends Circulo {
  id: string;
  indice: number;
  ang: number;
  fora: Pt;
  pontas: Ponta[];
  ax: Axonio;
  cap: Tamanho;
  /** Onde fica o rótulo (nome e total). */
  rot: Caixa;
  rotOk: boolean;
  /** Área de toque. */
  caixa: Caixa;
  miolo: Caixa;
}

export interface Medidas {
  /** 0 no celular, 1 no computador. */
  f: number;
  estreito: boolean;
  /** Raio do nó central. */
  Rc: number;
  sMin: number;
  sMax: number;
  /** Comprimento-base de um dendrito. */
  L: number;
  kP: number;
  folga: number;
  margem: number;
  margemV: number;
  kD: number;
}

export interface Geometria {
  W: number;
  H: number;
  m: Medidas;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  nos: NoDaRede[];
  /** A rede coube inteira, legível, no espaço dado. */
  ok: boolean;
}

export interface GeometriaDaTela extends Geometria {
  /** O palco ficou mais alto que a janela e passa a rolar. */
  rola: boolean;
}

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Comprimento de um vetor. `Math.hypot` faz a mesma conta, mas é muito mais lenta, e a busca de lugar para os rótulos passa por aqui dezenas de milhares de vezes. */
const distancia = (dx: number, dy: number) => Math.sqrt(dx * dx + dy * dy);
const d1 = (v: number) => Math.round(v * 10) / 10;
const pt = (p: Pt) => `${d1(p[0])} ${d1(p[1])}`;

/** Irregularidade determinística: o mesmo texto dá sempre o mesmo número entre 0 e 1. */
export function acaso(chave: string, sal: string): number {
  const s = `${chave}|${sal}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const desvio = (chave: string, sal: string) => acaso(chave, sal) * 2 - 1; // de -1 a 1
const digitos = (total: number) => (total > 0 ? Math.floor(Math.log10(total)) + 1 : 0);

/** Elipse percorrida por comprimento de arco, para os nós ficarem à mesma distância uns dos outros. */
function elipse(rx: number, ry: number) {
  const M = 720;
  const xs: number[] = [];
  const ys: number[] = [];
  const ac: number[] = [0];
  for (let i = 0; i <= M; i++) {
    const t = -Math.PI / 2 + (i / M) * TAU;
    xs.push(rx * Math.cos(t));
    ys.push(ry * Math.sin(t));
    if (i) ac.push(ac[i - 1]! + distancia(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!));
  }
  const P = ac[M]!;
  return {
    P,
    em(percorrido: number): Pt {
      const s = ((percorrido % P) + P) % P;
      let lo = 0;
      let hi = M;
      while (hi - lo > 1) {
        const meio = (lo + hi) >> 1;
        if (ac[meio]! <= s) lo = meio;
        else hi = meio;
      }
      const k = (s - ac[lo]!) / (ac[hi]! - ac[lo]! || 1);
      return [xs[lo]! + (xs[hi]! - xs[lo]!) * k, ys[lo]! + (ys[hi]! - ys[lo]!) * k];
    },
  };
}

function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}

/** Axônio como fita que afina: grosso ao sair do corpo da área, fino ao chegar ao centro. */
function fita(p0: Pt, p1: Pt, p2: Pt, p3: Pt, w0: number, w1: number, N = 30): string {
  const esq: Pt[] = [];
  const dir: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    const p = bezier(p0, p1, p2, p3, t);
    const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
    const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
    const modulo = distancia(dx, dy) || 1;
    const w = (w1 + (w0 - w1) * Math.pow(u, 2.4)) / 2;
    esq.push([p[0] - (dy / modulo) * w, p[1] + (dx / modulo) * w]);
    dir.push([p[0] + (dy / modulo) * w, p[1] - (dx / modulo) * w]);
  }
  return `M${esq.map(pt).join("L")}L${dir.reverse().map(pt).join("L")}Z`;
}

function dendritos(area: AreaDaRede, no: Circulo & { ang: number }, m: Medidas): Ponta[] {
  const q = area.tabelas.length;
  const leque = ((m.estreito ? 118 : 150) * Math.PI) / 180;
  const passo = q > 1 ? Math.min((30 * Math.PI) / 180, leque / (q - 1)) : 0;
  const pontas: Ponta[] = area.tabelas.map((t, j) => {
    const ang = no.ang + (j - (q - 1) / 2) * passo + desvio(t.chave, "ang") * passo * 0.13;
    const comp = m.L * (j % 2 === 0 ? 1 : 0.68) * (1 + desvio(t.chave, "comp") * 0.1);
    const rp = (2 + 0.82 * digitos(t.total ?? 0)) * m.kP;
    const dist = no.r + comp + rp;
    return { chave: t.chave, ang, comp, rp, x: no.x + Math.cos(ang) * dist, y: no.y + Math.sin(ang) * dist, d: "" };
  });
  // os dendritos saem em troncos de dois ou três e se abrem depois
  const troncos = Math.ceil(q / 3);
  for (let g = 0; g < troncos; g++) {
    const grupo = pontas.slice(Math.round((g * q) / troncos), Math.round(((g + 1) * q) / troncos));
    if (grupo.length === 0) continue;
    const tr = grupo.reduce((soma, p) => soma + p.ang, 0) / grupo.length;
    for (const p of grupo) {
      const inicio: Pt = [no.x + Math.cos(tr) * no.r, no.y + Math.sin(tr) * no.r];
      const controle: Pt = [no.x + Math.cos(tr) * (no.r + p.comp * 0.62), no.y + Math.sin(tr) * (no.r + p.comp * 0.62)];
      const fim: Pt = [no.x + Math.cos(p.ang) * (no.r + p.comp), no.y + Math.sin(p.ang) * (no.r + p.comp)];
      p.d = `M${pt(inicio)}Q${pt(controle)} ${pt(fim)}`;
    }
  }
  return pontas;
}

function axonio(id: string, no: Circulo & { ang: number }, m: Medidas, cx: number, cy: number, folgaAng: number): Axonio {
  const entra = no.ang + Math.PI + desvio(id, "saida") * 0.3; // sai do corpo da área virado para o centro
  const chega = no.ang + desvio(id, "chegada") * Math.min(0.2, folgaAng * 0.22); // ponto de contato no centro
  const rb = lerp(2.4, 3.2, m.f);
  const fenda = lerp(3, 4.2, m.f);
  const S: Pt = [no.x + Math.cos(entra) * no.r, no.y + Math.sin(entra) * no.r];
  const B: Pt = [cx + Math.cos(chega) * (m.Rc + fenda + rb), cy + Math.sin(chega) * (m.Rc + fenda + rb)];
  const E: Pt = [cx + Math.cos(chega) * (m.Rc + fenda + rb * 2 - 0.6), cy + Math.sin(chega) * (m.Rc + fenda + rb * 2 - 0.6)];
  const len = distancia(E[0] - S[0], E[1] - S[1]);
  const c1: Pt = [S[0] + Math.cos(entra) * len * 0.42, S[1] + Math.sin(entra) * len * 0.42];
  const c2: Pt = [E[0] + Math.cos(chega) * len * 0.42, E[1] + Math.sin(chega) * len * 0.42];
  const pts: Pt[] = [];
  for (let i = 1; i < 12; i++) pts.push(bezier(S, c1, c2, E, i / 12));
  // comprimento da curva, somando trechos curtos (o impulso precisa dele para marcar o tempo)
  let comprimento = 0;
  let anterior = S;
  for (let i = 1; i <= 48; i++) {
    const p = bezier(S, c1, c2, E, i / 48);
    comprimento += distancia(p[0] - anterior[0], p[1] - anterior[1]);
    anterior = p;
  }
  return {
    B,
    rb,
    pts,
    comprimento,
    linha: `M${pt(S)}C${pt(c1)} ${pt(c2)} ${pt(E)}`,
    fita: fita(S, c1, c2, E, lerp(3.0, 4.6, m.f), lerp(1.1, 1.3, m.f)),
  };
}

const tocaCaixa = (a: Caixa, b: Caixa, folga: number) => a.x < b.x + b.w + folga && b.x < a.x + a.w + folga && a.y < b.y + b.h + folga && b.y < a.y + a.h + folga;

/** Vão entre um círculo e uma caixa. */
const folgaCaixa = (c: Circulo, b: Caixa) => distancia(c.x - clamp(c.x, b.x, b.x + b.w), c.y - clamp(c.y, b.y, b.y + b.h)) - c.r;

/**
 * Rótulo: fora do neurônio e centrado nele; acima na metade de cima da rede,
 * abaixo na metade de baixo. Quando a rede aperta, pode trocar de lado ou
 * deslizar para o lado contrário ao dos dendritos: ganha o lugar encostado no
 * próprio neurônio e claramente mais longe dos vizinhos.
 */
function porRotulos(nos: NoDaRede[], m: Medidas, W: number, cx: number, cy: number): void {
  const n = nos.length;
  const corpo: Circulo[][] = nos.map((no) => [{ x: no.x, y: no.y, r: no.r }, ...no.pontas.map((p) => ({ x: p.x, y: p.y, r: p.rp }))]);
  const fio: Circulo[][] = nos.map((no) => no.ax.pts.map((p) => ({ x: p[0], y: p[1], r: 1.5 })));
  const centro: Circulo = { x: cx, y: cy, r: m.Rc + 8 };
  const longe = lerp(9, 16, m.f); // quanto mais perto do seu neurônio do que dos outros
  const entre = m.folga * 1.5; // vão mínimo entre dois rótulos
  const postos: (Caixa | null)[] = nos.map(() => null);

  const escolher = (no: NoDaRede, k: number): Caixa => {
    const { w, h } = no.cap;
    const alcance = no.r + 120 + w / 2 + h;
    const perto = (c: Circulo) => distancia(c.x - no.x, c.y - no.y) - c.r < alcance;
    const vizCorpo: Circulo[] = [];
    const vizFio: Circulo[] = [];
    const vizRot: Caixa[] = [];
    for (let j = 0; j < n; j++) {
      if (j === k) continue;
      for (const c of corpo[j]!) if (perto(c)) vizCorpo.push(c);
      for (const c of fio[j]!) if (perto(c)) vizFio.push(c);
      const outro = postos[j];
      if (outro) vizRot.push(outro);
    }
    if (perto(centro)) vizCorpo.push(centro);
    const lado = no.y <= cy ? -1 : 1;
    const foge = no.fora[0] > 0 ? -1 : 1; // sentido contrário ao do leque de dendritos
    const passoX = Math.max(5, (w / 2 - 4) / 4);
    const xMin = m.margem;
    const xMax = Math.max(m.margem, W - m.margem - w);
    let melhor: { b: Caixa; custo: number; ok: boolean } | null = null;
    let reserva: Caixa | null = null;
    for (const sentido of [lado, -lado]) {
      for (const q of [0, 1, 2, 3, 4, -1, -2]) {
        const dx = q * passoX * foge;
        const x = clamp(no.x + dx - w / 2, xMin, xMax);
        for (let d = no.r + m.folga * 0.75; d <= no.r + 120; d += 2) {
          const b: Caixa = { x, y: sentido > 0 ? no.y + d : no.y - d - h, w, h };
          let gMeu = Infinity;
          let bate = false;
          for (const c of corpo[k]!) {
            const g = folgaCaixa(c, b);
            if (g < m.folga * 0.75) {
              bate = true;
              break;
            }
            if (g < gMeu) gMeu = g;
          }
          if (!bate) {
            for (const c of fio[k]!) {
              if (folgaCaixa(c, b) < m.folga * 0.75) {
                bate = true;
                break;
              }
            }
          }
          if (bate) continue;
          if (!reserva) reserva = b;
          let gOutro = Infinity;
          let livre = true;
          for (const c of vizCorpo) {
            const g = folgaCaixa(c, b);
            if (g < m.folga) {
              livre = false;
              break;
            }
            if (g < gOutro) gOutro = g;
          }
          if (livre) {
            for (const c of vizFio) {
              if (folgaCaixa(c, b) < m.folga) {
                livre = false;
                break;
              }
            }
          }
          if (livre) {
            for (const r of vizRot) {
              if (tocaCaixa(b, r, entre)) {
                livre = false;
                break;
              }
            }
          }
          if (!livre) continue;
          const custo = gMeu + (d - no.r) * 0.25 + (q ? 6 + Math.abs(dx) * 0.8 : 0) + (sentido === lado ? 0 : 34) + Math.max(0, gMeu + longe - gOutro) * 3;
          if (!melhor || custo < melhor.custo) melhor = { b, custo, ok: gOutro >= gMeu + 4 && d - no.r <= no.r * 1.2 + 58 };
          break;
        }
      }
    }
    no.rotOk = melhor !== null && melhor.ok; // achou lugar livre, perto do seu neurônio e longe dos outros
    if (melhor) return melhor.b;
    return reserva ?? { x: clamp(no.x - w / 2, xMin, xMax), y: lado > 0 ? no.y + no.r + m.folga : no.y - no.r - m.folga - h, w, h };
  };

  for (let passada = 0; passada < 2; passada++) {
    nos.forEach((no, k) => {
      postos[k] = null;
      const escolhido = escolher(no, k);
      postos[k] = escolhido;
      no.rot = escolhido;
    });
  }
}

/** 0 no celular, 1 no computador. */
export const fatorDe = (W: number, H: number) => clamp((Math.min(W, H * 1.3) - 360) / 560, 0, 1);

/**
 * Monta a rede para um palco de W por H.
 *
 * @param caps tamanho medido do rótulo de cada área, na mesma ordem
 * @param kFixo tamanho dos neurônios já decidido (1 = cheio); sem ele, sai da densidade
 * @param alto o palco ganhou altura para rolar: a elipse pode ficar mais alta
 */
export function calcular(areas: AreaDaRede[], W: number, H: number, caps: Tamanho[], f: number, kFixo?: number, alto = false): Geometria {
  const n = areas.length;
  const estreito = W < 700;
  const m: Medidas = {
    f,
    estreito,
    Rc: lerp(38, 60, f),
    sMin: lerp(11, 15, f),
    sMax: lerp(22, 34, f),
    L: lerp(19, 40, f),
    kP: lerp(0.82, 1.1, f),
    folga: lerp(5, 9, f),
    margem: estreito ? 12 : 28,
    margemV: estreito ? 10 : 20,
    kD: 1,
  };
  if (n === 0) return { W, H, m, cx: W / 2, cy: H / 2, rx: 0, ry: 0, nos: [], ok: true };

  // densidade: muitas áreas em pouco espaço pedem neurônios um pouco menores
  {
    const fora = m.sMax + m.L;
    const altRot = Math.max(...caps.map((c) => c.h));
    const a0 = Math.max(60, W / 2 - m.margem - fora);
    const b0 = Math.max(60, H / 2 - m.margemV - fora - altRot);
    const contorno = Math.PI * (3 * (a0 + b0) - Math.sqrt((3 * a0 + b0) * (a0 + 3 * b0)));
    const kD = kFixo ?? clamp(contorno / n / lerp(128, 190, f), 0.72, 1);
    m.kD = kD;
    m.sMin *= kD;
    m.sMax *= kD;
    m.L *= kD;
    m.kP *= 0.5 + 0.5 * kD;
  }

  // corpo de cada área pela ordem de grandeza do total; área maior ganha um pouco mais de arco
  const raios = areas.map((a) => lerp(m.sMin, m.sMax, clamp(Math.log10(a.total + 1) / 5.4, 0, 1)));
  const raioMedio = raios.reduce((soma, v) => soma + v, 0) / n;
  const pesos = raios.map((r) => 1 + (0.5 * (r - raioMedio)) / raioMedio);
  const somaPesos = pesos.reduce((soma, v) => soma + v, 0);
  const lugar: number[] = [];
  for (let i = 0, ac = 0; i < n; i++) {
    lugar.push(ac + pesos[i]! / 2);
    ac += pesos[i]!;
  }

  // monta a rede inteira para uma elipse dada
  const montar = (rx: number, ry: number, cx: number, cy: number): NoDaRede[] => {
    const el = elipse(rx, ry);
    const base = areas.map((a, i) => {
      const p = el.em(((lugar[i]! - lugar[0]!) / somaPesos + (desvio(a.id, "arco") * 0.08) / n) * el.P);
      const k = 1 + desvio(a.id, "raio") * 0.045;
      const x = cx + p[0] * k;
      const y = cy + p[1] * k;
      const dist = distancia(x - cx, y - cy) || 1;
      return { x, y, r: raios[i]!, fora: [(x - cx) / dist, (y - cy) / dist] as Pt, ang: Math.atan2(y - cy, x - cx) };
    });
    const vazia: Caixa = { x: 0, y: 0, w: 0, h: 0 };
    const nos: NoDaRede[] = base.map((b, i) => {
      const vizinho = (j: number) => {
        const d = Math.abs(base[(j + n) % n]!.ang - b.ang) % TAU;
        return d > Math.PI ? TAU - d : d;
      };
      const area = areas[i]!;
      return {
        ...b,
        id: area.id,
        indice: i,
        pontas: dendritos(area, b, m),
        ax: axonio(area.id, b, m, cx, cy, n > 1 ? Math.min(vizinho(i - 1), vizinho(i + 1)) : 1),
        cap: caps[i] ?? { w: 0, h: 0 },
        rot: vazia,
        rotOk: false,
        caixa: vazia,
        miolo: vazia,
      };
    });
    porRotulos(nos, m, W, cx, cy);
    return nos;
  };

  const extensao = (nos: NoDaRede[]) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const junta = (ax: number, ay: number, bx: number, by: number) => {
      x0 = Math.min(x0, ax);
      y0 = Math.min(y0, ay);
      x1 = Math.max(x1, bx);
      y1 = Math.max(y1, by);
    };
    for (const no of nos) {
      junta(no.x - no.r - 3, no.y - no.r - 3, no.x + no.r + 3, no.y + no.r + 3);
      for (const p of no.pontas) junta(p.x - p.rp - 2, p.y - p.rp - 2, p.x + p.rp + 2, p.y + p.rp + 2);
      junta(no.rot.x, no.rot.y, no.rot.x + no.rot.w, no.rot.y + no.rot.h);
    }
    return { x0, y0, x1, y1 };
  };

  // a elipse cresce ou encolhe até a rede (com pontas e rótulos) ocupar o espaço que existe
  const minimo = m.Rc + m.sMax + lerp(34, 60, f);
  let rx = Math.max(minimo, W * 0.3);
  let ry = Math.max(minimo, H * 0.3);
  let cx = W / 2;
  let cy = H / 2;
  let nos: NoDaRede[] = [];
  for (let volta = 0; volta < 8; volta++) {
    nos = montar(rx, ry, cx, cy);
    const e = extensao(nos);
    cx = clamp(cx + (W - e.x0 - e.x1) / 2, W / 2 - W * 0.05, W / 2 + W * 0.05);
    cy = clamp(cy + (H - e.y0 - e.y1) / 2, H / 2 - H * 0.06, H / 2 + H * 0.06);
    if (volta === 7) break;
    let nrx = rx + (W - 2 * m.margem - (e.x1 - e.x0)) / 2;
    let nry = ry + (H - 2 * m.margemV - (e.y1 - e.y0)) / 2;
    nrx = Math.max(minimo, nrx);
    nry = Math.max(minimo, nry);
    nrx = Math.min(nrx, nry * 1.6);
    nry = Math.min(nry, nrx * (alto ? 3.4 : 2.1));
    if (Math.abs(nrx - rx) < 1 && Math.abs(nry - ry) < 1) {
      rx = nrx;
      ry = nry;
      nos = montar(rx, ry, cx, cy);
      break;
    }
    rx = nrx;
    ry = nry;
  }

  // área de toque: corpo (nunca menor que 44 px), pontas e rótulo
  for (const no of nos) {
    const meio = Math.max(22, no.r + 4);
    let x0 = no.x - meio;
    let y0 = no.y - meio;
    let x1 = no.x + meio;
    let y1 = no.y + meio;
    for (const p of no.pontas) {
      x0 = Math.min(x0, p.x - p.rp - 3);
      y0 = Math.min(y0, p.y - p.rp - 3);
      x1 = Math.max(x1, p.x + p.rp + 3);
      y1 = Math.max(y1, p.y + p.rp + 3);
    }
    x0 = Math.min(x0, no.rot.x - 4);
    y0 = Math.min(y0, no.rot.y - 3);
    x1 = Math.max(x1, no.rot.x + no.rot.w + 4);
    y1 = Math.max(y1, no.rot.y + no.rot.h + 3);
    no.caixa = { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1 - x0), h: Math.ceil(y1 - y0) };
    // miolo: só corpo e rótulo, para quando a caixa inteira invade a de um vizinho
    const mx0 = Math.min(no.x - meio, no.rot.x - 4);
    const my0 = Math.min(no.y - meio, no.rot.y - 3);
    const mx1 = Math.max(no.x + meio, no.rot.x + no.rot.w + 4);
    const my1 = Math.max(no.y + meio, no.rot.y + no.rot.h + 3);
    no.miolo = { x: Math.floor(mx0), y: Math.floor(my0), w: Math.ceil(mx1 - mx0), h: Math.ceil(my1 - my0) };
  }
  const invade = nos.map((a) => nos.some((b) => b !== a && tocaCaixa(a.caixa, b.caixa, 0)));
  nos.forEach((no, i) => {
    if (invade[i]) no.caixa = no.miolo;
  });

  // a rede coube? tudo dentro do palco, cada rótulo no seu neurônio e nenhum neurônio em cima de outro
  const e = extensao(nos);
  let ok = e.x0 >= m.margem - 3 && e.x1 <= W - m.margem + 3 && e.y0 >= m.margemV - 3 && e.y1 <= H - m.margemV + 3 && nos.every((no) => no.rotOk);
  const circulos = nos.map((no): Circulo[] => [no, ...no.pontas.map((p) => ({ x: p.x, y: p.y, r: p.rp }))]);
  for (let i = 0; ok && i < n; i++) {
    for (let j = i + 1; ok && j < n; j++) {
      for (const a of circulos[i]!) {
        for (const b of circulos[j]!) {
          if (distancia(a.x - b.x, a.y - b.y) < a.r + b.r + 2) ok = false;
        }
      }
    }
  }
  return { W, H, m, cx, cy, rx, ry, nos, ok };
}

/** Raio mínimo, em px, do maior neurônio possível quando a rede encolhe para caber: o de um celular pequeno. */
const MENOR_NEURONIO_GRANDE = 15.5;

/**
 * A rede para a tela. Tenta caber na altura que existe; se não couber, encolhe
 * um pouco os neurônios (é o caso do notebook e do iPhone, com as barras do
 * navegador comendo altura). Só quando nem assim cabe legível o palco fica
 * mais alto e passa a rolar.
 */
export function disporRede(areas: AreaDaRede[], W: number, alturaDaJanela: number, caps: Tamanho[]): GeometriaDaTela {
  const f = fatorDe(W, alturaDaJanela);
  let H = alturaDaJanela;
  let geo = calcular(areas, W, H, caps, f);
  const cheio = geo;
  const menor = (MENOR_NEURONIO_GRANDE / (cheio.m.sMax || 1)) * cheio.m.kD;
  const passo = cheio.m.estreito ? 0.035 : 0.05; // no celular sobra pouco para encolher: passos mais finos acham o ponto em que cabe
  for (let k = cheio.m.kD - passo; !geo.ok && k >= menor; k -= passo) {
    geo = calcular(areas, W, H, caps, f, k);
  }
  for (let t = 0; !geo.ok && t < 16; t++) {
    H = Math.round(H + Math.max(24, H * 0.06));
    geo = calcular(areas, W, H, caps, f, cheio.m.kD, true);
  }
  return { ...geo, rola: H > alturaDaJanela };
}

/**
 * A mesma conta de `disporRede`, guardando a última. A tela pede a rede várias
 * vezes ao abrir (o palco foi medido, a fonte carregou, a data de uma tabela
 * chegou) e quase sempre com as mesmas medidas e os mesmos totais: refazer a
 * conta à toa travava o celular deitado.
 */
export function memoriaDaRede(): typeof disporRede {
  let ultima: { pedido: string; rede: GeometriaDaTela } | null = null;
  return (areas, W, alturaDaJanela, caps) => {
    const pedido = JSON.stringify([areas, W, alturaDaJanela, caps]);
    if (ultima?.pedido !== pedido) ultima = { pedido, rede: disporRede(areas, W, alturaDaJanela, caps) };
    return ultima.rede;
  };
}

/** Como o impulso de uma área viva corre pelo axônio até o centro. */
export interface Impulso {
  tracoCabeca: string;
  tracoCauda: string;
  deCabeca: number;
  ateCabeca: number;
  deCauda: number;
  ateCauda: number;
  /** Segundos de um ciclo. */
  duracao: number;
  /** Qual animação de faísca usar no ponto de contato (1, 2 ou 3 impulsos por ciclo). */
  faisca: 1 | 2 | 3;
  /** Atraso, em segundos, para a faísca coincidir com a chegada do impulso. */
  atrasoFaisca: number;
}

/** Mais tabelas vivas, mais impulsos: de um a três por ciclo de 5,4 s. */
export function impulsoDe(id: string, comprimento: number, vivas: number, f: number): Impulso {
  const v = lerp(58, 84, f); // px por segundo
  const k = Math.max(1, Math.min(vivas, 3)) as 1 | 2 | 3;
  const T = 5.4 / k;
  const esp = v * T;
  const cab = 5;
  const cau = 20;
  const o0 = acaso(id, "fase") * esp;
  const chegada = ((((comprimento + o0 - cab) % esp) + esp) % esp) / v; // quando a frente do impulso toca o centro
  return {
    tracoCabeca: `${cab} ${d1(esp - cab)}`,
    tracoCauda: `${cau} ${d1(esp - cau)}`,
    deCabeca: d1(o0),
    ateCabeca: d1(o0 - esp),
    deCauda: d1(o0 + cau - cab),
    ateCauda: d1(o0 + cau - cab - esp),
    duracao: T,
    faisca: k,
    atrasoFaisca: d1(chegada - T),
  };
}
