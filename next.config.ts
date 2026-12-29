import type { NextConfig } from "next";

const emDev = process.env.NODE_ENV === "development";

// Política de conteúdo estática, sem nonce: com Cache Components a casca das
// páginas é gerada no build e não tem como carregar um nonce por pedido.
// 'unsafe-eval' só existe no `next dev`. Não há connect-src: vale o
// default-src 'self', então o navegador não consegue chamar o banco nem
// nenhum outro endereço de fora.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${emDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // https: só para o logo de cada cliente, colado como link
  "img-src 'self' blob: data: https:",
  "font-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: {
    // Quando a internet cai, o Next segura o que foi pedido (leitura nova, outra
    // página, entrar, sair) e refaz sozinho quando a conexão volta. Sem isto, a
    // tela inteira dava lugar à página de erro do navegador.
    // Cuidado ao criar uma ação que grava: se a conexão cair depois do envio e
    // antes da resposta, ela é enviada de novo. Repetir não pode duplicar nada.
    useOffline: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      // o service worker nunca fica guardado no navegador: uma versão nova vale na hora
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // same-origin, e não no-referrer: sem o cabeçalho Origin o Next recusa o envio do formulário de entrada.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
