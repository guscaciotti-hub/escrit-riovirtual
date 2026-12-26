"use client";

import { formatarInteiro } from "@/lib/formato";
import type { DataTardia, Retrato } from "@/lib/tipos";
import { useReleitura } from "@/components/comum/use-releitura";
import { useRetratoCompleto } from "./use-retrato-completo";

/** PROVISÓRIO: lista simples, só para testar o fluxo. O desenho da rede entra no lugar. */
export function Cerebro({ retrato: lido, datasTardias }: { retrato: Retrato; datasTardias: Promise<DataTardia[]> | null }) {
  const retrato = useRetratoCompleto(lido, datasTardias);
  const { atualizando, atualizar } = useReleitura(retrato.lidoEm);

  return (
    <section className="p-4">
      <p>
        Lido às <span data-lido-em>{retrato.lidoEmHora}</span>{" "}
        <button type="button" onClick={atualizar} disabled={atualizando} className="underline">
          {atualizando ? "Atualizando…" : "Atualizar"}
        </button>
      </p>
      <h1 className="font-display text-xl font-semibold">{retrato.centro}</h1>
      <p data-total-geral>{retrato.aproximado ? "≈ " : ""}{formatarInteiro(retrato.totalGeral)}</p>
      {retrato.areas.map((area) => (
        <details key={area.id} data-area={area.id} className="mt-2">
          <summary>
            {area.nome}: {area.aproximado ? "≈ " : ""}{formatarInteiro(area.total)}
          </summary>
          <ul>
            {area.tabelas.map((tabela) => (
              <li key={tabela.chave} data-tabela={tabela.chave}>
                {tabela.nome}: {tabela.erro ?? (tabela.total === null ? "" : formatarInteiro(tabela.total))} ·{" "}
                {tabela.dataPendente ? "lendo…" : (tabela.erroData ?? tabela.dataTexto ?? "sem data")} · {tabela.vivo ? "vivo" : "parado"}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}
