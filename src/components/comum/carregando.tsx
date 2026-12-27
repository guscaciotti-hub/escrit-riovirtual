"use client";

import { IconCircleDashed, IconRefresh } from "@tabler/icons-react";
import { useSemInternet } from "./use-sem-internet";

/**
 * Espera neutra. Não mostra nenhum dado: este trecho faz parte da casca pública da página.
 *
 * Depois de 8 segundos aparece a saída. Ela não depende de JavaScript, só do
 * estilo da página: se a conexão cair enquanto o escritório abre, é o que resta
 * funcionando.
 */
export function Carregando({ rotulo = "Lendo o banco" }: { rotulo?: string }) {
  const semInternet = useSemInternet(true);
  return (
    <div role="status" className="carregando">
      <p>
        <IconCircleDashed className="ico gira-lento" aria-hidden="true" />
        {semInternet ? "Esperando a internet voltar" : rotulo}…
      </p>
      <p className="demora">
        Está demorando mais que o normal.
        {/* endereço vazio: abre de novo a página em que se está */}
        <a href="" className="botao">
          <IconRefresh className="ico" aria-hidden="true" />
          Recarregar
        </a>
      </p>
    </div>
  );
}
