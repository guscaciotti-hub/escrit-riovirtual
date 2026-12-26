import Link from "next/link";

/** PROVISÓRIO: endereço que não existe. */
export default function NaoEncontrada() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-xl font-semibold">Esta página não existe</h1>
      <Link href="/" className="text-petroleo-texto underline">
        Voltar ao Cérebro
      </Link>
    </main>
  );
}
