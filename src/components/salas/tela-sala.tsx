"use client";

import Link from "next/link";
import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { useLeitura } from "@/components/comum/use-leitura";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { Moldura } from "@/components/moldura/moldura";
import type { LeituraSala } from "@/lib/tipos";
import { Sala } from "./sala";

/** Página de uma sala: espera a leitura e mostra a sala, a falha ou o aviso de sala inexistente. */
export function TelaSala({ enviada }: { enviada: Promise<LeituraSala> }) {
  const { leitura, atualizando, atualizar } = useLeitura(enviada);
  if (leitura === null) return <EsperaDaLeitura secao="salas" />;
  if (!leitura.ok) return <TelaDeFalha secao="salas" falha={leitura.falha} atualizando={atualizando} aoTentar={atualizar} />;
  if (leitura.sala === null) {
    return (
      <Moldura secao="salas" leitura={{ hora: leitura.lidoEmHora, esperando: atualizando, aoAtualizar: atualizar }}>
        <main className="falha">
          <div role="alert">
            <h1>Esta sala não existe</h1>
            <p>Ela pode ter sido arquivada, ou o endereço está errado.</p>
          </div>
          <Link href="/salas" className="botao-principal">
            Ver as salas
          </Link>
        </main>
      </Moldura>
    );
  }
  return <Sala sala={leitura.sala} hora={leitura.lidoEmHora} atualizando={atualizando} aoAtualizar={atualizar} />;
}
