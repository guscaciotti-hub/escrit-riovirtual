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
  /** As faixas A, B e C da sala Clientes, lado a lado (só quando a contagem traz "Clientes:A" etc.), em pixels. */
  faixas: { faixa: string; x: number; y: number; largura: number; altura: number; lugares: number }[];
  /** A zona dos líderes da sala Clientes (Retenção): o retângulo dela, em pixels, ou null sem líderes. */
  zonaDosLideres: { x: number; y: number; largura: number; altura: number } | null;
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
    // a Retenção não tem sala própria: os líderes dela (Vigia de Gasto, Leitor de WhatsApp) ficam na zona dos líderes da sala Clientes
    deitada: [["CEO", "Direção", "Financeiro", "Aquisição"], ["Clientes"]],
    emPe: [["CEO", "Direção"], ["Financeiro", "Aquisição"], ["Clientes"]],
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
export const NOMES_DAS_FAIXAS = ["A", "B", "C"] as const;
/** Lugares de cada faixa da sala Clientes, se a contagem os traz ("Clientes:A", "Clientes:B", "Clientes:C"); senão null. */
function faixasDaContagem(quantos: Record<string, number>): number[] | null {
  const v = NOMES_DAS_FAIXAS.map((f) => quantos[`Clientes:${f}`]);
  return v.every((x) => x === undefined) ? null : v.map((x) => Math.max(0, Math.floor(x ?? 0)));
}
/** Colunas de cadeiras da sala Clientes com fc fileiras: por faixa (somadas, mais uma peça por divisória) ou da sala toda. */
function colunasDeClientes(total: number, fc: number, faixas: number[] | null): number {
  if (!faixas) return Math.max(1, Math.ceil(total / fc));
  const usadas = faixas.filter((l) => l > 0);
  return Math.max(1, usadas.reduce((s, l) => s + Math.ceil(l / fc), 0) + Math.ceil(Math.max(0, usadas.length - 1) / 3));
}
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
/** Retenção (sala própria, só quando uma fileira a pede): uma fileira de mesas, dois bonecos lado a lado já cabem na largura mínima (8). */
export function larguraDaRetencao(n: number): number {
  return Math.max(8, 3 * Math.max(1, n) + 2);
}
/** Zona dos líderes na sala Clientes: 4 peças por líder (mesa e a linha da função embaixo), mais a divisória. */
export const larguraDaZonaDosLideres = (lideres: number) => (lideres > 0 ? 4 * lideres + 2 : 0);
/** Com líderes, a sala Clientes tem pelo menos esta altura (boneco, mesa e a função embaixo, sem espremer). */
export const ALTURA_MINIMA_COM_LIDERES = 11;
/** Na tela estreita, a zona dos líderes fica em cima das cadeiras, com esta altura (divisória incluída). */
export const ALTURA_DA_ZONA_EM_CIMA = 10;

/** Encaixe sob medida (andar Negócio): a planta toma a forma da área da tela. */
export interface Encaixe {
  /** Largura ÷ altura da área onde o mapa aparece. */
  aspecto: number;
  /**
   * Tela estreita (em pé): a largura da área em pixels. O mapa ocupa a largura toda e a página rola;
   * a sala Clientes ganha fileiras até cada coluna de cadeiras ter `colunaPx` (os nomes não se encostam)
   * e a zona dos líderes vai para cima das cadeiras.
   */
  larguraPx?: number;
  colunaPx?: number;
  /** Andar compacto: a largura em peças (a mesma do andar de cima, para os bonecos terem o mesmo tamanho). */
  colunas?: number;
  /** Andar compacto: as mesas de cada sala numa fileira só (a sala fica mais baixa que as de cima). */
  mesasNumaFileira?: boolean;
}

interface FileiraMontada {
  y0: number;
  h: number;
  salas: { sala: string; x0: number; w: number }[];
}

/** Quantas fileiras de mesas uma sala comum usa (1 ou 2). */
const fileirasDeMesas = (n: number) => (n > 1 ? 2 : 1);

/**
 * Encaixe do andar Negócio: cada fileira vai de ponta a ponta (larguras
 * esticadas pelo número de bonecos), a altura de cada fileira é a da sala mais
 * cheia (mesas + 1 peça de folga), corredor de 1 peça, e a sala Clientes
 * escolhe quantas fileiras de cadeiras deixam o mapa maior na tela.
 */
function encaixar(fileiras: string[][], n: (s: string) => number, aspecto: number, faixas: number[] | null, lideres = 0, estreita?: { larguraPx: number; colunaPx: number }, compacto?: { colunas: number }): { W: number; LINHAS: number; linhas: FileiraMontada[]; fileirasDeClientes: number } {
  const zona = larguraDaZonaDosLideres(lideres);
  const minimo = (sala: string, fc: number) =>
    sala === "CEO" ? LARGURA_DO_CEO : sala === "Direção" ? LARGURA_DA_DIRECAO : sala === "Retenção" ? larguraDaRetencao(n(sala)) : sala === "Clientes" ? (estreita ? Math.max(10, 3 * colunasDeClientes(n(sala), fc, faixas) + 3, zona + 2) : Math.max(10, 3 * colunasDeClientes(n(sala), fc, faixas) + 3) + zona) : sala === "Reunião" ? LARGURA_DA_REUNIAO : compacto ? Math.max(8, 3 * Math.max(1, n(sala)) + 2) : larguraDaSala(n(sala));
  const altura = (sala: string, fc: number) =>
    sala === "Clientes" ? (estreita ? 3 * fc + 3 + (lideres > 0 ? ALTURA_DA_ZONA_EM_CIMA : 0) : Math.max(3 * fc + 3, lideres > 0 ? ALTURA_MINIMA_COM_LIDERES : 0)) : sala === "Direção" ? (Math.min(n(sala), 4) > 2 ? 10 : 8) : sala === "CEO" || sala === "Retenção" ? 8 : sala === "Reunião" ? ALTURA_SALA : compacto ? 7 : 4 * fileirasDeMesas(n(sala)) + 4;
  const peso = (sala: string) => Math.max(1, n(sala));
  const medir = (fc: number) => {
    const alturas = fileiras.map((f) => Math.max(...f.map((sala) => altura(sala, fc))));
    const H = alturas.reduce((a, b) => a + b, 0) + Math.max(0, fileiras.length - 1);
    const Wmin = Math.max(10, ...fileiras.map((f) => f.reduce((a, sala) => a + minimo(sala, fc), 0)));
    return { alturas, H, Wmin, escala: Math.min(aspecto / Wmin, 1 / H) };
  };
  // Clientes: a quantidade de fileiras de cadeiras que deixa o mapa maior na tela
  let fc = 1;
  if (estreita && fileiras.some((f) => f.includes("Clientes"))) {
    // tela estreita: a menor quantidade de fileiras em que cada coluna de cadeiras tem a largura de um nome;
    // se nenhuma der, a que deixa as peças maiores
    let menor = Infinity;
    for (let k = 1; k <= 12; k++) {
      const { Wmin } = medir(k);
      if ((3 * estreita.larguraPx) / Wmin >= estreita.colunaPx) {
        fc = k;
        break;
      }
      if (Wmin < menor) ((menor = Wmin), (fc = k));
    }
  } else if (fileiras.some((f) => f.includes("Clientes"))) {
    let melhor = medir(1).escala;
    for (let k = 2; k <= 12; k++) {
      const e = medir(k).escala;
      if (e > melhor * 1.0001) {
        melhor = e;
        fc = k;
      }
    }
  }
  const { alturas, H, Wmin } = medir(fc);
  // a largura acompanha a da tela; nunca menor que o mínimo
  const W = estreita ? Wmin : compacto ? Math.max(Wmin, compacto.colunas) : Math.max(Wmin, Math.floor(H * aspecto));
  let y = 0;
  const linhas = fileiras.map((f, i) => {
    const mins = f.map((sala) => minimo(sala, fc));
    const sobra = W - mins.reduce((a, b) => a + b, 0);
    const pesos = f.map(peso);
    const total = pesos.reduce((a, b) => a + b, 0);
    const ws = mins.map((mn, k) => mn + Math.floor((sobra * pesos[k]!) / total));
    // o que sobrou do arredondamento vai para a sala com mais bonecos
    const maior = pesos.indexOf(Math.max(...pesos));
    ws[maior]! += W - ws.reduce((a, b) => a + b, 0);
    let x = 0;
    const salas = f.map((sala, k) => {
      const r = { sala, x0: x, w: ws[k]! };
      x += ws[k]!;
      return r;
    });
    const linha = { y0: y, h: alturas[i]!, salas };
    y += alturas[i]! + 1;
    return linha;
  });
  return { W, LINHAS: H, linhas, fileirasDeClientes: fc };
}

/** Posições espalhadas: `quantas` colunas de `largura` peças dentro de [x0+1, x0+w-1). */
const espalhar = (x0: number, w: number, quantas: number, largura: number) =>
  Array.from({ length: quantas }, (_, k) => {
    const passo = (w - 2) / quantas;
    return x0 + 1 + Math.min(Math.floor(k * passo + (passo - largura) / 2 + 0.5), w - 2 - largura);
  }).map((x) => Math.max(x0 + 1, x));

/**
 * Monta um andar: as salas de cada fileira, lado a lado, na ordem dada.
 * Sem fileiras, monta os dois andares deitados, um embaixo do outro.
 */
export function montarPlanta(quantos: Record<string, number>, fileiras: string[][] = [...FILEIRAS.negocio.deitada, ...FILEIRAS.projetos.deitada], encaixe?: Encaixe): Planta {
  const n = (sala: string) => Math.max(0, Math.floor(quantos[sala] ?? 0));
  const faixasDeClientes = faixasDaContagem(quantos);
  // líderes da Retenção sentados na sala Clientes: os bonecos da Retenção mais o lugar reservado
  const lideres = Math.max(0, Math.floor(quantos["Clientes:lideres"] ?? 0));
  const larguraDe = (sala: string) =>
    sala === "CEO" ? LARGURA_DO_CEO : sala === "Direção" ? LARGURA_DA_DIRECAO : sala === "Reunião" ? LARGURA_DA_REUNIAO : sala === "Retenção" ? larguraDaRetencao(n(sala)) : sala === "Clientes" ? (faixasDeClientes ? Math.max(10, 3 * colunasDeClientes(n(sala), FILEIRAS_DE_CLIENTES, faixasDeClientes) + 3) : larguraDaSalaDeClientes(n(sala))) + larguraDaZonaDosLideres(lideres) : larguraDaSala(n(sala));
  const compacta = !!encaixe && encaixe.aspecto > 0;
  const zonaEmCima = compacta && !!encaixe!.larguraPx;
  const mesasNumaFileira = compacta && !!encaixe!.mesasNumaFileira;
  let W: number;
  let LINHAS: number;
  let montadas: FileiraMontada[];
  let fileirasDeClientes = FILEIRAS_DE_CLIENTES;
  if (compacta) {
    const e = encaixar(fileiras, n, encaixe!.aspecto, faixasDeClientes, lideres, encaixe!.larguraPx ? { larguraPx: encaixe!.larguraPx, colunaPx: encaixe!.colunaPx ?? 72 } : undefined, encaixe!.mesasNumaFileira ? { colunas: encaixe!.colunas ?? 0 } : undefined);
    ({ W, LINHAS } = e);
    montadas = e.linhas;
    fileirasDeClientes = e.fileirasDeClientes;
  } else {
    const larguras = fileiras.map((f) => f.reduce((s, sala) => s + larguraDe(sala), 0));
    W = Math.max(10, ...larguras);
    LINHAS = fileiras.length * ALTURA_SALA + Math.max(0, fileiras.length - 1) * CORREDOR;
    montadas = fileiras.map((f, i) => {
      // fileira mais curta fica no meio
      let x = Math.floor((W - larguras[i]!) / 2);
      return {
        y0: i * (ALTURA_SALA + CORREDOR),
        h: ALTURA_SALA,
        salas: f.map((sala) => {
          const r = { sala, x0: x, w: larguraDe(sala) };
          x += r.w;
          return r;
        }),
      };
    });
  }
  const camadas = Object.fromEntries(NOMES_DAS_CAMADAS.map((k) => [k, new Array<number>(W * LINHAS).fill(0)])) as Record<NomeDaCamada, number[]>;
  const lugares: Lugar[] = [];
  const cadeiras: Lugar[] = [];
  let zonaDosLideres: Planta["zonaDosLideres"] = null;
  const salas: SalaNaPlanta[] = [];
  const faixas: Planta["faixas"] = [];
  let reuniao: Planta["reuniao"] = null;

  const por = (camada: NomeDaCamada, x: number, y: number, gid: number) => {
    if (x >= 0 && x < W && y >= 0 && y < LINHAS) camadas[camada][y * W + x] = gid;
  };
  const bloco = (camada: NomeDaCamada, x: number, y: number, col: number, lin: number, w: number, h: number, fonte = m) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) por(camada, x + dx, y + dy, fonte(col + dx, lin + dy));
  };
  /** Caixa de paredes: (x0,y0) é o canto de fora; w e h contam as paredes. */
  const caixa = (nome: string, x0: number, y0: number, w: number, parede: [number, number], piso: [number, number], h = ALTURA_SALA) => {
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

  const construir = (sala: string, x0: number, y0: number, w: number, h: number) => {
    // na planta compacta tudo sobe uma peça e as mesas se espalham pela largura
    const d = compacta ? 1 : 0;
    if (sala === "CEO") {
      // só a sua mesa, a estante e uma planta
      caixa("CEO", x0, y0, w, [0, 9], [13, 11], h);
      const cx = x0 + Math.max(1, Math.floor((w - 3) / 2));
      bloco("sobre", x0 + 1, y0, 7, 12, 2, 2);
      bloco("moveis", x0 + w - 2, y0 + 2, 6, 12, 1, 2);
      bloco("moveis", cx, y0 + 5 - d, 1, 5, 3, 2);
      bloco("sobre", cx + 1, y0 + 5 - d, 10, 7, 1, 1);
      if (n("CEO") > 0) {
        bloco("moveis", cx + 1, y0 + 3 - d, 2, 10, 1, 2);
        lugares.push({ sala: "CEO", x: (cx + 1) * T, y: (y0 + 3 - d) * T + 2, olhaParaCima: false });
      }
    } else if (sala === "Direção") {
      // uma mesa de reunião pequena; só há cadeira para quem senta
      caixa("Direção", x0, y0, w, [0, 5], [13, 5], h);
      const mx = x0 + Math.max(1, Math.floor((w - 3) / 2));
      bloco("sobre", x0 + 2, y0, 9, 10, 2, 2);
      bloco("moveis", x0 + w - 2, y0 + 2, 6, 10, 1, 2);
      bloco("sobre", mx, y0 + 5 - d, 10, 28, 3, 2);
      const naDirecao = Math.min(n("Direção"), 4);
      for (let k = 0; k < naDirecao; k++) {
        // um só senta no meio; mais de um, dois em cima e dois embaixo
        const x = naDirecao === 1 ? mx + 1 : mx + (k % 2) * 2;
        if (k < 2) {
          bloco("moveis", x, y0 + 4 - d, 2, 8, 1, 2);
          lugares.push({ sala: "Direção", x: x * T, y: (y0 + 3 - d) * T + 10, olhaParaCima: false });
        } else {
          bloco("frente", x, y0 + 7 - d, 3, 8, 1, 2);
          lugares.push({ sala: "Direção", x: x * T, y: (y0 + 7 - d) * T - 34, olhaParaCima: true });
        }
      }
    } else if (sala === "Retenção") {
      // uma fileira de mesas, lado a lado
      const r = COMUNS.Retenção!;
      const quantas = n(sala);
      caixa(sala, x0, y0, w, r.parede, r.piso, h);
      const [col, lin, bw, bh] = ENFEITES[r.enfeite];
      bloco("sobre", x0 + 1, y0, col, lin, bw, bh);
      bloco("moveis", x0 + w - 2, y0 + h - 3, 6, 12, 1, 2);
      const xs = compacta ? espalhar(x0, w, Math.max(1, quantas), 2) : Array.from({ length: quantas }, (_, k) => x0 + 2 + 3 * k);
      for (let k = 0; k < quantas; k++) {
        const x = xs[k]!;
        bloco("moveis", x, y0 + 3 - d, 0, 8, 1, 2);
        bloco("moveis", x, y0 + 5 - d, 6, 18, 2, 2);
        bloco("sobre", x, y0 + 5 - d, 10, 7, 1, 1);
        lugares.push({ sala, x: x * T, y: (y0 + 3 - d) * T + 2, olhaParaCima: false });
      }
    } else if (sala === "Clientes") {
      // uma cadeira por lugar; quem senta é cada cliente ativo
      caixa("Clientes", x0, y0, w, [0, 5], [13, 9], h);
      // zona dos líderes (Retenção): outro piso, uma mesa por líder e uma divisória baixa; no canto esquerdo
      // da entrada, ou em cima das cadeiras na tela estreita
      const zw = larguraDaZonaDosLideres(lideres);
      if (zw) {
        const zx = x0 + 1;
        // na tela estreita, duas peças a mais em cima para o resumo da saúde caber em duas linhas
        const zy = y0 + (zonaEmCima ? 4 : 2);
        const largura = zonaEmCima ? w - 2 : zw - 1;
        const altura = zonaEmCima ? ALTURA_DA_ZONA_EM_CIMA - 3 : h - 3;
        for (let y = zy; y < zy + altura; y++) for (let x = zx; x < zx + largura; x++) por("chao", x, y, c(10 + ((x - zx) % 3), 9 + ((y - y0) % 2)));
        // divisória baixa, com passagem
        if (zonaEmCima) for (let x = zx; x < zx + largura - 3; x++) por("paredes", x, zy + altura, c(9, 2));
        else for (let y = zy; y < y0 + h - 2; y++) por("paredes", x0 + zw, y, c(9, 2));
        zonaDosLideres = { x: zx * T, y: zy * T, largura: largura * T, altura: altura * T };
        for (let k = 0; k < lideres; k++) {
          const lx = zx + 1 + 4 * k;
          bloco("moveis", lx, zy + 1 - d, 0, 8, 1, 2);
          bloco("moveis", lx, zy + 3 - d, 6, 18, 2, 2);
          bloco("sobre", lx, zy + 3 - d, 10, 7, 1, 1);
          lugares.push({ sala: "Retenção", x: lx * T, y: (zy + 1 - d) * T + 2, olhaParaCima: false });
        }
      }
      // daqui em diante, a sala é a de antes (faixas e cadeiras)
      if (!zonaEmCima) {
        x0 += zw;
        w -= zw;
      }
      bloco("sobre", x0 + 2, y0, 9, 10, 2, 2);
      bloco("sobre", x0 + w - 4, y0, 15, 2, 1, 2);
      bloco("moveis", x0 + w - 2, y0 + h - 3, 6, 12, 1, 2);
      if (zonaEmCima && zw) {
        y0 += ALTURA_DA_ZONA_EM_CIMA;
        h -= ALTURA_DA_ZONA_EM_CIMA;
      }
      const sentar = (xs: number[], cols: number, quantas: number) => {
        for (let k = 0; k < quantas; k++) {
          const cx = xs[k % cols]!;
          const cy = y0 + 2 + 3 * Math.floor(k / cols);
          bloco("moveis", cx, cy, 0, 8, 1, 2); // cadeira
          cadeiras.push({ sala: "Clientes", x: cx * T, y: cy * T + 2, olhaParaCima: false });
        }
      };
      if (faixasDeClientes) {
        // curva ABC: três faixas lado a lado (A à esquerda), cada uma com a largura das suas colunas
        const cols = faixasDeClientes.map((l) => (l > 0 ? Math.ceil(l / fileirasDeClientes) : 0));
        const soma = Math.max(1, cols.reduce((a, b) => a + b, 0));
        const dentro = w - 2 - 1; // sem as paredes e o canto da planta
        let x = x0 + 1;
        let restantes = dentro;
        NOMES_DAS_FAIXAS.forEach((faixa, i) => {
          if (!cols[i]) return;
          const ultima = cols.slice(i + 1).every((k) => !k);
          const largura = ultima ? restantes : Math.max(3 * cols[i]!, Math.round((dentro * cols[i]!) / soma));
          faixas.push({ faixa, x: x * T, y: (y0 + 2) * T, largura: largura * T, altura: (h - 3) * T, lugares: faixasDeClientes[i]! });
          sentar(espalhar(x - 1, largura + 2, cols[i]!, 1), cols[i]!, faixasDeClientes[i]!);
          x += largura;
          restantes -= largura;
        });
      } else {
        const quantas = n("Clientes");
        const cols = Math.max(1, Math.ceil(quantas / fileirasDeClientes));
        // na compacta, as cadeiras se espalham por toda a largura (deixando o canto da planta)
        const xs = compacta ? espalhar(x0, w - 1, cols, 1) : Array.from({ length: cols }, (_, k) => x0 + 2 + 3 * k);
        sentar(xs, cols, quantas);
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
      caixa(sala, x0, y0, w, r.parede, r.piso, h);
      const [col, lin, bw, bh] = ENFEITES[r.enfeite];
      bloco("sobre", x0 + 2, y0, col, lin, bw, bh);
      bloco("sobre", x0 + w - 4, y0, 15, 2, 1, 2);
      if (!compacta) bloco("moveis", x0 + 1, y0 + 2, 6, 8, 1, 2);
      bloco("moveis", x0 + w - 2, y0 + h - 4, 6, 12, 1, 2);
      const cols = mesasNumaFileira ? Math.max(1, quantas) : colunasDeMesas(quantas);
      // na compacta, as colunas de mesas se espalham pela largura (a planta fica no canto direito)
      const xs = compacta ? espalhar(x0, w - 1, cols, 2) : Array.from({ length: cols }, (_, k) => x0 + 2 + 3 * k);
      for (let k = 0; k < quantas; k++) {
        const x = xs[k % cols]!;
        const y = y0 + 2 + 4 * Math.floor(k / cols);
        bloco("moveis", x, y, 0, 8, 1, 2); // cadeira
        bloco("moveis", x, y + 2, 6, 18, 2, 2); // mesa
        bloco("sobre", x, y + 2, 10, 7, 1, 1); // monitor, visto de trás
        lugares.push({ sala, x: x * T, y: y * T + 2, olhaParaCima: false });
      }
    }
  };

  montadas.forEach((fileira, f) => {
    for (const r of fileira.salas) construir(r.sala, r.x0, fileira.y0, r.w, fileira.h);
    // corredor embaixo, menos na última fileira
    const corredor = compacta ? 1 : CORREDOR;
    if (f < montadas.length - 1) for (let y = fileira.y0 + fileira.h; y < fileira.y0 + fileira.h + corredor; y++) for (let cx = 0; cx < W; cx++) por("chao", cx, y, c(10 + (cx % 3), 7 + (y % 2)));
  });

  return { colunas: W, linhas: LINHAS, camadas, lugares, salas, cadeiras, zonaDosLideres, faixas, reuniao };
}
