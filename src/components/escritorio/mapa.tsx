"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import mapa from "@/mapa/escritorio.json";
import type { SalaNoEscritorio } from "@/lib/escritorio";
import type { Etapa } from "@/lib/tipos";

export const NOME_ETAPA: Record<Etapa, string> = { ideia: "ideia", em_teste: "em teste", validado: "validado", pausado: "pausado", abandonado: "abandonado" };

/** Folha com um boneco por linha (você na primeira, depois um por sala): parado olhando para baixo e para cima. */
const BONECOS = "Bonecos_32x32.png";

interface Conjunto {
  firstgid: number;
  image: string;
  columns: number;
}
interface CamadaDePecas {
  type: "tilelayer";
  name: string;
  data: number[];
}
interface Lugar {
  name: string;
  x: number;
  y: number;
  properties?: { name: string; value: unknown }[];
}
interface CamadaDeObjetos {
  type: "objectgroup";
  name: string;
  objects: Lugar[];
}
type Camada = CamadaDePecas | CamadaDeObjetos;

const camadas = mapa.layers as Camada[];
const lugares = camadas.flatMap((c) => (c.type === "objectgroup" && c.name === "lugares" ? c.objects : []));
const olhaParaCima = (lugar: Lugar) => lugar.properties?.some((p) => p.name === "olha" && p.value === "cima") ?? false;

/** Imagem pedida a /arte (só sai para quem entrou). */
function carregar(nome: string): Promise<HTMLImageElement> {
  return new Promise((pronto, falhou) => {
    const img = new Image();
    img.onload = () => pronto(img);
    img.onerror = () => falhou(new Error(nome));
    img.src = `/arte/${encodeURIComponent(nome)}`;
  });
}

function textoDoSinal(sala: SalaNoEscritorio): string {
  if (sala.diasParado === null) return "sem data de registro";
  if (sala.diasParado === 0) return "registro hoje";
  return sala.diasParado === 1 ? "1 dia sem registro" : `${sala.diasParado} dias sem registro`;
}

/**
 * O mapa do escritório: as camadas do arquivo do Tiled (src/mapa/escritorio.json)
 * desenhadas peça por peça num canvas em pixel art, com um boneco sentado em
 * cada lugar da camada "lugares" e o balão de cada sala por cima, em HTML.
 */
export function Mapa({ salas }: { salas: SalaNoEscritorio[] }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [estado, setEstado] = useState<"lendo" | "pronto" | "sem-arte" | "sem-bonecos">("lendo");
  const { width: largura, height: altura, tilewidth: t } = mapa;
  const ocupados = Math.min(lugares.length, salas.length + 1);

  useEffect(() => {
    let vivo = true;
    const conjuntos = [...(mapa.tilesets as Conjunto[])].sort((a, b) => b.firstgid - a.firstgid);
    Promise.all([Promise.all(conjuntos.map((c) => carregar(c.image))), carregar(BONECOS).catch(() => null)]).then(
      ([imagens, bonecos]) => {
        const ctx = tela.current?.getContext("2d");
        if (!vivo || !ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, largura * t, altura * t);
        const sentar = (paraCima: boolean) => {
          if (!bonecos) return;
          lugares.slice(0, ocupados).forEach((lugar, k) => {
            if (olhaParaCima(lugar) !== paraCima) return;
            ctx.drawImage(bonecos, paraCima ? t : 0, k * 2 * t, t, 2 * t, lugar.x, lugar.y, t, 2 * t);
          });
        };
        for (const camada of camadas) {
          if (camada.type !== "tilelayer") continue;
          // quem olha para baixo fica atrás da camada "sobre" (a mesa na frente); quem olha para cima, atrás de "frente" (a cadeira de costas)
          if (camada.name === "sobre") sentar(false);
          if (camada.name === "frente") sentar(true);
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
        setEstado(bonecos ? "pronto" : "sem-bonecos");
      },
      () => vivo && setEstado("sem-arte"),
    );
    return () => {
      vivo = false;
    };
  }, [largura, altura, t, ocupados]);

  const desenhado = estado === "pronto" || estado === "sem-bonecos";
  return (
    <div className="mapa-rolagem">
      <div className="mapa" data-mapa={estado}>
        <canvas ref={tela} width={largura * t} height={altura * t} aria-label="Mapa do escritório: sala do CEO e sala da Direção" role="img" />
        {estado === "pronto" &&
          lugares.slice(1, ocupados).map((lugar, k) => {
            const sala = salas[k];
            if (!sala) return null;
            const parado = sala.diasParado !== null && sala.diasParado >= 7;
            return (
              <Link
                key={sala.id}
                href={`/salas/${sala.id}`}
                className="balao"
                data-sala={sala.id}
                data-sinal={sala.sinal ?? undefined}
                data-etapa={sala.etapa ?? undefined}
                style={{ left: `${((lugar.x + t / 2) / (largura * t)) * 100}%`, top: `${(lugar.y / (altura * t)) * 100}%` }}
                title={`${sala.nome}${sala.etapa ? ` (${NOME_ETAPA[sala.etapa]})` : ""}: ${textoDoSinal(sala)}`}
              >
                <span className="luz" data-sinal={sala.sinal ?? undefined} aria-hidden="true" />
                <span className="balao-texto">
                  <span className="balao-nome">{sala.nome}</span>
                  {sala.etapa && <span className="balao-etapa">{NOME_ETAPA[sala.etapa]}</span>}
                </span>
                <span className="so-leitor">, {textoDoSinal(sala)}</span>
                {parado && (
                  <span className="zzz" aria-hidden="true">
                    zzz
                  </span>
                )}
              </Link>
            );
          })}
        {estado === "sem-arte" && (
          <p className="mapa-aviso" role="alert">
            A arte do escritório ainda não está na pasta privada <strong>escritorio-arte</strong> do Supabase.
          </p>
        )}
        {desenhado && estado === "sem-bonecos" && (
          <p className="mapa-aviso mapa-aviso-canto" role="alert">
            Falta o arquivo <strong>{BONECOS}</strong> na pasta escritorio-arte do Supabase.
          </p>
        )}
      </div>
    </div>
  );
}
