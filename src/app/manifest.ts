import type { MetadataRoute } from "next";

/** O app instalável no celular: abre direto no Cérebro, na vista Reator. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Escritório Evoluze",
    short_name: "Reator",
    description: "Escritório virtual da Evoluze.",
    id: "/",
    start_url: "/?vista=reator",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0A0B0F",
    theme_color: "#2A5BFF",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
