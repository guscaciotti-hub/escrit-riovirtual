import { IconCircleDashed } from "@tabler/icons-react";

/** Espera neutra. Não mostra nenhum dado: este trecho faz parte da casca pública da página. */
export function Carregando({ rotulo = "Lendo o banco" }: { rotulo?: string }) {
  return (
    <div role="status" aria-live="polite" className="espera">
      <IconCircleDashed className="ico gira-lento" aria-hidden="true" />
      {rotulo}…
    </div>
  );
}
