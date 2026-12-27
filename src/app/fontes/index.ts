import localFont from "next/font/local";

// Sora (títulos) e Manrope (texto), as fontes da marca Evoluze. Os arquivos
// ficam no projeto para o build não depender de rede.
const sora = localFont({
  src: "./sora-latin.woff2",
  variable: "--font-sora",
  weight: "100 800",
  display: "swap",
});

const manrope = localFont({
  src: "./manrope-latin.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
});

/** Classes para o <html>: publicam as duas fontes como variáveis de CSS. */
export const fontes = `${sora.variable} ${manrope.variable}`;
