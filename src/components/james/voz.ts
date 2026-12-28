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

  // guardadas aqui para o Chrome não descartar as frases no meio (aí nada toca e o fim nunca chega)
  const frases = useRef<SpeechSynthesisUtterance[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const falar = useCallback(
    (texto: string) => {
      if (!texto.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const fala = window.speechSynthesis;
      fala.cancel();
      setErro(null);
      // o Chrome corta falas longas: uma frase de cada vez, em fila
      const partes = texto.match(/[^.!?]+[.!?]*\s*/g)?.map((p) => p.trim()).filter(Boolean) ?? [texto];
      const montar = (comVoz: boolean) =>
        partes.map((parte, i) => {
          const frase = new SpeechSynthesisUtterance(parte);
          const v = comVoz ? (vozEmPortugues() ?? voz) : null;
          if (v) frase.voice = v;
          frase.lang = v?.lang ?? "pt-BR";
          frase.pitch = 0.8; // um pouco mais grave
          frase.rate = 0.92; // ritmo calmo
          if (i === 0) frase.onstart = () => setFalando(true);
          frase.onboundary = (e) => {
            if (e.name === "word" || e.name === undefined) palavra.current();
          };
          if (i === partes.length - 1) frase.onend = () => setFalando(false);
          return frase;
        });
      const tocar = (lista: SpeechSynthesisUtterance[], tentarSemVoz: boolean) => {
        frases.current = lista;
        lista.forEach((frase, i) => {
          frase.onerror = (e) => {
            if (e.error === "interrupted" || e.error === "canceled") return;
            // a voz escolhida falhou: tenta de novo com a voz padrão do navegador
            if (tentarSemVoz && i === 0) return void tocar(montar(false), false);
            setFalando(false);
            setErro("O navegador não conseguiu falar. Confira se o som do computador está ligado.");
          };
          fala.speak(frase);
        });
        fala.resume(); // o Chrome às vezes fica pausado e não toca nada
      };
      // falar logo depois de cancel() às vezes é ignorado pelo Chrome
      setTimeout(() => tocar(montar(true), true), 80);
    },
    [voz],
  );

  const parar = useCallback(() => {
    window.speechSynthesis?.cancel();
    frases.current = [];
    setFalando(false);
  }, []);

  return { disponivel: voz !== null, falando, falar, parar, erro };
}
