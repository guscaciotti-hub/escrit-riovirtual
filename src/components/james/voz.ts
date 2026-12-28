"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const lingua = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
/** Nomes de vozes masculinas em português nos aparelhos mais comuns (iPhone, Mac, Windows, Android). */
const MASCULINAS = /felipe|daniel|antonio|ant[oô]nio|ricardo|reed|eddy|rocko|grandpa|vov[oô]|thiago|fabio|f[aá]bio|humberto|julio|j[uú]lio|donato|nicolau|valerio|male|masculin/i;
/** Vozes de melhor qualidade (as "aprimoradas" do iPhone, as neurais do Windows e as do Google). */
const BOAS = /premium|enhanced|aprimorad|natural|neural|online|google/i;
export const CHAVE_DA_VOZ = "james-voz";

/** As vozes em português deste aparelho, as melhores e masculinas primeiro. */
export function vozesEmPortugues(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const nota = (v: SpeechSynthesisVoice) => (lingua(v) === "pt-br" ? 4 : 0) + (MASCULINAS.test(v.name) ? 2 : 0) + (BOAS.test(`${v.name} ${v.voiceURI}`) ? 1 : 0);
  return window.speechSynthesis
    .getVoices()
    .filter((v) => lingua(v).startsWith("pt"))
    .sort((x, y) => nota(y) - nota(x));
}

/** A voz do James: a escolhida neste aparelho, senão a melhor em português. */
function vozEmPortugues(): SpeechSynthesisVoice | null {
  const vozes = vozesEmPortugues();
  let escolhida: string | null = null;
  try {
    escolhida = window.localStorage.getItem(CHAVE_DA_VOZ);
  } catch {}
  return vozes.find((v) => v.voiceURI === escolhida) ?? vozes[0] ?? null;
}

/**
 * Fala um texto com a voz do navegador (Web Speech API), sem custo e sem
 * serviço de fora. `aoFalarPalavra` é chamado a cada palavra, para o brilho
 * pulsar junto. Sem voz em português, `disponivel` fica false.
 */
export function useVozDoNavegador(aoFalarPalavra: () => void) {
  const [voz, setVoz] = useState<SpeechSynthesisVoice | null>(null);
  const [falando, setFalando] = useState(false);
  const [temFala, setTemFala] = useState(false);
  const palavra = useRef(aoFalarPalavra);
  useEffect(() => {
    palavra.current = aoFalarPalavra;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const achar = () => (setTemFala(true), setVoz(vozEmPortugues()));
    const t = setTimeout(achar, 0);
    window.speechSynthesis.addEventListener("voiceschanged", achar);
    return () => {
      clearTimeout(t);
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
      // no celular (iPhone e Android) a fala só sai se começar dentro do próprio toque:
      // nada de esperar, e cancelar só se já houver algo tocando
      if (fala.speaking || fala.pending) fala.cancel();
      // iPhone: sem isto o som da página segue a chave do modo silencioso (e o vídeo mudo deixa tudo calado)
      const sessao = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (sessao) sessao.type = "playback";
      setErro(null);
      // o Chrome corta falas longas: uma frase de cada vez, em fila
      const partes = texto.match(/[^.!?]+[.!?]*\s*/g)?.map((p) => p.trim()).filter(Boolean) ?? [texto];
      const montar = (comVoz: boolean) =>
        partes.map((parte, i) => {
          const frase = new SpeechSynthesisUtterance(parte);
          const v = comVoz ? (vozEmPortugues() ?? voz) : null;
          if (v) frase.voice = v;
          frase.lang = v?.lang ?? "pt-BR";
          // tom e ritmo naturais: mexer neles deixa a voz robótica, sobretudo no iPhone
          frase.pitch = 1;
          frase.rate = 1;
          if (i === 0) frase.onstart = () => setFalando(true);
          frase.onboundary = (e) => {
            if (e.name === "word" || e.name === undefined) palavra.current();
          };
          if (i === partes.length - 1) frase.onend = () => setFalando(false);
          else frase.onend = () => fala.resume();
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
            setErro("O navegador não conseguiu falar. Confira o volume e, no iPhone, se a chave do modo silencioso está desligada.");
          };
          fala.speak(frase);
        });
        fala.resume(); // o Chrome às vezes fica pausado e não toca nada
      };
      tocar(montar(true), true);
    },
    [voz],
  );

  const parar = useCallback(() => {
    window.speechSynthesis?.cancel();
    frases.current = [];
    setFalando(false);
  }, []);

  // no celular a lista de vozes às vezes chega vazia, mas a fala em pt-BR funciona assim mesmo
  /** Troca a voz neste aparelho e guarda a escolha. */
  const escolher = useCallback((uri: string) => {
    try {
      window.localStorage.setItem(CHAVE_DA_VOZ, uri);
    } catch {}
    setVoz(vozEmPortugues());
  }, []);

  return { disponivel: voz !== null || temFala, voz, falando, falar, parar, erro, escolher };
}
