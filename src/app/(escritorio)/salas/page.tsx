import { Suspense } from "react";
import type { Metadata } from "next";
import { Carregando } from "@/components/comum/carregando";
import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { Moldura } from "@/components/moldura/moldura";
import { ListaDeSalas } from "@/components/salas/lista-de-salas";
import { lerSalas } from "@/server/dados";
import { exigirSessao } from "@/server/sessao";

export const metadata: Metadata = { title: "Salas" };

export default function PaginaSalas() {
  return (
    <Suspense
      fallback={
        <Moldura secao="salas">
          <main className="espera">
            <Carregando />
          </main>
        </Moldura>
      }
    >
      <SalasAoVivo />
    </Suspense>
  );
}

async function SalasAoVivo() {
  await exigirSessao();
  const leitura = await lerSalas();
  if (!leitura.ok) {
    return (
      <Moldura secao="salas">
        <TelaDeFalha falha={leitura.falha} />
      </Moldura>
    );
  }
  return <ListaDeSalas salas={leitura.salas} lidoEm={leitura.lidoEm} lidoEmHora={leitura.lidoEmHora} />;
}
