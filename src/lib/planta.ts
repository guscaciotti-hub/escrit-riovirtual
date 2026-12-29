/**
 * A planta do escritório, montada na hora a partir de quantos bonecos há em
 * cada sala: só existe mesa para quem existe, e a sala cresce quando precisa.
 * O resultado tem o formato das camadas do Tiled (peças de 32 px das folhas
 * "Room_Builder_Office" e "Modern_Office" da LimeZu), que o mapa desenha.
 *
 * O escritório tem dois andares (Negócio e Projetos). Cada andar é montado em
 * fileiras de salas, com um corredor entre uma fileira e outra; as fileiras
 * mudam com a tela (deitada ou em pé), para o andar caber inteiro sem rolar.
 */

export const T = 32;

export interface FolhaDePecas {
  firstgid: number;
  image: string;
  columns: number;
}
export const FOLHAS: FolhaDePecas[] = [
  { firstgid: 1, image: "Room_Builder_Office_32x32.png", columns: 16 },
  { firstgid: 1 + 16 * 14, image: "Modern_Office_32x32.png", columns: 16 },
];

export const NOMES_DAS_CAMADAS = ["chao", "paredes", "moveis", "sobre", "frente"] as const;
export type NomeDaCamada = (typeof NOMES_DAS_CAMADAS)[number];

export interface Lugar {
  /** Sala de cerebro_participantes que senta ali. */
  sala: string;
  /** Canto de cima do boneco (32x64), em pixels. */
  x: number;
  y: number;
  olhaParaCima: boolean;
}

export interface SalaNaPlanta {
  sala: string;
  /** Retângulo da sala, em pixels. */
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** Meio da porta (na parede de baixo), em pixels. */
  portaX: number;
  portaY: number;
}

export interface Planta {
  colunas: number;
  linhas: number;
  camadas: Record<NomeDaCamada, number[]>;
  lugares: Lugar[];
  salas: SalaNaPlanta[];
  /** As cadeiras da sala Clientes, na ordem das posições (a 1ª é a posição 1). */
  cadeiras: Lugar[];
  /** A sala de Reunião (só no andar que a tem): a mesa grande (para tocar) e os lugares em volta, ocupados só durante uma reunião. */
  reuniao: { mesa: { x: number; y: number; largura: number; altura: number }; lugares: Lugar[] } | null;
}

/** Largura da sala de Reunião, em peças. */
export const LARGURA_DA_REUNIAO = 13;

export type Andar = "negocio" | "projetos";
export const ANDARES: readonly { id: Andar; nome: string; salas: readonly string[] }[] = [
  { id: "negocio", nome: "Negócio", salas: ["CEO", "Direção", "Financeiro", "Aquisição", "Retenção", "Clientes"] },
  { id: "projetos", nome: "Projetos", salas: ["Conteúdo", "Incubadora", "Tecnologia", "Reunião"] },
];
/** As fileiras de cada andar, com a tela deitada (larga) e em pé (celular). */
export const FILEIRAS: Record<Andar, { deitada: string[][]; emPe: string[][] }> = {
  negocio: {
    deitada: [["CEO", "Direção", "Financeiro", "Aquisição"], ["Retenção", "Clientes"]],
    emPe: [["CEO", "Direção"], ["Financeiro", "Aquisição"], ["Retenção"], ["Clientes"]],
  },
  projetos: {
    deitada: [["Conteúdo", "Incubadora"], ["Tecnologia", "Reunião"]],
    emPe: [["Conteúdo", "Incubadora"], ["Tecnologia", "Reunião"]],
  },
};
export const andarDaSala = (sala: string): Andar => (ANDARES.find((a) => a.salas.includes(sala))?.id ?? "negocio");

const c = (col: number, lin: number) => FOLHAS[0]!.firstgid + lin * 16 + col; // construtor
const m = (col: number, lin: number) => FOLHAS[1]!.firstgid + lin * 16 + col; // móveis

const ALTURA_SALA = 11;
const CORREDOR = 2;

type Enfeite = "grafico" | "quadro" | "estante" | "servidor";
const ENFEITES: Record<Enfeite, [number, number, number, number]> = { grafico: [9, 12, 2, 2], quadro: [9, 10, 2, 2], estante: [7, 12, 2, 2], servidor: [9, 14, 2, 2] };

interface Comum {
  parede: [number, number];
  piso: [number, number];
  enfeite: Enfeite;
}
/** As salas de trabalho, com até duas fileiras de mesas. */
const COMUNS: Record<string, Comum> = {
  Financeiro: { parede: [0, 7], piso: [10, 5], enfeite: "grafico" },
  Aquisição: { parede: [0, 11], piso: [13, 7], enfeite: "quadro" },
  Retenção: { parede: [0, 9], piso: [10, 9], enfeite: "grafico" },
  Conteúdo: { parede: [0, 11], piso: [10, 11], enfeite: "quadro" },
  Incubadora: { parede: [0, 9], piso: [13, 5], enfeite: "grafico" },
  Tecnologia: { parede: [0, 7], piso: [10, 7], enfeite: "servidor" },
};

/** A sala Clientes: cadeiras em três fileiras, 3 peças entre uma e outra. */
const FILEIRAS_DE_CLIENTES = 3;
export function larguraDaSalaDeClientes(cadeiras: number): number {
  return Math.max(10, 3 * Math.max(1, Math.ceil(cadeiras / FILEIRAS_DE_CLIENTES)) + 3);
}

/** Quantas colunas de mesas uma sala comum precisa para n bonecos em duas fileiras. */
export function colunasDeMesas(n: number): number {
  return Math.max(1, Math.ceil(n / 2));
}
/** Largura (em peças) de uma sala comum com n bonecos: 3 peças por coluna de mesas, no mínimo 10. */
export function larguraDaSala(n: number): number {
  return Math.max(10, 3 * colunasDeMesas(n) + 3);
}

/** CEO e Direção: salas pequenas, de uma mesa. */
export const LARGURA_DO_CEO = 6;
export const LARGURA_DA_DIRECAO = 7;
/** Retenção: uma fileira de mesas, dois bonecos lado a lado já cabem na largura mínima (8). */
export function larguraDaRetencao(n: number): number {
  return Math.max(8, 3 * Math.max(1, n) + 2);
}
/** Lugares da Direção em volta da mesa (x dentro da sala), na ordem em que os bonecos sentam: em cima, depois embaixo. */
const DIRECAO_X = [2, 4];

/**
 * Monta um andar: as salas de cada fileira, lado a lado, na ordem dada.
 * Sem fileiras, monta os dois andares deitados, um embaixo do outro.
 */
export function montarPlanta(quantos: Record<string, number>, fileiras: string[][] = [...FILEIRAS.negocio.deitada, ...FILEIRAS.projetos.deitada]): Planta {
  const n = (sala: string) => Math.max(0, Math.floor(quantos[sala] ?? 0));
  const larguraDe = (sala: string) =>
    sala === "CEO" ? LARGURA_DO_CEO : sala === "Direção" ? LARGURA_DA_DIRECAO : sala === "Reunião" ? LARGURA_DA_REUNIAO : sala === "Retenção" ? larguraDaRetencao(n(sala)) : sala === "Clientes" ? larguraDaSalaDeClientes(n(sala)) : larguraDaSala(n(sala));
  const larguras = fileiras.map((f) => f.reduce((s, sala) => s + larguraDe(sala), 0));
  const W = Math.max(10, ...larguras);
  const LINHAS = fileiras.length * ALTURA_SALA + Math.max(0, fileiras.length - 1) * CORREDOR;
  const camadas = Object.fromEntries(NOMES_DAS_CAMADAS.map((k) => [k, new Array<number>(W * LINHAS).fill(0)])) as Record<NomeDaCamada, number[]>;
  const lugares: Lugar[] = [];
  const cadeiras: Lugar[] = [];
  const salas: SalaNaPlanta[] = [];
  let reuniao: Planta["reuniao"] = null;

  const por = (camada: NomeDaCamada, x: number, y: number, gid: number) => {
    if (x >= 0 && x < W && y >= 0 && y < LINHAS) camadas[camada][y * W + x] = gid;
  };
  const bloco = (camada: NomeDaCamada, x: number, y: number, col: number, lin: number, w: number, h: number, fonte = m) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) por(camada, x + dx, y + dy, fonte(col + dx, lin + dy));
  };
  /** Caixa de paredes: (x0,y0) é o canto de fora; w e h contam as paredes. */
  const caixa = (nome: string, x0: number, y0: number, w: number, parede: [number, number], piso: [number, number]) => {
    const h = ALTURA_SALA;
    for (let y = y0 + 2; y < y0 + h - 1; y++) for (let x = x0 + 1; x < x0 + w - 1; x++) por("chao", x, y, c(piso[0] + ((x - x0 - 1) % 3), piso[1] + ((y - y0) % 2)));
    por("paredes", x0, y0, c(7, 1));
    por("paredes", x0 + w - 1, y0, c(9, 1));
    por("paredes", x0, y0 + h - 1, c(7, 3));
    por("paredes", x0 + w - 1, y0 + h - 1, c(9, 3));
    for (let x = x0 + 1; x < x0 + w - 1; x++) {
      por("paredes", x, y0, c(8, 1));
      por("paredes", x, y0 + h - 1, c(8, 3));
    }
    for (let y = y0 + 1; y < y0 + h - 1; y++) {
      por("paredes", x0, y, c(7, 2));
      por("paredes", x0 + w - 1, y, c(9, 2));
    }
    for (let x = x0 + 1; x < x0 + w - 1; x++) {
      const k = x === x0 + 1 ? 0 : x === x0 + w - 2 ? 2 : 1;
      por("chao", x, y0, c(parede[0] + k, parede[1]));
      por("chao", x, y0 + 1, c(parede[0] + k, parede[1] + 1));
    }
    const porta = x0 + Math.floor(w / 2) - 1;
    for (const x of [porta, porta + 1]) {
      por("paredes", x, y0 + h - 1, 0);
      por("chao", x, y0 + h - 1, c(piso[0], piso[1]));
    }
    salas.push({ sala: nome, x: x0 * T, y: y0 * T, largura: w * T, altura: h * T, portaX: (porta + 1) * T, portaY: (y0 + h) * T });
  };

  const construir = (sala: string, x0: number, y0: number) => {
    const w = larguraDe(sala);
    if (sala === "CEO") {
      // só a sua mesa, a estante e uma planta
      caixa("CEO", x0, y0, LARGURA_DO_CEO, [0, 9], [13, 11]);
      bloco("sobre", x0 + 1, y0, 7, 12, 2, 2);
      bloco("moveis", x0 + 4, y0 + 2, 6, 12, 1, 2);
      bloco("moveis", x0 + 1, y0 + 5, 1, 5, 3, 2);
      bloco("sobre", x0 + 2, y0 + 5, 10, 7, 1, 1);
      if (n("CEO") > 0) {
        bloco("moveis", x0 + 2, y0 + 3, 2, 10, 1, 2);
        lugares.push({ sala: "CEO", x: (x0 + 2) * T, y: (y0 + 3) * T + 2, olhaParaCima: false });
      }
    } else if (sala === "Direção") {
      // uma mesa de reunião pequena; só há cadeira para quem senta
      caixa("Direção", x0, y0, LARGURA_DA_DIRECAO, [0, 5], [13, 5]);
      bloco("sobre", x0 + 2, y0, 9, 10, 2, 2);
      bloco("moveis", x0 + 5, y0 + 2, 6, 10, 1, 2);
      bloco("sobre", x0 + 2, y0 + 5, 10, 28, 3, 2);
      const naDirecao = Math.min(n("Direção"), 4);
      for (let k = 0; k < naDirecao; k++) {
        // um só senta no meio; mais de um, dois em cima e dois embaixo
        const x = x0 + (naDirecao === 1 ? 3 : DIRECAO_X[k % 2]!);
        if (k < 2) {
          bloco("moveis", x, y0 + 4, 2, 8, 1, 2);
          lugares.push({ sala: "Direção", x: x * T, y: (y0 + 3) * T + 10, olhaParaCima: false });
        } else {
          bloco("frente", x, y0 + 7, 3, 8, 1, 2);
          lugares.push({ sala: "Direção", x: x * T, y: (y0 + 7) * T - 34, olhaParaCima: true });
        }
      }
    } else if (sala === "Retenção") {
      // uma fileira de mesas, lado a lado
      const r = COMUNS.Retenção!;
      const quantas = n(sala);
      caixa(sala, x0, y0, w, r.parede, r.piso);
      const [col, lin, bw, bh] = ENFEITES[r.enfeite];
      bloco("sobre", x0 + 1, y0, col, lin, bw, bh);
      bloco("moveis", x0 + w - 2, y0 + 7, 6, 12, 1, 2);
      for (let k = 0; k < quantas; k++) {
        const x = x0 + 2 + 3 * k;
        bloco("moveis", x, y0 + 3, 0, 8, 1, 2);
        bloco("moveis", x, y0 + 5, 6, 18, 2, 2);
        bloco("sobre", x, y0 + 5, 10, 7, 1, 1);
        lugares.push({ sala, x: x * T, y: (y0 + 3) * T + 2, olhaParaCima: false });
      }
    } else if (sala === "Clientes") {
      // uma cadeira por lugar, em três fileiras; quem senta é cada cliente ativo
      const quantas = n("Clientes");
      caixa("Clientes", x0, y0, w, [0, 5], [13, 9]);
      bloco("sobre", x0 + 2, y0, 9, 10, 2, 2);
      bloco("sobre", x0 + w - 4, y0, 15, 2, 1, 2);
      bloco("moveis", x0 + w - 2, y0 + 7, 6, 12, 1, 2);
      const cols = Math.max(1, Math.ceil(quantas / FILEIRAS_DE_CLIENTES));
      for (let k = 0; k < quantas; k++) {
        const cx = x0 + 2 + 3 * (k % cols);
        const cy = y0 + 2 + 3 * Math.floor(k / cols);
        bloco("moveis", cx, cy, 0, 8, 1, 2); // cadeira
        cadeiras.push({ sala: "Clientes", x: cx * T, y: cy * T + 2, olhaParaCima: false });
      }
    } else if (sala === "Reunião") {
      // uma mesa grande e ninguém sentado; os convocados aparecem em volta durante a reunião
      caixa("Reunião", x0, y0, LARGURA_DA_REUNIAO, [0, 5], [13, 5]);
      bloco("sobre", x0 + 2, y0, 9, 10, 2, 2);
      bloco("sobre", x0 + 8, y0, 9, 12, 2, 2);
      bloco("moveis", x0 + 1, y0 + 2, 6, 8, 1, 2);
      bloco("moveis", x0 + LARGURA_DA_REUNIAO - 2, y0 + 2, 6, 10, 1, 2);
      for (const dx of [2, 5, 8]) bloco("sobre", x0 + dx, y0 + 5, 10, 28, 3, 2);
      const lugaresDaReuniao: Lugar[] = [];
      // um em cima, um embaixo, alternando, para os nomes não se encostarem
      for (const dx of [2, 4, 6, 8, 10]) {
        lugaresDaReuniao.push({ sala: "Reunião", x: (x0 + dx) * T, y: (y0 + 3) * T + 10, olhaParaCima: false });
        lugaresDaReuniao.push({ sala: "Reunião", x: (x0 + dx + 1) * T, y: (y0 + 7) * T - 34, olhaParaCima: true });
      }
      reuniao = { mesa: { x: (x0 + 2) * T, y: (y0 + 5) * T, largura: 9 * T, altura: 2 * T }, lugares: lugaresDaReuniao };
    } else {
      // sala comum: mesas em duas fileiras, uma por boneco
      const r = COMUNS[sala] ?? COMUNS.Tecnologia!;
      const quantas = n(sala);
      caixa(sala, x0, y0, w, r.parede, r.piso);
      const [col, lin, bw, bh] = ENFEITES[r.enfeite];
      bloco("sobre", x0 + 2, y0, col, lin, bw, bh);
      bloco("sobre", x0 + w - 4, y0, 15, 2, 1, 2);
      bloco("moveis", x0 + 1, y0 + 2, 6, 8, 1, 2);
      bloco("moveis", x0 + w - 2, y0 + 7, 6, 12, 1, 2);
      const cols = colunasDeMesas(quantas);
      for (let k = 0; k < quantas; k++) {
        const x = x0 + 2 + 3 * (k % cols);
        const y = y0 + 2 + 4 * Math.floor(k / cols);
        bloco("moveis", x, y, 0, 8, 1, 2); // cadeira
        bloco("moveis", x, y + 2, 6, 18, 2, 2); // mesa
        bloco("sobre", x, y + 2, 10, 7, 1, 1); // monitor, visto de trás
        lugares.push({ sala, x: x * T, y: y * T + 2, olhaParaCima: false });
      }
    }
    return w;
  };

  fileiras.forEach((fileira, f) => {
    const y0 = f * (ALTURA_SALA + CORREDOR);
    // fileira mais curta fica no meio
    let x = Math.floor((W - larguras[f]!) / 2);
    for (const sala of fileira) x += construir(sala, x, y0);
    // corredor embaixo, menos na última fileira
    if (f < fileiras.length - 1) for (const y of [y0 + ALTURA_SALA, y0 + ALTURA_SALA + 1]) for (let cx = 0; cx < W; cx++) por("chao", cx, y, c(10 + (cx % 3), 7 + (y % 2)));
  });

  return { colunas: W, linhas: LINHAS, camadas, lugares, salas, cadeiras, reuniao };
}
