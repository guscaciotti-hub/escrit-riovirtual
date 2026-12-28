import Link from "next/link";
import { IconAlertTriangle, IconChevronRight } from "@tabler/icons-react";
import { cx } from "@/components/comum/classes";
import type { BlocoConteudo, LinhaConteudo } from "@/lib/tipos";

/** Os blocos de conteúdo de uma área ou da busca: números em destaque e linhas. */
export function Blocos({ blocos }: { blocos: BlocoConteudo[] }) {
  return (
    <div className="blocos">
      {blocos.map((b, i) => (
        <section key={`${b.titulo}-${i}`} className="bc" data-bloco-conteudo={b.titulo}>
          <h3 className="bc-titulo">{b.titulo}</h3>
          {b.destaques.length > 0 && (
            <dl className="bc-destaques">
              {b.destaques.map((d) => (
                <div key={d.rotulo} className={cx("bc-destaque", d.alerta && "alerta")}>
                  <dt>{d.rotulo}</dt>
                  <dd>{d.valor}</dd>
                </div>
              ))}
            </dl>
          )}
          {b.nota && (
            <p className="bc-nota">
              <IconAlertTriangle className="ico" aria-hidden="true" />
              {b.nota}
            </p>
          )}
          {b.linhas.length > 0 ? (
            <ul className="bc-linhas">
              {b.linhas.map((l, j) => (
                <Linha key={j} linha={l} />
              ))}
            </ul>
          ) : (
            b.vazio && <p className="bc-vazio">{b.vazio}</p>
          )}
        </section>
      ))}
    </div>
  );
}

function Linha({ linha: l }: { linha: LinhaConteudo }) {
  const miolo = (
    <>
      <span className="bc-principal">{l.principal}</span>
      {l.valor && <span className="bc-valor">{l.valor}</span>}
      {(l.detalhe || l.quando) && (
        <span className="bc-detalhe">
          {l.alerta && <IconAlertTriangle className="ico" aria-label="atenção" />}
          {[l.detalhe, l.quando].filter(Boolean).join(" · ")}
        </span>
      )}
      {l.href && <IconChevronRight className="ico bc-ir" aria-hidden="true" />}
    </>
  );
  return (
    <li className={cx("bc-linha", l.alerta && "alerta")}>
      {l.href ? (
        <Link href={l.href} className="bc-miolo">
          {miolo}
        </Link>
      ) : (
        <div className="bc-miolo">{miolo}</div>
      )}
    </li>
  );
}
