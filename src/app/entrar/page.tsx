import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Carregando } from "@/components/comum/carregando";
import { FaltamVariaveis } from "@/components/entrar/faltam-variaveis";
import { FormularioEntrar } from "@/components/entrar/formulario-entrar";
import { PrimeiraConfiguracao } from "@/components/entrar/primeira-configuracao";
import { estadoDaEntrada } from "@/server/configuracao";

export const metadata: Metadata = { title: "Entrar" };

/** Tela de entrada: a única página que abre sem sessão. */
export default function PaginaEntrar() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <Suspense fallback={<Carregando rotulo="Abrindo" />}>
          <EntradaAoVivo />
        </Suspense>
      </div>
    </main>
  );
}

async function EntradaAoVivo() {
  // A configuração é conferida a cada pedido, não no build.
  await io();
  const estado = estadoDaEntrada();
  if (estado.tipo === "definir-senha") return <PrimeiraConfiguracao outrasPendencias={estado.outrasPendencias} />;
  if (estado.tipo === "faltam-variaveis") return <FaltamVariaveis pendencias={estado.pendencias} />;
  return <FormularioEntrar />;
}
