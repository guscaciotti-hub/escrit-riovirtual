import Link from "next/link";
import { Moldura } from "@/components/moldura/moldura";

/** Endereço que não existe. Só quem tem sessão chega aqui; sem sessão, o proxy leva à entrada. */
export default function NaoEncontrada() {
  return (
    <Moldura>
      <main className="falha">
        <h1>Esta página não existe</h1>
        <p>O endereço pode ter sido digitado errado ou a página saiu do lugar.</p>
        <Link href="/" className="botao-principal">
          Ir para o Cérebro
        </Link>
      </main>
    </Moldura>
  );
}
