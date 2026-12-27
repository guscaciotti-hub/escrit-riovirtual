"use client";

import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { useLeitura } from "@/components/comum/use-leitura";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import type { LeituraSalas } from "@/lib/tipos";
import { ListaDeSalas } from "./lista-de-salas";

/** Página Salas: espera a leitura e mostra as salas ou, se nada pôde ser lido, a falha. */
export function TelaSalas({ enviada }: { enviada: Promise<LeituraSalas> }) {
  const { leitura, atualizando, atualizar } = useLeitura(enviada);
  if (leitura === null) return <EsperaDaLeitura secao="salas" />;
  if (!leitura.ok) return <TelaDeFalha secao="salas" falha={leitura.falha} atualizando={atualizando} aoTentar={atualizar} />;
  return <ListaDeSalas salas={leitura.salas} hora={leitura.lidoEmHora} atualizando={atualizando} aoAtualizar={atualizar} />;
}
