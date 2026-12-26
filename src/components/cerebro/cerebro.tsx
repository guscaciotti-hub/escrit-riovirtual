"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatarInteiro } from "@/lib/formato";
import type { DataTardia, Retrato } from "@/lib/tipos";

/** PROVISÓRIO: lista simples, só para testar o fluxo. O desenho da rede entra no lugar. */
export function Cerebro({ retrato, datasTardias }: { retrato: Retrato; datasTardias: Promise<DataTardia[]> | null }) {
  const router = useRouter();
  const [tardias, setTardias] = useState<DataTardia[]>([]);
  useEffect(() => {
    let ativo = true;
    datasTardias?.then((lista) => {
      if (ativo) setTardias(lista);
    });
    return () => {
      ativo = false;
    };
  }, [datasTardias]);

  return (
    <section className="p-4">
      <p>
        Lido às <span data-lido-em>{retrato.lidoEmHora}</span>{" "}
        <button type="button" onClick={() => router.refresh()} className="underline">Atualizar</button>
      </p>
      <h1 className="font-display text-xl font-semibold">{retrato.centro}</h1>
      <p data-total-geral>{retrato.aproximado ? "≈ " : ""}{formatarInteiro(retrato.totalGeral)}</p>
      {retrato.areas.map((area) => (
        <details key={area.id} data-area={area.id} className="mt-2">
          <summary>
            {area.nome}: {area.aproximado ? "≈ " : ""}{formatarInteiro(area.total)}
          </summary>
          <ul>
            {area.tabelas.map((tabela) => {
              const tardia = tardias.find((t) => t.chave === tabela.chave);
              const data = tardia ? tardia.dataTexto : tabela.dataTexto;
              return (
                <li key={tabela.chave} data-tabela={tabela.chave}>
                  {tabela.nome}: {tabela.erro ?? (tabela.total === null ? "" : formatarInteiro(tabela.total))} ·{" "}
                  {tabela.dataPendente && !tardia ? "lendo…" : (data ?? "sem data")} · {(tardia ?? tabela).vivo ? "vivo" : "parado"}
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </section>
  );
}
