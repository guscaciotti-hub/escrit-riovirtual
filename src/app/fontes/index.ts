import localFont from "next/font/local";

// Space Grotesk (títulos) e Inter (texto), do manual da marca pessoal do
// Gustavo. Os arquivos ficam no projeto para o build não depender de rede.
const spaceGrotesk = localFont({
  src: "./space-grotesk-latin.woff2",
  variable: "--font-space-grotesk",
  weight: "300 700",
  display: "swap",
});

const inter = localFont({
  src: "./inter-latin.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

/** Classes para o <html>: publicam as duas fontes como variáveis de CSS. */
export const fontes = `${spaceGrotesk.variable} ${inter.variable}`;
