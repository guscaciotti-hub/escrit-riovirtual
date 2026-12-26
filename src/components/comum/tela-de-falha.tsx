"use client";

import { useRouter } from "next/navigation";
import type { FalhaGeral } from "@/lib/tipos";

/** Tela inteira para quando nada pôde ser lido. */
export function TelaDeFalha({ falha }: { falha: FalhaGeral }) {
  const router = useRouter();
  return (
    <section role="alert" className="mx-auto max-w-xl p-6">
      <h1 className="font-display text-xl font-semibold">{falha.titulo}</h1>
      <ul className="mt-3 space-y-2 text-tinta-suave">
        {falha.detalhes.map((linha) => (
          <li key={linha}>{linha}</li>
        ))}
      </ul>
      <button type="button" onClick={() => router.refresh()} className="mt-4 rounded-full bg-petroleo px-4 py-2 font-semibold text-sobre-petroleo">
        Tentar de novo
      </button>
    </section>
  );
}
