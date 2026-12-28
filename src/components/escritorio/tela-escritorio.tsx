"use client";

import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { useLeitura } from "@/components/comum/use-leitura";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { Moldura } from "@/components/moldura/moldura";
import type { LeituraEscritorio } from "@/lib/escritorio";
import { Mapa, NOME_ETAPA } from "./mapa";

/** Página Escritório: espera a leitura e mostra o mapa com um boneco por sala. */
export function TelaEscritorio({ enviada }: { enviada: Promise<LeituraEscritorio> }) {
  const { leitura, atualizando, atualizar } = useLeitura(enviada);
  if (leitura === null) return <EsperaDaLeitura secao="escritorio" />;
  if (!leitura.ok) return <TelaDeFalha secao="escritorio" falha={leitura.falha} atualizando={atualizando} aoTentar={atualizar} />;
  return (
    <Moldura secao="escritorio" leitura={{ hora: leitura.lidoEmHora, esperando: atualizando, aoAtualizar: atualizar }}>
      <main className="escritorio">
        <p className="mapa-dica">Arraste o mapa para o lado para ver a sala da Direção.</p>
        <Mapa salas={leitura.salas} />
        <p className="escritorio-legenda">
          <span className="luz" data-sinal="ok" /> registro nos últimos 7 dias
          <span className="luz" data-sinal="atencao" /> 7 a 13 dias sem registro
          <span className="luz" data-sinal="parado" /> 14 dias ou mais
        </p>
        <p className="escritorio-legenda">
          Etapa:
          {Object.entries(NOME_ETAPA).map(([valor, nome]) => (
            <span key={valor} className="etapa-amostra" data-etapa={valor}>
              {nome}
            </span>
          ))}
        </p>
        <p className="escritorio-credito">
          Arte: <a href="https://limezu.itch.io">LimeZu (limezu.itch.io)</a>
        </p>
      </main>
    </Moldura>
  );
}
