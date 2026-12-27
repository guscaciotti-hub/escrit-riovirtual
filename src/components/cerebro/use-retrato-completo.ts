"use client";

import { useEffect, useMemo, useState } from "react";
import { codigoDoErro } from "@/components/comum/codigo-do-erro";
import type { DataTardia, Retrato } from "@/lib/tipos";

/**
 * Junta ao retrato as datas que chegam depois (tabelas grandes).
 *
 * Enquanto a data não chega, a linha fica com `dataPendente: true`. Quando
 * chega, a linha ganha a data e o sinal de vivo, e as contagens de tabelas
 * vivas da área e do total são refeitas. Se a leitura da data falhar, a linha
 * mantém o total e recebe `erroData`.
 *
 * As datas valem só para a leitura em que foram pedidas: ao atualizar, as da
 * leitura anterior são descartadas na hora.
 *
 * @param aoCortar a conexão caiu antes de as datas chegarem. As linhas seguem em "lendo…", porque a leitura vai ser pedida de novo
 */
export function useRetratoCompleto(retrato: Retrato, datasTardias: Promise<DataTardia[]> | null, aoCortar: () => void): Retrato {
  const [chegadas, setChegadas] = useState<{ lidoEm: string; itens: DataTardia[] } | null>(null);

  useEffect(() => {
    if (!datasTardias) return;
    let ativo = true;
    datasTardias.then(
      (itens) => {
        if (ativo) setChegadas({ lidoEm: retrato.lidoEm, itens });
      },
      (erro) => {
        if (!ativo) return;
        if (codigoDoErro(erro)) setChegadas({ lidoEm: retrato.lidoEm, itens: [] }); // erro do servidor: as pendentes ficam como não lidas
        else aoCortar();
      },
    );
    return () => {
      ativo = false;
    };
  }, [datasTardias, retrato.lidoEm, aoCortar]);

  return useMemo(() => {
    if (!chegadas || chegadas.lidoEm !== retrato.lidoEm) return retrato;
    const porChave = new Map(chegadas.itens.map((item) => [item.chave, item]));
    const areas = retrato.areas.map((area) => {
      const tabelas = area.tabelas.map((tabela) => {
        if (!tabela.dataPendente) return tabela;
        const item = porChave.get(tabela.chave);
        if (!item) return { ...tabela, dataPendente: false, erroData: "Não foi possível ler a data." };
        return {
          ...tabela,
          ultimaData: item.ultimaData,
          dataTexto: item.dataTexto,
          haQuanto: item.haQuanto,
          diasDesde: item.diasDesde,
          vivo: item.vivo,
          dataPendente: false,
          erroData: item.erro,
        };
      });
      return { ...area, tabelas, vivas: tabelas.filter((t) => t.vivo).length };
    });
    return { ...retrato, areas, tabelasVivas: areas.reduce((soma, area) => soma + area.vivas, 0) };
  }, [retrato, chegadas]);
}
