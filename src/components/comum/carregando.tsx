/** Espera neutra. Não mostra nenhum dado: este trecho faz parte da casca pública da página. */
export function Carregando({ rotulo = "Lendo o banco" }: { rotulo?: string }) {
  return (
    <div role="status" aria-live="polite" className="p-6 text-tinta-suave">
      {rotulo}…
    </div>
  );
}
