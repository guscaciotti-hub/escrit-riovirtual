"use client";

import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { useLeitura } from "@/components/comum/use-leitura";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import type { LeituraCerebro } from "@/lib/tipos";
import { Cerebro } from "./cerebro";

/** Página Cérebro: espera a leitura e mostra a rede ou, se nada pôde ser lido, a falha. */
export function TelaCerebro({ enviada }: { enviada: Promise<LeituraCerebro> }) {
  const { leitura, atualizando, atualizar, aoCortar } = useLeitura(enviada);
  if (leitura === null) return <EsperaDaLeitura secao="cerebro" cheia />;
  if (!leitura.ok) return <TelaDeFalha secao="cerebro" falha={leitura.falha} atualizando={atualizando} aoTentar={atualizar} />;
  return <Cerebro retrato={leitura.retrato} datasTardias={leitura.datasTardias} atualizando={atualizando} aoAtualizar={atualizar} aoCortar={aoCortar} />;
}
