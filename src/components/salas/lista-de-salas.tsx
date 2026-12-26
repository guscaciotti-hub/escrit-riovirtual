"use client";

import { useReleitura } from "@/components/comum/use-releitura";
import type { SalaResumo } from "@/lib/tipos";

/** PROVISÓRIO: lista simples das salas. */
export function ListaDeSalas({ salas, lidoEm, lidoEmHora }: { salas: SalaResumo[]; lidoEm: string; lidoEmHora: string }) {
  const { atualizando, atualizar } = useReleitura(lidoEm);
  return (
    <section className="p-4">
      <p>
        Lido às {lidoEmHora}{" "}
        <button type="button" onClick={atualizar} disabled={atualizando} className="underline">
          {atualizando ? "Atualizando…" : "Atualizar"}
        </button>
      </p>
      <h1 className="font-display text-xl font-semibold">Salas</h1>
      <ul>
        {salas.map((sala) => (
          <li key={sala.id} data-sala={sala.id}>
            {sala.nome} · {sala.estado}
          </li>
        ))}
      </ul>
    </section>
  );
}
