"use client";

/** PROVISÓRIO: erro inesperado numa página protegida. O detalhe fica só no registro do servidor. */
export default function ErroInesperado({ error, retry }: { error: unknown; retry: () => void }) {
  const codigo = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : "";
  return (
    <section role="alert" className="mx-auto max-w-xl p-6">
      <h1 className="font-display text-xl font-semibold">Não foi possível montar esta tela</h1>
      <p className="mt-3 text-tinta-suave">Tente de novo. Se continuar, o código abaixo ajuda a achar o motivo no registro do servidor.</p>
      {codigo && <p className="mt-2 font-mono text-sm text-tinta-suave">Código: {codigo}</p>}
      <button type="button" onClick={() => retry()} className="mt-4 rounded-full bg-petroleo px-4 py-2 font-semibold text-sobre-petroleo">
        Tentar de novo
      </button>
    </section>
  );
}
