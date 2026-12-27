import { cx } from "@/components/comum/classes";
import { Aprox } from "@/components/comum/numero";

/** O que cada sinal da tela quer dizer. Em tela estreita fica só o essencial. */
export function Legenda({ vivoAteDias, comEstimativa, className }: { vivoAteDias: number; comEstimativa: boolean; className?: string }) {
  return (
    <ul className={cx("legenda", className)} aria-label="Legenda">
      <li>
        <span className="sinal sinal-vivo" />
        <span>
          <b>Vivo</b> · <span className="so-largo">registro </span>
          {vivoAteDias === 1 ? "no último dia" : `nos últimos ${vivoAteDias} dias`}
        </span>
      </li>
      <li>
        <span className="sinal sinal-parado" />
        <b>Parado</b>
      </li>
      {comEstimativa && (
        <li>
          <Aprox />
          <span>
            <b>Estimativa</b>
            <span className="so-largo"> do banco</span>
          </span>
        </li>
      )}
      <li className="so-largo">
        <span className="escala" aria-hidden="true">
          <i style={{ width: 5, height: 5 }} />
          <i style={{ width: 8, height: 8 }} />
          <i style={{ width: 12, height: 12 }} />
        </span>
        <span>Cada ponta é uma tabela; maior, mais registros</span>
      </li>
    </ul>
  );
}
