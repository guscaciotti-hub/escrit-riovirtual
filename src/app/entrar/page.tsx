import { Suspense } from "react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Carregando } from "@/components/comum/carregando";
import { FaltamVariaveis } from "@/components/entrar/faltam-variaveis";
import { FormularioEntrar } from "@/components/entrar/formulario-entrar";
import { PrimeiraConfiguracao } from "@/components/entrar/primeira-configuracao";
import { estadoDaEntrada } from "@/server/configuracao";

export const metadata: Metadata = { title: "Entrar" };

/** Tela de entrada: a única página que abre sem sessão. Não mostra dado nenhum do banco. */
export default function PaginaEntrar() {
  return (
    <main className="entrada">
      <div className="entrada-cartao">
        <p className="entrada-marca">Escritório Virtual</p>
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
  if (estado.tipo === "definir-senha") return <PrimeiraConfiguracao codigoInvalido={estado.motivo === "invalida"} outrasPendencias={estado.outrasPendencias} />;
  if (estado.tipo === "faltam-variaveis") return <FaltamVariaveis pendencias={estado.pendencias} />;
  return <FormularioEntrar />;
}
