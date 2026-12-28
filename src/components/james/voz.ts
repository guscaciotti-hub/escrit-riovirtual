"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** A voz em português do Brasil do próprio navegador, ou null quando não há. */
function vozEmPortugues(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const vozes = window.speechSynthesis.getVoices();
  const lingua = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  return vozes.find((v) => lingua(v) === "pt-br" && v.localService) ?? vozes.find((v) => lingua(v) === "pt-br") ?? vozes.find((v) => lingua(v).startsWith("pt")) ?? null;
}

/**
 * Fala um texto com a voz do navegador (Web Speech API), sem custo e sem
 * serviço de fora. `aoFalarPalavra` é chamado a cada palavra, para o brilho
 * pulsar junto. Sem voz em português, `disponivel` fica false.
 */
export function useVozDoNavegador(aoFalarPalavra: () => void) {
  const [voz, setVoz] = useState<SpeechSynthesisVoice | null>(null);
  const [falando, setFalando] = useState(false);
  const palavra = useRef(aoFalarPalavra);
  useEffect(() => {
    palavra.current = aoFalarPalavra;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const achar = () => setVoz(vozEmPortugues());
    achar();
    window.speechSynthesis.addEventListener("voiceschanged", achar);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", achar);
      window.speechSynthesis.cancel();
    };
  }, []);

  const falar = useCallback(
    (texto: string) => {
      if (!voz || !texto.trim()) return;
      const fala = window.speechSynthesis;
      fala.cancel();
      const frase = new SpeechSynthesisUtterance(texto);
      frase.voice = voz;
      frase.lang = voz.lang;
      frase.pitch = 0.8; // um pouco mais grave
      frase.rate = 0.92; // ritmo calmo
      frase.onstart = () => setFalando(true);
      frase.onboundary = (e) => {
        if (e.name === "word" || e.name === undefined) palavra.current();
      };
      frase.onend = frase.onerror = () => setFalando(false);
      fala.speak(frase);
    },
    [voz],
  );

  const parar = useCallback(() => {
    window.speechSynthesis?.cancel();
    setFalando(false);
  }, []);

  return { disponivel: voz !== null, falando, falar, parar };
}
