"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { medidasDoAnel } from "./anel";

// Cores do manual da marca pessoal: ônix no fundo, safira e gelo na energia.
const ONIX = 0x07080c;
const SAFIRA = 0x2a5bff;
const GELO = 0xa9c7ff;
const BRANCO = 0xf4f6fa;


let webgl: boolean | undefined;
function temWebGL(): boolean {
  if (webgl !== undefined) return webgl;
  try {
    const tela = document.createElement("canvas");
    webgl = !!(tela.getContext("webgl2") ?? tela.getContext("webgl"));
  } catch {
    webgl = false;
  }
  return webgl;
}
const nadaMuda = () => () => {};

/** Textura redonda e macia para brilhos e partículas. */
function texturaDeBrilho(THREE: typeof import("three")) {
  const tela = document.createElement("canvas");
  tela.width = tela.height = 128;
  const ctx = tela.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.3, "rgba(169,199,255,0.6)");
    g.addColorStop(1, "rgba(42,91,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(tela);
  return t;
}

/**
 * O núcleo do Reator, de frente: um emaranhado de laços de energia em 3D
 * (Three.js), cada um girando num eixo próprio, com brilho (bloom) e um pulso
 * quando um campo do anel é tocado. Sem texto.
 * No máximo 60 quadros por segundo, para quando a aba fica escondida, fica
 * parado para quem pede menos movimento e vira um desenho simples sem WebGL.
 */
export function Nucleo({ toque }: { toque: number }) {
  const caixa = useRef<HTMLDivElement>(null);
  const aoTocar = useRef<() => void>(() => {});
  // cada toque num campo (o número muda) dá um pulso de energia no núcleo
  useEffect(() => {
    if (toque) aoTocar.current();
  }, [toque]);
  const suporte = useSyncExternalStore(nadaMuda, temWebGL, () => true);
  const [falhou, setFalhou] = useState(false);
  const modo = suporte && !falhou ? "3d" : "simples";

  useEffect(() => {
    const el = caixa.current;
    if (!el || !suporte) return;
    let vivo = true;
    let desfazer = () => {};
    Promise.all([
      import("three"),
      import("three/examples/jsm/postprocessing/EffectComposer.js"),
      import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
      import("three/examples/jsm/postprocessing/OutputPass.js"),
    ]).then(
      ([
        THREE,
        { EffectComposer },
        { RenderPass },
        { UnrealBloomPass },
        { OutputPass },
      ]) => {
        if (!vivo) return;
        // cores exatamente como no manual: sem conversão de espaço de cor (o hex vai direto para a tela)
      THREE.ColorManagement.enabled = false;
      let renderer: import("three").WebGLRenderer;
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: "high-performance",
          });
        } catch {
          setFalhou(true);
          return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(ONIX, 1);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
        renderer.domElement.setAttribute("aria-hidden", "true");
        el.appendChild(renderer.domElement);

        const cena = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
        const descartar: { dispose(): void }[] = [];
        const guardar = <T extends { dispose(): void }>(x: T) => {
          descartar.push(x);
          return x;
        };
        const aditivo = {
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        } as const;
        const material = (cor: number, opacity: number) =>
          guardar(
            new THREE.MeshBasicMaterial({ color: cor, opacity, ...aditivo }),
          );
        const brilho = guardar(texturaDeBrilho(THREE));

        // O emaranhado de energia: laços fechados em forma de pétala, cada um
      // girando em volta de um eixo próprio, como no desenho do reator.
      const RAIO = 2;
      const nucleo = new THREE.Group();
      cena.add(nucleo);
      const lacos: { g: import("three").Object3D; eixo: import("three").Vector3; v: number; mat: import("three").MeshBasicMaterial }[] = [];
      const cores = [GELO, SAFIRA, SAFIRA, GELO, SAFIRA, BRANCO];
      for (let i = 0; i < 12; i++) {
        const k = 2 + (i % 3); // pétalas
        const fase = (i / 12) * Math.PI * 2;
        const pontos = Array.from({ length: 96 }, (_, j) => {
          const t = (j / 96) * Math.PI * 2;
          const rho = RAIO * (0.25 + 0.75 * Math.abs(Math.sin((k * t) / 2 + fase))) * (0.72 + 0.28 * Math.sin(i * 1.7));
          return new THREE.Vector3(Math.cos(t) * rho, Math.sin(t) * rho, Math.sin(t * k + fase) * 0.25);
        });
        const curva = new THREE.CatmullRomCurve3(pontos, true);
        const mat = material(cores[i % cores.length] ?? GELO, i % 4 === 0 ? 0.6 : 0.34);
        const tubo = new THREE.Mesh(guardar(new THREE.TubeGeometry(curva, 240, i % 3 === 0 ? 0.014 : 0.009, 5, true)), mat);
        const g = new THREE.Group();
        g.add(tubo);
        g.rotation.set(Math.random() * 0.9 - 0.45, Math.random() * 0.9 - 0.45, Math.random() * Math.PI * 2);
        nucleo.add(g);
        lacos.push({ g, eixo: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 1).normalize(), v: (0.12 + Math.random() * 0.25) * (i % 2 ? -1 : 1), mat });
      }

      // brilho do miolo
      const matHalo = guardar(new THREE.SpriteMaterial({ map: brilho, color: SAFIRA, opacity: 0.22, ...aditivo }));
      const halo = new THREE.Sprite(matHalo);
      halo.scale.setScalar(4.6);
      halo.position.z = -0.5;
      cena.add(halo);
      const matMiolo = guardar(new THREE.SpriteMaterial({ map: brilho, color: GELO, opacity: 0.3, ...aditivo }));
      const miolo = new THREE.Sprite(matMiolo);
      miolo.scale.setScalar(0.9);
      cena.add(miolo);

      // poeira de energia dentro do anel
      const total = 160;
      const pos = new Float32Array(total * 3);
      for (let i = 0; i < total; i++) {
        const r = Math.sqrt(Math.random()) * RAIO * 1.05;
        const t = Math.random() * Math.PI * 2;
        pos.set([Math.cos(t) * r, Math.sin(t) * r, (Math.random() - 0.5) * 0.6], i * 3);
      }
      const geoPo = guardar(new THREE.BufferGeometry());
      geoPo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const matPo = guardar(new THREE.PointsMaterial({ map: brilho, color: GELO, size: 0.045, opacity: 0.55, ...aditivo }));
      const po = new THREE.Points(geoPo, matPo);
      cena.add(po);

      // brilho (bloom) por cima de tudo
        const composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(cena, camera));
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(256, 256),
          0.7,
          0.4,
          0.3,
        );
      // só os níveis de brilho mais justos: os largos acinzentavam a tela toda
      const fatores = bloom.compositeMaterial.uniforms.bloomFactors;
      if (fatores) fatores.value = [1, 0.8, 0.45, 0, 0];
        composer.addPass(bloom);
        composer.addPass(new OutputPass());

        const ajustar = () => {
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        composer.setSize(width, height);
        camera.aspect = width / height;
        // o emaranhado ocupa o miolo do anel: RAIO unidades = 92% do raio de dentro, em pixels
        const { r, cy } = medidasDoAnel(width, height);
        const pxPorUnidade = (r * 0.92) / RAIO;
        camera.position.z = height / 2 / pxPorUnidade / Math.tan((camera.fov * Math.PI) / 360);
        // o centro do anel pode estar um pouco abaixo do meio do palco
        camera.setViewOffset(width, height, 0, height / 2 - cy, width, height);
        camera.updateProjectionMatrix();
      };
      const observador = new ResizeObserver(ajustar);
        observador.observe(el);
        ajustar();

        const quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
        const cor = new THREE.Color();
        let excitacao = 0; // sobe a 1 quando um campo é tocado e volta devagar
      aoTocar.current = () => {
        excitacao = 1;
        if (quieto.matches) desenhar(4000);
      };
      const eixoTemp = new THREE.Quaternion();
      let antes = 0;
      const desenhar = (agora: number) => {
        const t = agora / 1000;
        const dt = Math.min(0.05, antes ? t - antes : 0.016);
        antes = t;
        excitacao = Math.max(0, excitacao - dt * 0.7);
        const vel = 1 + excitacao * 5;
        for (const l of lacos) {
          eixoTemp.setFromAxisAngle(l.eixo, l.v * dt * vel);
          l.g.quaternion.premultiply(eixoTemp);
        }
        nucleo.scale.setScalar(1 + excitacao * 0.06);
        const pulso = Math.sin(t * 2.1);
        matHalo.opacity = 0.2 + pulso * 0.04 + excitacao * 0.15;
        miolo.scale.setScalar(0.9 + pulso * 0.08 + excitacao * 0.35);
        matMiolo.opacity = 0.28 + excitacao * 0.2;
        bloom.strength = 0.5 + pulso * 0.05 + excitacao * 0.25;
        po.rotation.z = t * 0.04 * vel;
        composer.render();
      };

      let quadro = 0;
        let ultimo = 0;
        const passo = (agora: number) => {
          quadro = requestAnimationFrame(passo);
          if (agora - ultimo < 1000 / 61) return; // no máximo 60 por segundo
          ultimo = agora;
          desenhar(agora);
        };
        const comecar = () => {
          cancelAnimationFrame(quadro);
          if (quieto.matches) desenhar(4000); else if (!document.hidden) quadro = requestAnimationFrame(passo);
        };
        const aoMudarVisibilidade = () =>
          document.hidden ? cancelAnimationFrame(quadro) : comecar();
        document.addEventListener("visibilitychange", aoMudarVisibilidade);
        quieto.addEventListener("change", comecar);
        comecar();

        desfazer = () => {
          cancelAnimationFrame(quadro);
          document.removeEventListener("visibilitychange", aoMudarVisibilidade);
            quieto.removeEventListener("change", comecar);
          aoTocar.current = () => {};
        observador.disconnect();
          for (const d of descartar) d.dispose();
          composer.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      },
    );
    return () => {
      vivo = false;
      desfazer();
    };
  }, [suporte]);

  return (
    <div className="nucleo" ref={caixa} data-nucleo={modo}>
      {modo === "simples" && (
        <svg
          className="nucleo-simples"
          viewBox="-100 -100 200 200"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="nucleo-brilho">
              <stop offset="0" stopColor="#A9C7FF" stopOpacity="0.5" />
              <stop offset="1" stopColor="#2A5BFF" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle r="70" fill="url(#nucleo-brilho)" />
          <circle r="30" fill="none" stroke="#A9C7FF" strokeWidth="2.5" />
          <circle
            r="44"
            fill="none"
            stroke="#A9C7FF"
            strokeWidth="1"
            strokeDasharray="1 2.5"
            opacity="0.6"
          />
          <circle
            r="52"
            fill="none"
            stroke="#2A5BFF"
            strokeWidth="3"
            strokeDasharray="40 18 12 30"
          />
          <circle
            r="68"
            fill="none"
            stroke="#A9C7FF"
            strokeWidth="0.6"
            opacity="0.4"
          />
          <circle
            r="76"
            fill="none"
            stroke="#A9C7FF"
            strokeWidth="3"
            strokeDasharray="60 120 30 200"
          />
          <circle
            r="94"
            fill="none"
            stroke="#2A5BFF"
            strokeWidth="0.8"
            opacity="0.6"
          />
        </svg>
      )}
    </div>
  );
}
