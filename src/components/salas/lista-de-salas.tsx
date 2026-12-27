"use client";

import { useReleitura } from "@/components/comum/use-releitura";
import { Leitura } from "@/components/moldura/leitura";
import { Moldura } from "@/components/moldura/moldura";
import { plural } from "@/components/comum/classes";
import type { SalaResumo } from "@/lib/tipos";

/**
 * As salas, em lista. O mapa do escritório e o conteúdo de cada sala entram
 * nas próximas etapas; por enquanto a tela prova que as salas vêm do banco.
 */
export function ListaDeSalas({ salas, lidoEm, lidoEmHora }: { salas: SalaResumo[]; lidoEm: string; lidoEmHora: string }) {
  const { atualizando, atualizar } = useReleitura(lidoEm);
  return (
    <Moldura secao="salas" leitura={<Leitura hora={lidoEmHora} atualizando={atualizando} aoAtualizar={atualizar} />}>
      <main className="pagina">
        <p className="sobre">Frentes de trabalho</p>
        <h1 className="pagina-titulo">Salas</h1>
        <p className="pagina-apoio">
          {salas.length === 0 ? "Nenhuma sala no banco ainda." : `${plural(salas.length, "sala", "salas")} no banco.`} Por enquanto, só a lista: o mapa do escritório e o que há dentro de cada sala entram nas
          próximas etapas.
        </p>
        <ul className="salas">
          {salas.map((sala) => (
            <li key={sala.id} className="sala" data-sala={sala.id}>
              <span className="sala-nome">
                {sala.nome}
                {sala.canal && <span className="sala-canal">{sala.canal}</span>}
              </span>
              <span className="selo">{sala.estado}</span>
            </li>
          ))}
        </ul>
      </main>
    </Moldura>
  );
}
