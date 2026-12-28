"use client";

import { useEffect, useRef, useState } from "react";
import mapa from "@/mapa/escritorio.json";

interface Conjunto {
  firstgid: number;
  image: string;
  columns: number;
}

/** Imagem de cada conjunto de peças, pedida a /arte (só sai para quem entrou). */
function carregar(nome: string): Promise<HTMLImageElement> {
  return new Promise((pronto, falhou) => {
    const img = new Image();
    img.onload = () => pronto(img);
    img.onerror = () => falhou(new Error(nome));
    img.src = `/arte/${encodeURIComponent(nome)}`;
  });
}

/**
 * O mapa do escritório: as camadas do arquivo do Tiled (src/mapa/escritorio.json)
 * desenhadas peça por peça, na ordem, num canvas em pixel art.
 */
export function Mapa() {
  const tela = useRef<HTMLCanvasElement>(null);
  const [estado, setEstado] = useState<"lendo" | "pronto" | "sem-arte">("lendo");
  const { width: largura, height: altura, tilewidth: t } = mapa;

  useEffect(() => {
    let vivo = true;
    const conjuntos = [...(mapa.tilesets as Conjunto[])].sort((a, b) => b.firstgid - a.firstgid);
    Promise.all(conjuntos.map((c) => carregar(c.image))).then(
      (imagens) => {
        const ctx = tela.current?.getContext("2d");
        if (!vivo || !ctx) return;
        ctx.imageSmoothingEnabled = false;
        for (const camada of mapa.layers) {
          camada.data.forEach((gid, i) => {
            if (!gid) return;
            const k = conjuntos.findIndex((c) => gid >= c.firstgid);
            const conjunto = conjuntos[k];
            const imagem = imagens[k];
            if (!conjunto || !imagem) return;
            const n = gid - conjunto.firstgid;
            ctx.drawImage(imagem, (n % conjunto.columns) * t, Math.floor(n / conjunto.columns) * t, t, t, (i % largura) * t, Math.floor(i / largura) * t, t, t);
          });
        }
        setEstado("pronto");
      },
      () => vivo && setEstado("sem-arte"),
    );
    return () => {
      vivo = false;
    };
  }, [largura, t]);

  return (
    <div className="mapa" data-mapa={estado}>
      <canvas ref={tela} width={largura * t} height={altura * t} aria-label="Mapa do escritório: sala do CEO e sala da Direção" role="img" />
      {estado === "sem-arte" && (
        <p className="mapa-aviso" role="alert">
          A arte do escritório ainda não está na pasta privada <strong>escritorio-arte</strong> do Supabase.
        </p>
      )}
    </div>
  );
}
