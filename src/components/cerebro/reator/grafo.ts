import type { Bloco, ConexaoEntreSalas } from "@/lib/reator";

export type TipoDeNo = "bloco" | "sala" | "local" | "chat";

export interface NoDoGrafo {
  nome: string;
  tipo: TipoDeNo;
  /** Índice do bloco (no anel) a que o nó pertence: tocar no nó abre esse bloco. */
  bloco: number;
  /** Uma linha curta para mostrar ao passar o mouse. */
  detalhe: string;
}

export interface Grafo {
  nos: NoDoGrafo[];
  ligacoes: [number, number][];
}

const NOME_DO_TIPO: Record<TipoDeNo, string> = { bloco: "bloco", sala: "sala do Cérebro", local: "sala do escritório", chat: "chat" };
export { NOME_DO_TIPO };

/**
 * O mapa de ligações do centro do Reator, como o gráfico do Obsidian: cada
 * bloco, cada sala do Cérebro, cada sala do escritório e cada chat é um ponto;
 * as linhas ligam o chat ao bloco e à sala do escritório onde ele senta, a sala
 * do Cérebro ao bloco, e as salas que conversam entre si.
 */
export function montarGrafo(blocos: Bloco[], conexoes: ConexaoEntreSalas[]): Grafo {
  const nos: NoDoGrafo[] = [];
  const ligacoes: [number, number][] = [];
  const chaves = new Map<string, number>();
  const no = (chave: string, novo: NoDoGrafo) => {
    const ja = chaves.get(chave);
    if (ja !== undefined) return ja;
    nos.push(novo);
    chaves.set(chave, nos.length - 1);
    return nos.length - 1;
  };
  const ligar = (a: number, b: number) => {
    if (a !== b && !ligacoes.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) ligacoes.push([a, b]);
  };

  // os blocos primeiro: os índices dos nós de bloco são os mesmos do anel
  blocos.forEach((b, i) => no(`b${b.id}`, { nome: b.nome, tipo: "bloco", bloco: i, detalhe: `${b.principal.valor} ${b.principal.rotulo}` }));
  blocos.forEach((b, i) => {
    for (const s of b.salas) ligar(i, no(`s${s.id}`, { nome: s.nome, tipo: "sala", bloco: i, detalhe: `${s.registros} ${s.registros === 1 ? "registro" : "registros"}` }));
    for (const p of b.participantes) {
      const chat = no(`c${i}:${p.nome}`, { nome: p.nome, tipo: "chat", bloco: i, detalhe: `${p.registros} ${p.registros === 1 ? "registro" : "registros"} · ${p.pendencias} ${p.pendencias === 1 ? "pendência" : "pendências"}` });
      ligar(chat, i);
      if (p.sala) ligar(chat, no(`l${p.sala}`, { nome: p.sala, tipo: "local", bloco: i, detalhe: "sala do escritório" }));
    }
  });
  for (const c of conexoes) {
    const a = chaves.get(`s${c.de}`);
    const b = chaves.get(`s${c.para}`);
    if (a !== undefined && b !== undefined) ligar(a, b);
  }
  return { nos, ligacoes };
}

/** Número pseudoaleatório estável a partir de um índice (o mapa sai igual a cada abertura). */
function semente(i: number) {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Posições do mapa num disco de raio `raio`: cada bloco fica fixo na direção
 * do seu campo no anel; os outros pontos se acomodam por forças (repulsão
 * entre todos, mola nas ligações), sem sair do disco.
 */
export function posicionarGrafo(grafo: Grafo, raio: number, anguloDoBloco: (i: number) => number): { x: number; y: number }[] {
  const n = grafo.nos.length;
  const pos = grafo.nos.map((no, i) => {
    if (no.tipo === "bloco") {
      const a = anguloDoBloco(no.bloco);
      return { x: Math.cos(a) * raio * 0.72, y: Math.sin(a) * raio * 0.72 };
    }
    const a = anguloDoBloco(no.bloco) + (semente(i) - 0.5) * 1.2;
    const d = raio * (0.2 + semente(i + 99) * 0.6);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  const mola = raio * 0.28;
  for (let passo = 0; passo < 260; passo++) {
    const forca = pos.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const pi = pos[i]!;
        const pj = pos[j]!;
        const dx = pi.x - pj.x;
        const dy = pi.y - pj.y;
        const d2 = Math.max(dx * dx + dy * dy, 0.0004);
        const f = (raio * raio * 0.012) / d2;
        const d = Math.sqrt(d2);
        forca[i]!.x += (dx / d) * f;
        forca[i]!.y += (dy / d) * f;
        forca[j]!.x -= (dx / d) * f;
        forca[j]!.y -= (dy / d) * f;
      }
    for (const [a, b] of grafo.ligacoes) {
      const pa = pos[a]!;
      const pb = pos[b]!;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const d = Math.max(Math.hypot(dx, dy), 0.001);
      const f = (d - mola) * 0.08;
      forca[a]!.x += (dx / d) * f;
      forca[a]!.y += (dy / d) * f;
      forca[b]!.x -= (dx / d) * f;
      forca[b]!.y -= (dy / d) * f;
    }
    const passoMax = raio * 0.05 * (1 - passo / 300);
    for (let i = 0; i < n; i++) {
      if (grafo.nos[i]!.tipo === "bloco") continue;
      const p = pos[i]!;
      const f = forca[i]!;
      // um puxão leve para o centro, para o mapa não grudar na borda
      f.x -= p.x * 0.02;
      f.y -= p.y * 0.02;
      const m = Math.hypot(f.x, f.y);
      const k = m > passoMax ? passoMax / m : 1;
      p.x += f.x * k;
      p.y += f.y * k;
      const d = Math.hypot(p.x, p.y);
      if (d > raio * 0.92) {
        p.x *= (raio * 0.92) / d;
        p.y *= (raio * 0.92) / d;
      }
    }
  }
  return pos;
}
