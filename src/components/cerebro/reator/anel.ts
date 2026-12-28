/**
 * Medidas do anel do Reator, em pixels do palco: o centro, o raio de fora e o
 * de dentro da faixa onde ficam os campos. O núcleo 3D e os campos usam as
 * mesmas contas, para o emaranhado caber certinho dentro do anel.
 */
export function medidasDoAnel(largura: number, altura: number) {
  const estreito = largura < 600;
  const R = estreito ? Math.min(largura * 0.47, altura * 0.42) : Math.min(largura * 0.4, altura * 0.46);
  const r = R * (estreito ? 0.62 : 0.6);
  return { cx: largura / 2, cy: altura / 2 + (estreito ? 0 : 10), R, r, estreito };
}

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
