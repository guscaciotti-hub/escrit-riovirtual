import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";
import { Moldura } from "@/components/moldura/moldura";
import { plural } from "@/components/comum/classes";
import type { SalaNaLista } from "@/lib/tipos";

/** As salas, em lista. Cada uma abre a sua página, com link próprio (/salas/3) para salvar nos favoritos. */
export function ListaDeSalas({ salas, hora, atualizando, aoAtualizar }: { salas: SalaNaLista[]; hora: string; atualizando: boolean; aoAtualizar: () => void }) {
  return (
    <Moldura secao="salas" leitura={{ hora, esperando: atualizando, aoAtualizar }}>
      <main className="pagina">
        <p className="sobre">Frentes de trabalho</p>
        <h1 className="pagina-titulo">Salas</h1>
        <p className="pagina-apoio">{salas.length === 0 ? "Nenhuma sala no banco ainda." : `${plural(salas.length, "sala", "salas")}. Toque numa sala para abrir.`}</p>
        <ul className="salas">
          {salas.map((sala) => (
            <li key={sala.id} data-sala={sala.id}>
              <Link className="sala" href={`/salas/${sala.id}`}>
                <span className="sala-nome">
                  {sala.nome}
                  {sala.canal && <span className="sala-canal">{sala.canal}</span>}
                </span>
                <span className="sala-fim">
                  {sala.pendencias > 0 && <span className="selo selo-pendencia">{plural(sala.pendencias, "pendência", "pendências")}</span>}
                  <span className={`selo selo-estado-${sala.estado}`}>{sala.estado}</span>
                  <IconChevronRight className="ico" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </Moldura>
  );
}
