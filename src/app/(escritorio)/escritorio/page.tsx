import type { Metadata } from "next";
import { Mapa } from "@/components/escritorio/mapa";
import { Moldura } from "@/components/moldura/moldura";

export const metadata: Metadata = { title: "Escritório" };

/** O escritório em pixel art. Por enquanto só as salas CEO e Direção, para aprovar o visual. */
export default function PaginaEscritorio() {
  return (
    <Moldura secao="escritorio">
      <main className="escritorio">
        <Mapa />
      </main>
    </Moldura>
  );
}
