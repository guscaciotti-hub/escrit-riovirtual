import { formatarInteiro } from "@/lib/formato";

/**
 * O sinal de "aproximadamente". É desenhado, e não escrito, porque o recorte
 * das fontes da marca não traz esse caractere e cada aparelho o mostraria de
 * um jeito.
 */
export function Aprox() {
  return (
    <svg className="aprox" viewBox="0 0 24 18" aria-hidden="true" focusable="false">
      <path d="M3 7C5.5 3.2 9 3.2 12 5.6c3 2.4 6.5 2.4 9-1.4M3 14c2.5-3.8 6-3.8 9-1.4 3 2.4 6.5 2.4 9-1.4" />
    </svg>
  );
}

/**
 * Um número inteiro com separador de milhar; com o sinal de aproximado quando
 * é estimativa do banco. Sem valor, um traço: o que não pôde ser lido nunca
 * aparece como zero.
 */
export function Numero({ valor, aprox = false }: { valor: number | null; aprox?: boolean }) {
  if (valor === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="so-leitor">não lido</span>
      </>
    );
  }
  return (
    <>
      {aprox && (
        <>
          <Aprox />
          <span className="so-leitor">aproximadamente </span>
        </>
      )}
      {formatarInteiro(valor)}
    </>
  );
}
