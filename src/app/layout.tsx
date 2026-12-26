import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Sora (títulos) e Manrope (texto), as fontes da marca Evoluze. Os arquivos
// ficam no projeto para o build não depender de rede.
const sora = localFont({
  src: "./fontes/sora-latin.woff2",
  variable: "--font-sora",
  weight: "100 800",
  display: "swap",
});

const manrope = localFont({
  src: "./fontes/manrope-latin.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Escritório Virtual · Evoluze",
    template: "%s · Escritório Virtual",
  },
  description: "Escritório virtual da Evoluze.",
  // Sistema interno: fora de qualquer buscador.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0d2a31",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${sora.variable} ${manrope.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
