/**
 * Medidas do anel do Reator, em pixels do palco: o centro, o raio de fora e o
 * de dentro da faixa onde ficam os campos. O núcleo 3D e os campos usam as
 * mesmas contas, para o emaranhado caber certinho dentro do anel.
 */
export function medidasDoAnel(largura: number, altura: number) {
  const estreito = largura < 600;
  // o que gira por fora vai até ~1,22 R: o anel inteiro cabe no palco, sem corte (no celular em pé, também nas laterais)
  const R = Math.max(60, estreito ? Math.min((largura / 2 - 10) / 1.22, (altura / 2 - 12) / 1.22) : Math.min(largura * 0.36, (altura / 2 - 14) / 1.22));
  const r = R * RAZAO_DENTRO;
  return { cx: largura / 2, cy: altura / 2, R, r, estreito };
}

/** O anel de vidro é uma faixa fina: o raio de dentro é 88% do de fora. */
export const RAZAO_DENTRO = 0.88;
/** Os nomes dos campos correm em arco pelo meio da faixa de vidro, junto da borda de fora. */
export const RAZAO_ROTULO = 0.94;
/** A bola do centro, onde fica o mapa de ligações. */
export const RAZAO_BOLA = 0.64;

/** Ângulo (em radianos) do início do campo i de n: o primeiro fica centrado no alto. */
export function inicioDoCampo(i: number, n: number) {
  return -Math.PI / 2 - Math.PI / n + (i * 2 * Math.PI) / n;
}

/** Contorno de um campo: um pedaço da faixa entre os dois raios, com uma folga nas pontas. */
export function contornoDoCampo(cx: number, cy: number, R: number, r: number, a0: number, a1: number) {
  const p = (raio: number, a: number) => `${(cx + Math.cos(a) * raio).toFixed(2)} ${(cy + Math.sin(a) * raio).toFixed(2)}`;
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${p(R, a0)} A ${R} ${R} 0 ${grande} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${grande} 0 ${p(r, a0)} Z`;
}
