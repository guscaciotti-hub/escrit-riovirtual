// Service worker só para o app ser instalável. Não guarda nada: cada pedido
// vai direto para a rede, e os números sempre vêm do banco na hora.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // sem respondWith: o navegador busca na rede, como se não houvesse service worker
});
