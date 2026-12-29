"use client";

import { useEffect } from "react";

/** Registra o service worker (public/sw.js), que só torna o app instalável e não guarda dado nenhum. */
export function RegistrarApp() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // sem service worker o site funciona igual; só não oferece instalar
    });
  }, []);
  return null;
}
