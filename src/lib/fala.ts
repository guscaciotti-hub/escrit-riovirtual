/**
 * Prepara um texto escrito para ser lido em voz alta pelo navegador: tira
 * símbolos que a voz lê letra por letra (R$, %, parênteses, dois-pontos) e
 * escreve os valores como uma pessoa falaria ("18 mil e 700 reais").
 */

/** 18700 → "18 mil e 700"; 1750 → "mil 750"; 260 → "260". O "e" só onde uma pessoa diria. */
function valorFalado(n: number): string {
  if (n < 1000) return String(n);
  const mil = Math.floor(n / 1000);
  const resto = n % 1000;
  const cabeca = mil === 1 ? "mil" : `${mil} mil`;
  if (resto === 0) return cabeca;
  return resto < 100 || resto % 100 === 0 ? `${cabeca} e ${resto}` : `${cabeca} ${resto}`;
}

export function paraFala(texto: string): string {
  return (
    texto
      // R$ 35 mil / R$ 3,2 mil → 35 mil reais
      .replace(/R\$\s*(\d+(?:,\d+)?)\s*(mil|milh[õo]es|milh[ãa]o)\b/gi, (_, n, u) => `${n} ${u} reais`)
      // R$ 18.700,50 → 18 mil e 700 reais e 50 centavos
      .replace(/R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/g, (_, inteiro: string, cent?: string) => {
        const n = Number(inteiro.replace(/\./g, ""));
        const base = `${valorFalado(n)} ${n === 1 ? "real" : "reais"}`;
        return cent && cent !== "00" ? `${base} e ${Number(cent)} centavos` : base;
      })
      // 1.500 solto → mil e 500
      .replace(/\b(\d{1,3}(?:\.\d{3})+)\b/g, (_, n: string) => valorFalado(Number(n.replace(/\./g, ""))))
      .replace(/(\d)\s*%/g, "$1 por cento")
      .replace(/\/\s*100\b/g, " de 100")
      .replace(/\s*\(([^)]*)\)/g, ", $1,")
      .replace(/\s*[—–]\s*/g, ", ")
      .replace(/\s*;\s*/g, ", ")
      .replace(/:\s+/g, ". ")
      .replace(/[*_#>`→•]/g, " ")
      .replace(/\bvs\.?\s/gi, "contra ")
      .replace(/,\s*([.,!?])/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** Junta as frases em blocos de até ~220 letras: poucas pausas, sem passar do limite do Chrome. */
export function blocosDeFala(texto: string): string[] {
  const frases = texto.match(/[^.!?]+[.!?]*\s*/g)?.map((f) => f.trim()).filter(Boolean) ?? [texto];
  const blocos: string[] = [];
  for (const f of frases) {
    const ultimo = blocos.at(-1);
    if (ultimo && ultimo.length + f.length < 220) blocos[blocos.length - 1] = `${ultimo} ${f}`;
    else blocos.push(f);
  }
  return blocos;
}
