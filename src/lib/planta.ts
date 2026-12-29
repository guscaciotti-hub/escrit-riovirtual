/**
 * A planta do escritório, montada na hora a partir de quantos bonecos há em
 * cada sala: só existe mesa para quem existe, e a sala cresce quando precisa.
 * O resultado tem o formato das camadas do Tiled (peças de 32 px das folhas
 * "Room_Builder_Office" e "Modern_Office" da LimeZu), que o mapa desenha.
 *
 * Fileira de cima: CEO, Direção, Financeiro, Aquisição e Retenção.
 * Fileira de baixo: Clientes (uma cadeira por cliente ativo, até completar a
 * meta de carteira), Conteúdo, Incubadora, Tecnologia e Reunião. Um corredor
 * embaixo de cada fileira.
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
  /** A sala de Reunião: a mesa grande (para tocar) e os lugares em volta, ocupados só durante uma reunião. */
  reuniao: { mesa: { x: number; y: number; largura: number; altura: number }; lugares: Lugar[] };
}

/** Largura da sala de Reunião, em peças. */
export const LARGURA_DA_REUNIAO = 13;

const c = (col: number, lin: number) => FOLHAS[0]!.firstgid + lin * 16 + col; // construtor
const m = (col: number, lin: number) => FOLHAS[1]!.firstgid + lin * 16 + col; // móveis

const ALTURA_SALA = 11;
const LINHAS = 26;
const FILEIRA_DE_BAIXO = 13;
const CORREDORES = [11, 12, 24, 25];

type Enfeite = "grafico" | "quadro" | "estante" | "servidor";
const ENFEITES: Record<Enfeite, [number, number, number, number]> = { grafico: [9, 12, 2, 2], quadro: [9, 10, 2, 2], estante: [7, 12, 2, 2], servidor: [9, 14, 2, 2] };

interface Comum {
  sala: string;
  parede: [number, number];
  piso: [number, number];
  enfeite: Enfeite;
  /** Largura mínima, em peças (padrão 10). */
  minimo?: number;
}
/** As salas de trabalho, com até duas fileiras de mesas. */
/** A Retenção começa com 16 peças: 8 para as mesas, 8 para o quadro das saídas. */
export const LARGURA_MINIMA_DA_RETENCAO = 16;
const DE_CIMA: Comum[] = [
  { sala: "Financeiro", parede: [0, 7], piso: [10, 5], enfeite: "grafico" },
  { sala: "Aquisição", parede: [0, 11], piso: [13, 7], enfeite: "quadro" },
  // mais larga: o quadro com os motivos das últimas saídas fica no canto direito
  { sala: "Retenção", parede: [0, 9], piso: [10, 9], enfeite: "grafico", minimo: LARGURA_MINIMA_DA_RETENCAO },
];
/** Depois da sala Clientes, na fileira de baixo. */
const DE_BAIXO: Comum[] = [
  { sala: "Conteúdo", parede: [0, 11], piso: [10, 11], enfeite: "quadro" },
  { sala: "Incubadora", parede: [0, 9], piso: [13, 5], enfeite: "grafico" },
  { sala: "Tecnologia", parede: [0, 7], piso: [10, 7], enfeite: "servidor" },
];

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
export function larguraDaSala(n: number, minimo = 10): number {
  return Math.max(minimo, 3 * colunasDeMesas(n) + 3);
}

/** Lugares da sala da Direção, na ordem em que os bonecos sentam. */
const DIRECAO_X = [16, 18, 20];

export function montarPlanta(quantos: Record<string, number>): Planta {
  const n = (sala: string) => Math.max(0, Math.floor(quantos[sala] ?? 0));
  const larguraDeCima = 12 + 13 + DE_CIMA.reduce((s, r) => s + larguraDaSala(n(r.sala), r.minimo), 0);
  const larguraDeBaixo = larguraDaSalaDeClientes(n("Clientes")) + DE_BAIXO.reduce((s, r) => s + larguraDaSala(n(r.sala), r.minimo), 0) + LARGURA_DA_REUNIAO;
  const W = Math.max(larguraDeCima, larguraDeBaixo);
  const camadas = Object.fromEntries(NOMES_DAS_CAMADAS.map((k) => [k, new Array<number>(W * LINHAS).fill(0)])) as Record<NomeDaCamada, number[]>;
  const lugares: Lugar[] = [];
  const salas: SalaNaPlanta[] = [];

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

  // ---- CEO: x 0..11. Só a sua mesa, a estante, as plantas e o sofá.
  caixa("CEO", 0, 0, 12, [0, 9], [13, 11]);
  bloco("sobre", 3, 0, 7, 12, 2, 2);
  bloco("sobre", 9, 0, 15, 2, 1, 2);
  bloco("moveis", 1, 2, 6, 10, 1, 2);
  bloco("moveis", 10, 2, 6, 12, 1, 2);
  bloco("moveis", 4, 4, 1, 5, 3, 2);
  bloco("sobre", 4, 4, 10, 7, 1, 1);
  bloco("sobre", 6, 4, 11, 9, 1, 1);
  bloco("moveis", 9, 6, 0, 17, 2, 2);
  if (n("CEO") > 0) {
    bloco("moveis", 5, 2, 2, 10, 1, 2);
    lugares.push({ sala: "CEO", x: 5 * T, y: 2 * T + 2, olhaParaCima: false });
  }

  // ---- Direção: x 12..24. A mesa de reunião fica; só há cadeira para quem senta.
  caixa("Direção", 12, 0, 13, [0, 5], [13, 5]);
  bloco("sobre", 15, 0, 9, 10, 2, 2);
  bloco("sobre", 19, 0, 9, 12, 2, 2);
  bloco("moveis", 13, 2, 6, 8, 1, 2);
  bloco("moveis", 23, 2, 6, 10, 1, 2);
  bloco("sobre", 15, 5, 10, 28, 3, 2);
  bloco("sobre", 18, 5, 10, 28, 3, 2);
  const naDirecao = Math.min(n("Direção"), 6);
  for (let k = 0; k < naDirecao; k++) {
    const x = DIRECAO_X[k % 3]!;
    if (k < 3) {
      bloco("moveis", x, 4, 2, 8, 1, 2);
      lugares.push({ sala: "Direção", x: x * T, y: 3 * T + 10, olhaParaCima: false });
    } else {
      bloco("frente", x, 7, 3, 8, 1, 2);
      lugares.push({ sala: "Direção", x: x * T, y: 7 * T - 34, olhaParaCima: true });
    }
  }

  // ---- salas comuns: mesas em duas fileiras, uma por boneco
  const comum = (r: Comum, x0: number, y0: number) => {
    const quantas = n(r.sala);
    const w = larguraDaSala(quantas, r.minimo);
    caixa(r.sala, x0, y0, w, r.parede, r.piso);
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
      lugares.push({ sala: r.sala, x: x * T, y: y * T + 2, olhaParaCima: false });
    }
    return w;
  };
  let x = 25;
  for (const r of DE_CIMA) x += comum(r, x, 0);
  // ---- Clientes: uma cadeira por lugar, em três fileiras; quem senta é cada cliente ativo
  const cadeiras: Lugar[] = [];
  {
    const quantas = n("Clientes");
    const w = larguraDaSalaDeClientes(quantas);
    const y0 = FILEIRA_DE_BAIXO;
    caixa("Clientes", 0, y0, w, [0, 5], [13, 9]);
    bloco("sobre", 2, y0, 9, 10, 2, 2);
    bloco("sobre", w - 4, y0, 15, 2, 1, 2);
    bloco("moveis", w - 2, y0 + 7, 6, 12, 1, 2);
    const cols = Math.max(1, Math.ceil(quantas / FILEIRAS_DE_CLIENTES));
    for (let k = 0; k < quantas; k++) {
      const cx = 2 + 3 * (k % cols);
      const cy = y0 + 2 + 3 * Math.floor(k / cols);
      bloco("moveis", cx, cy, 0, 8, 1, 2); // cadeira
      cadeiras.push({ sala: "Clientes", x: cx * T, y: cy * T + 2, olhaParaCima: false });
    }
    x = w;
  }
  for (const r of DE_BAIXO) x += comum(r, x, FILEIRA_DE_BAIXO);

  // ---- Reunião: uma mesa grande e ninguém sentado; os convocados aparecem em volta durante a reunião
  const y0 = FILEIRA_DE_BAIXO;
  caixa("Reunião", x, y0, LARGURA_DA_REUNIAO, [0, 5], [13, 5]);
  bloco("sobre", x + 2, y0, 9, 10, 2, 2);
  bloco("sobre", x + 8, y0, 9, 12, 2, 2);
  bloco("moveis", x + 1, y0 + 2, 6, 8, 1, 2);
  bloco("moveis", x + LARGURA_DA_REUNIAO - 2, y0 + 2, 6, 10, 1, 2);
  for (const dx of [2, 5, 8]) bloco("sobre", x + dx, y0 + 5, 10, 28, 3, 2);
  const lugaresDaReuniao: Lugar[] = [];
  // um em cima, um embaixo, alternando, para os nomes não se encostarem
  for (const dx of [2, 4, 6, 8, 10]) {
    lugaresDaReuniao.push({ sala: "Reunião", x: (x + dx) * T, y: (y0 + 3) * T + 10, olhaParaCima: false });
    lugaresDaReuniao.push({ sala: "Reunião", x: (x + dx + 1) * T, y: (y0 + 7) * T - 34, olhaParaCima: true });
  }
  const mesa = { x: (x + 2) * T, y: (y0 + 5) * T, largura: 9 * T, altura: 2 * T };

  // ---- corredores
  for (const y of CORREDORES) for (let cx = 0; cx < W; cx++) por("chao", cx, y, c(10 + (cx % 3), 7 + (y % 2)));

  return { colunas: W, linhas: LINHAS, camadas, lugares, salas, cadeiras, reuniao: { mesa, lugares: lugaresDaReuniao } };
}
