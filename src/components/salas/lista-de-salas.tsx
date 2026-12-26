import type { SalaResumo } from "@/lib/tipos";

/** PROVISÓRIO: lista simples das salas. */
export function ListaDeSalas({ salas, lidoEmHora }: { salas: SalaResumo[]; lidoEmHora: string }) {
  return (
    <section className="p-4">
      <p>Lido às {lidoEmHora}</p>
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
