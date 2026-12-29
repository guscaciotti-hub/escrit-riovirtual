import type { Metadata, Viewport } from "next";
import { AberturaCortada } from "@/components/comum/abertura-cortada";
import { RegistrarApp } from "@/components/comum/registrar-app";
import { fontes } from "./fontes";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Escritório Virtual · Evoluze",
    template: "%s · Escritório Virtual",
  },
  description: "Escritório virtual da Evoluze.",
  // Sistema interno: fora de qualquer buscador.
  robots: { index: false, follow: false },
  // no iPhone, aberto pela tela de início, sem a barra do Safari
  appleWebApp: { capable: true, title: "Reator", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#0a0b0f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${fontes} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <AberturaCortada />
        <RegistrarApp />
      </body>
    </html>
  );
}
