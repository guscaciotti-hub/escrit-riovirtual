"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { inicioDoCampo, medidasDoAnel, RAZAO_BOLA, RAZAO_ROTULO } from "./anel";
import { posicionarGrafo, NOME_DO_TIPO, type Grafo } from "./grafo";

// Cores do manual da marca pessoal: ônix no fundo, safira e gelo na energia.
const ONIX = 0x07080c;
const MEIA_NOITE = 0x0f1b3d;
const SAFIRA = 0x2a5bff;
const GELO = 0xa9c7ff;
const BRANCO = 0xf4f6fa;

/** Raio de fora do anel, em unidades da cena. */
const RAIO_ANEL = 3;
/** Espessura das peças de vidro do anel. */
const FUNDO = 0.32;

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
  return new THREE.CanvasTexture(tela);
}

export interface PropsDoNucleo {
  /** Muda a cada toque num campo: dá um pulso de energia e uma onda no anel. */
  toque: number;
  /** Quantos campos o anel tem. */
  campos: number;
  /** Índice do campo aberto, ou null. */
  ativo: number | null;
  /** Os textos de cada campo: a cena os põe em cima da peça certa a cada quadro. */
  rotulos: RefObject<(HTMLElement | null)[]>;
  /** Tocar numa peça do anel (fora do texto) abre o campo. */
  aoCampo: (indice: number) => void;
  /** O mapa de ligações do centro. */
  grafo: Grafo | null;
}

/**
 * O Reator em 3D (Three.js), de frente: no meio, um emaranhado de laços de
 * energia; em volta, o anel com uma peça de vidro para cada campo, com volume,
 * reflexo e luz do núcleo. A peça sobe ao passar o mouse e mais ainda quando o
 * campo é aberto; cada toque solta um pulso, um feixe e uma onda.
 * No máximo 60 quadros por segundo, para quando a aba fica escondida, fica
 * parado para quem pede menos movimento e vira um desenho simples sem WebGL.
 */
export function Nucleo({ toque, campos, ativo, rotulos, aoCampo, grafo }: PropsDoNucleo) {
  const caixa = useRef<HTMLDivElement>(null);
  const suporte = useSyncExternalStore(nadaMuda, temWebGL, () => true);
  const [falhou, setFalhou] = useState(false);
  const modo = suporte && !falhou ? "3d" : "simples";
  const estado = useRef({ ativo, aoCampo, aoTocar: () => {} });
  useEffect(() => {
    estado.current.ativo = ativo;
    estado.current.aoCampo = aoCampo;
  }, [ativo, aoCampo]);
  useEffect(() => {
    if (toque) estado.current.aoTocar();
  }, [toque]);

  useEffect(() => {
    const el = caixa.current;
    if (!el || !suporte || campos < 1) return;
    let vivo = true;
    let desfazer = () => {};
    Promise.all([
      import("three"),
      import("three/examples/jsm/postprocessing/EffectComposer.js"),
      import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
      import("three/examples/jsm/postprocessing/OutputPass.js"),
      import("three/examples/jsm/environments/RoomEnvironment.js"),
    ]).then(([THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { RoomEnvironment }]) => {
      if (!vivo) return;
      // cores exatamente como no manual: sem conversão de espaço de cor (o hex vai direto para a tela)
      THREE.ColorManagement.enabled = false;
      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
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
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
      const descartar: { dispose(): void }[] = [];
      const guardar = <T extends { dispose(): void }>(x: T) => {
        descartar.push(x);
        return x;
      };
      const aditivo = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
      const brilho = guardar(texturaDeBrilho(THREE));

      // reflexos do vidro: um ambiente de estúdio, bem discreto
      const pmrem = new THREE.PMREMGenerator(renderer);
      const ambiente = guardar(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
      pmrem.dispose();

      // luzes: o núcleo ilumina por dentro, uma luz fria de cima à esquerda
      cena.add(new THREE.AmbientLight(0x9fb6ff, 0.35));
      const luzDoNucleo = new THREE.PointLight(GELO, 14, 12, 1.6);
      luzDoNucleo.position.set(0, 0, 0.9);
      cena.add(luzDoNucleo);
      const luzDeCima = new THREE.DirectionalLight(0xdfe8ff, 0.45);
      luzDeCima.position.set(-3, 4, 6);
      cena.add(luzDeCima);

      // ---------- o anel: uma peça de vidro por campo ----------
      const raioDentro = { atual: RAIO_ANEL * 0.6 };
      const anel = new THREE.Group();
      cena.add(anel);
      type Peca = { malha: import("three").Mesh; mat: import("three").MeshPhysicalMaterial; borda: import("three").LineBasicMaterial; z: number; meio: number };
      let pecas: Peca[] = [];
      const montarAnel = (razao: number) => {
        for (const p of pecas) {
          anel.remove(p.malha);
          p.malha.traverse((o) => (o as import("three").Mesh).geometry?.dispose());
          p.mat.dispose();
          p.borda.dispose();
        }
        pecas = [];
        const R = RAIO_ANEL;
        const r = R * razao;
        raioDentro.atual = r;
        const folga = 0.035;
        for (let i = 0; i < campos; i++) {
          // ângulos de tela (y para baixo) viram ângulos da cena (y para cima)
          const a0 = -(inicioDoCampo(i, campos) + folga);
          const a1 = -(inicioDoCampo(i + 1, campos) - folga);
          const forma = new THREE.Shape();
          forma.absarc(0, 0, R, a0, a1, true);
          forma.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
          forma.absarc(0, 0, r, a1, a0, false);
          forma.closePath();
          const geo = new THREE.ExtrudeGeometry(forma, { depth: FUNDO, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 3, curveSegments: 40 });
          geo.translate(0, 0, -FUNDO);
          const mat = new THREE.MeshPhysicalMaterial({
            color: MEIA_NOITE,
            emissive: SAFIRA,
            emissiveIntensity: 0.12,
            metalness: 0.1,
            roughness: 0.45,
            clearcoat: 0.6,
            clearcoatRoughness: 0.4,
            envMap: ambiente,
            envMapIntensity: 0.12,
            transparent: true,
            opacity: 0.66,
          });
          const malha = new THREE.Mesh(geo, mat);
          malha.userData.indice = i;
          const borda = new THREE.LineBasicMaterial({ color: GELO, ...aditivo, opacity: 0.45 });
          malha.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), borda));
          anel.add(malha);
          pecas.push({ malha, mat, borda, z: 0, meio: (a0 + a1) / 2 });
        }
      };

      // régua girando por trás, tracejado girando por dentro e um aro fino na frente: dão profundidade
      const coroa = (n: number, raio: number, larg: number, alt: number, z: number, cor: number, op: number) => {
        const pecasDaCoroa = new THREE.InstancedMesh(guardar(new THREE.PlaneGeometry(1, 1)), guardar(new THREE.MeshBasicMaterial({ color: cor, opacity: op, ...aditivo })), n);
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const eixo = new THREE.Vector3(0, 0, 1);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const h = i % 5 === 0 ? alt * 2 : alt;
          q.setFromAxisAngle(eixo, a - Math.PI / 2);
          m.compose(new THREE.Vector3(Math.cos(a) * (raio + h / 2), Math.sin(a) * (raio + h / 2), 0), q, new THREE.Vector3(larg, h, 1));
          pecasDaCoroa.setMatrixAt(i, m);
        }
        pecasDaCoroa.position.z = z;
        cena.add(pecasDaCoroa);
        return pecasDaCoroa;
      };
      const regua = coroa(180, RAIO_ANEL * 1.06, 0.012, 0.07, -0.7, GELO, 0.5);
      const tracos = coroa(60, RAIO_ANEL * 0.56, 0.05, 0.02, 0.25, SAFIRA, 0.9);
      const aro = new THREE.Mesh(guardar(new THREE.TorusGeometry(RAIO_ANEL * 1.015, 0.008, 6, 200)), guardar(new THREE.MeshBasicMaterial({ color: GELO, opacity: 0.7, ...aditivo })));
      aro.position.z = 0.35;
      cena.add(aro);
      const aroDeTras = new THREE.Mesh(guardar(new THREE.TorusGeometry(RAIO_ANEL * 1.18, 0.006, 6, 200)), guardar(new THREE.MeshBasicMaterial({ color: SAFIRA, opacity: 0.6, ...aditivo })));
      aroDeTras.position.z = -1.4;
      cena.add(aroDeTras);

      // arcos brilhantes que correm em volta (como no vídeo de referência)
      const arcos: { m: import("three").Mesh; v: number }[] = [];
      const arcoBrilhante = (raioA: number, tam: number, esp: number, z: number, v: number, cor: number, op: number) => {
        const m = new THREE.Mesh(guardar(new THREE.TorusGeometry(raioA, esp, 6, 120, (tam * Math.PI) / 180)), guardar(new THREE.MeshBasicMaterial({ color: cor, opacity: op, ...aditivo })));
        m.position.z = z;
        m.rotation.z = Math.random() * Math.PI * 2;
        cena.add(m);
        arcos.push({ m, v });
        return m;
      };
      const arcosDeDentro = [arcoBrilhante(1, 80, 0.018, 0.3, 0.5, GELO, 0.95), arcoBrilhante(1, 45, 0.018, 0.3, 0.5, BRANCO, 0.8), arcoBrilhante(0.93, 120, 0.008, 0.28, -0.3, SAFIRA, 0.9)];
      arcoBrilhante(RAIO_ANEL * 1.1, 60, 0.02, 0.1, -0.12, GELO, 0.9);
      arcoBrilhante(RAIO_ANEL * 1.1, 25, 0.02, 0.1, -0.12, GELO, 0.9).rotation.z += 2.5;
      // cunhas translúcidas atrás do anel, girando devagar
      const cunhas = new THREE.Group();
      cunhas.position.z = -0.5;
      cena.add(cunhas);
      for (const [ini, tam, r1, r2] of [
        [0.3, 0.55, 1.04, 1.22],
        [2.2, 0.9, 1.06, 1.16],
        [3.9, 0.4, 1.04, 1.28],
        [5.0, 0.7, 1.08, 1.2],
      ] as const) {
        const m = new THREE.Mesh(
          guardar(new THREE.RingGeometry(RAIO_ANEL * r1, RAIO_ANEL * r2, 40, 1, ini, tam)),
          guardar(new THREE.MeshBasicMaterial({ color: SAFIRA, opacity: 0.3, ...aditivo, side: THREE.DoubleSide })),
        );
        cunhas.add(m);
      }

      // ---------- o núcleo: laços de energia ----------
      const RAIO = 2;
      const nucleo = new THREE.Group();
      nucleo.position.z = -0.1;
      cena.add(nucleo);
      const lacos: { g: import("three").Object3D; eixo: import("three").Vector3; v: number }[] = [];
      const cores = [GELO, SAFIRA, SAFIRA, GELO, SAFIRA, BRANCO];
      for (let i = 0; i < 12; i++) {
        const k = 2 + (i % 3);
        const fase = (i / 12) * Math.PI * 2;
        const pontos = Array.from({ length: 96 }, (_, j) => {
          const t = (j / 96) * Math.PI * 2;
          const rho = RAIO * (0.25 + 0.75 * Math.abs(Math.sin((k * t) / 2 + fase))) * (0.72 + 0.28 * Math.sin(i * 1.7));
          return new THREE.Vector3(Math.cos(t) * rho, Math.sin(t) * rho, Math.sin(t * k + fase) * 0.25);
        });
        const tubo = new THREE.Mesh(
          guardar(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos, true), 240, i % 3 === 0 ? 0.014 : 0.009, 5, true)),
          guardar(new THREE.MeshBasicMaterial({ color: cores[i % cores.length] ?? GELO, opacity: i % 4 === 0 ? 0.32 : 0.16, ...aditivo })),
        );
        const g = new THREE.Group();
        g.add(tubo);
        g.rotation.set(Math.random() * 0.9 - 0.45, Math.random() * 0.9 - 0.45, Math.random() * Math.PI * 2);
        nucleo.add(g);
        lacos.push({ g, eixo: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 1).normalize(), v: (0.12 + Math.random() * 0.25) * (i % 2 ? -1 : 1) });
      }
      const matHalo = guardar(new THREE.SpriteMaterial({ map: brilho, color: SAFIRA, opacity: 0.22, ...aditivo }));
      const halo = new THREE.Sprite(matHalo);
      halo.scale.setScalar(4.6);
      halo.position.z = -0.6;
      nucleo.add(halo);
      const matMiolo = guardar(new THREE.SpriteMaterial({ map: brilho, color: GELO, opacity: 0.3, ...aditivo }));
      const miolo = new THREE.Sprite(matMiolo);
      miolo.scale.setScalar(0.9);
      nucleo.add(miolo);

      // poeira de energia em várias profundidades
      const total = 260;
      const pos = new Float32Array(total * 3);
      for (let i = 0; i < total; i++) {
        const rr = Math.sqrt(Math.random()) * RAIO_ANEL * 1.3;
        const t = Math.random() * Math.PI * 2;
        pos.set([Math.cos(t) * rr, Math.sin(t) * rr, (Math.random() - 0.5) * 2.4], i * 3);
      }
      const geoPo = guardar(new THREE.BufferGeometry());
      geoPo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const po = new THREE.Points(geoPo, guardar(new THREE.PointsMaterial({ map: brilho, color: GELO, size: 0.045, opacity: 0.5, ...aditivo })));
      cena.add(po);

      // ---------- o mapa de ligações (como o gráfico do Obsidian) ----------
      const BOLA = RAIO_ANEL * RAZAO_BOLA;
      const mapa = new THREE.Group();
      mapa.position.z = 0.08;
      cena.add(mapa);
      const nosDoMapa = grafo?.nos ?? [];
      const ligacoesDoMapa = grafo?.ligacoes ?? [];
      const base = grafo ? posicionarGrafo(grafo, BOLA, (i) => -(inicioDoCampo(i, campos) + Math.PI / campos)) : [];
      const vizinhos = nosDoMapa.map(() => new Set<number>());
      for (const [a, b] of ligacoesDoMapa) {
        vizinhos[a]?.add(b);
        vizinhos[b]?.add(a);
      }
      const ESTILO = { bloco: [BRANCO, 0.34], sala: [SAFIRA, 0.24], local: [GELO, 0.2], chat: [GELO, 0.13] } as const;
      const pontos = nosDoMapa.map((no) => {
        const [cor, tam] = ESTILO[no.tipo];
        const mat = guardar(new THREE.SpriteMaterial({ map: brilho, color: cor, opacity: 0.9, ...aditivo }));
        const sp = new THREE.Sprite(mat);
        sp.scale.setScalar(tam);
        mapa.add(sp);
        return { sp, mat, tam, luz: 1 };
      });
      const posLig = new Float32Array(ligacoesDoMapa.length * 6);
      const corLig = new Float32Array(ligacoesDoMapa.length * 6);
      const geoLig = guardar(new THREE.BufferGeometry());
      geoLig.setAttribute("position", new THREE.BufferAttribute(posLig, 3));
      geoLig.setAttribute("color", new THREE.BufferAttribute(corLig, 3));
      mapa.add(new THREE.LineSegments(geoLig, guardar(new THREE.LineBasicMaterial({ vertexColors: true, ...aditivo, opacity: 0.85 }))));
      const agora3 = nosDoMapa.map(() => new THREE.Vector3());
      const naTela = nosDoMapa.map(() => ({ x: -999, y: -999 }));
      // nomes que aparecem ao passar o mouse
      const camadaDeNomes = document.createElement("div");
      camadaDeNomes.className = "grafo-nomes";
      camadaDeNomes.setAttribute("aria-hidden", "true");
      el.appendChild(camadaDeNomes);
      const nomes = nosDoMapa.map((no) => {
        const s = document.createElement("span");
        s.className = `grafo-nome tipo-${no.tipo}`;
        s.innerHTML = "";
        const titulo = document.createElement("b");
        titulo.textContent = no.nome;
        const sub = document.createElement("small");
        sub.textContent = `${NOME_DO_TIPO[no.tipo]} · ${no.detalhe}`;
        s.append(titulo, sub);
        camadaDeNomes.appendChild(s);
        return s;
      });
      let focoNoMapa: number | null = null;

      // feixe do núcleo até o campo aberto e a onda de cada toque
      const matFeixe = guardar(new THREE.MeshBasicMaterial({ color: BRANCO, opacity: 0, ...aditivo }));
      const feixe = new THREE.Mesh(guardar(new THREE.PlaneGeometry(1, 0.035)), matFeixe);
      feixe.position.z = 0.15;
      cena.add(feixe);
      const matOnda = guardar(new THREE.MeshBasicMaterial({ color: GELO, opacity: 0, ...aditivo }));
      const onda = new THREE.Mesh(guardar(new THREE.TorusGeometry(1, 0.012, 6, 160)), matOnda);
      onda.position.z = 0.2;
      cena.add(onda);

      // brilho (bloom) só nos níveis justos, para não acinzentar a tela
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(cena, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.3, 0.25);
      const fatores = bloom.compositeMaterial.uniforms.bloomFactors;
      if (fatores) fatores.value = [1, 0.8, 0.45, 0, 0];
      composer.addPass(bloom);
      composer.addPass(new OutputPass());

      // tamanho: o anel de fora ocupa o raio R em pixels que o palco calculou
      let medidas = medidasDoAnel(1, 1);
      let tela = { w: 1, h: 1 };
      let distancia = 10;
      const ajustar = () => {
        const { width, height } = el.getBoundingClientRect();
        if (!width || !height) return;
        tela = { w: width, h: height };
        renderer.setSize(width, height, false);
        composer.setSize(width, height);
        camera.aspect = width / height;
        const novas = medidasDoAnel(width, height);
        if (!pecas.length || Math.abs(novas.r / novas.R - medidas.r / medidas.R) > 0.001) montarAnel(novas.r / novas.R);
        medidas = novas;
        const pxPorUnidade = medidas.R / RAIO_ANEL;
        distancia = height / 2 / pxPorUnidade / Math.tan((camera.fov * Math.PI) / 360);
        // o centro do anel pode estar um pouco abaixo do meio do palco
        camera.setViewOffset(width, height, 0, height / 2 - medidas.cy, width, height);
        camera.updateProjectionMatrix();
        nucleo.scale.setScalar((RAIO_ANEL * RAZAO_BOLA * 0.95) / RAIO);
        tracos.scale.setScalar((RAIO_ANEL * (RAZAO_BOLA + 0.04)) / (RAIO_ANEL * 0.56));
        for (const a of arcosDeDentro) a.scale.setScalar(RAIO_ANEL * (RAZAO_BOLA + 0.015));
      };
      const observador = new ResizeObserver(ajustar);
      observador.observe(el);
      ajustar();

      // mouse: a câmera acompanha um pouco (mostra o volume das peças) e a peça embaixo dele sobe
      const ponteiro = new THREE.Vector2(9, 9);
      const alvo = { x: 0, y: 0 };
      let foco: number | null = null;
      const raio = new THREE.Raycaster();
      const pecaEm = (cx: number, cy: number) => {
        const caixaTela = renderer.domElement.getBoundingClientRect();
        ponteiro.set(((cx - caixaTela.left) / caixaTela.width) * 2 - 1, -((cy - caixaTela.top) / caixaTela.height) * 2 + 1);
        raio.setFromCamera(ponteiro, camera);
        const acerto = raio.intersectObjects(pecas.map((p) => p.malha), false)[0];
        return acerto ? (acerto.object.userData.indice as number) : null;
      };
      const aoMover = (e: PointerEvent) => {
        alvo.x = (e.clientX / window.innerWidth - 0.5) * 0.9;
        alvo.y = (e.clientY / window.innerHeight - 0.5) * 0.7;
        foco = pecaEm(e.clientX, e.clientY);
        const caixaTela = renderer.domElement.getBoundingClientRect();
        const mx = e.clientX - caixaTela.left;
        const my = e.clientY - caixaTela.top;
        let melhor: number | null = null;
        let dMelhor = 18 * 18;
        naTela.forEach((p, i) => {
          const d = (p.x - mx) ** 2 + (p.y - my) ** 2;
          if (d < dMelhor) {
            dMelhor = d;
            melhor = i;
          }
        });
        focoNoMapa = melhor;
        renderer.domElement.style.cursor = foco === null && focoNoMapa === null ? "" : "pointer";
      };
      const aoClicar = (e: MouseEvent) => {
        const noTocado = focoNoMapa === null ? undefined : nosDoMapa[focoNoMapa];
        if (noTocado) {
          e.stopPropagation();
          estado.current.aoCampo(noTocado.bloco);
          return;
        }
        const i = pecaEm(e.clientX, e.clientY);
        if (i === null) return;
        e.stopPropagation();
        estado.current.aoCampo(i);
      };
      window.addEventListener("pointermove", aoMover, { passive: true });
      renderer.domElement.addEventListener("click", aoClicar);

      const quieto = window.matchMedia("(prefers-reduced-motion: reduce)");
      let excitacao = 0;
      let ondaT = 1;
      estado.current.aoTocar = () => {
        excitacao = 1;
        ondaT = 0;
        if (quieto.matches) desenhar(4000);
      };
      const giro = new THREE.Quaternion();
      const projetado = new THREE.Vector3();
      let antes = 0;
      const desenhar = (agora: number) => {
        const t = agora / 1000;
        const dt = Math.min(0.05, antes ? t - antes : 0.016);
        antes = t;
        const parado = quieto.matches;
        excitacao = Math.max(0, excitacao - dt * 0.7);
        ondaT = Math.min(1, ondaT + dt * 0.9);
        const vel = 1 + excitacao * 5;

        // câmera: de frente, com um leve passeio que deixa ver o volume
        const passeioX = parado ? 0 : alvo.x + Math.sin(t * 0.25) * 0.25;
        const passeioY = parado ? 0 : -alvo.y + Math.cos(t * 0.2) * 0.18;
        camera.position.x += (passeioX - camera.position.x) * 0.04;
        camera.position.y += (passeioY - camera.position.y) * 0.04;
        camera.position.z = distancia;
        camera.lookAt(0, 0, 0);

        for (const l of lacos) {
          giro.setFromAxisAngle(l.eixo, l.v * dt * vel);
          l.g.quaternion.premultiply(giro);
        }
        const pulso = Math.sin(t * 2.1);
        matHalo.opacity = 0.2 + pulso * 0.04 + excitacao * 0.15;
        miolo.scale.setScalar(0.9 + pulso * 0.08 + excitacao * 0.35);
        matMiolo.opacity = 0.28 + excitacao * 0.2;
        luzDoNucleo.intensity = 12 + pulso * 2 + excitacao * 18;
        bloom.strength = 0.5 + pulso * 0.04 + excitacao * 0.25;
        regua.rotation.z = -t * 0.04;
        tracos.rotation.z = t * 0.09;
        aroDeTras.rotation.z = t * 0.02;
        for (const a of arcos) a.m.rotation.z += a.v * dt * vel;
        cunhas.rotation.z = Math.sin(t * 0.15) * 0.8 + t * 0.03;
        po.rotation.z = t * 0.02 * vel;

        // peças do anel: sobem com o mouse e mais ainda quando abertas
        const ativo = estado.current.ativo;
        pecas.forEach((p, i) => {
          const alvoZ = i === ativo ? 0.38 : i === foco ? 0.16 : 0;
          p.z += (alvoZ - p.z) * (parado ? 1 : 0.12);
          p.malha.position.z = p.z;
          const forca = i === ativo ? 1 : i === foco ? 0.5 : 0;
          p.mat.emissiveIntensity += (0.12 + forca * 0.5 + (i === ativo ? pulso * 0.06 : 0) - p.mat.emissiveIntensity) * 0.15;
          p.borda.opacity += (0.45 + forca * 0.55 - p.borda.opacity) * 0.15;
        });

        // feixe até o campo aberto
        const pa = ativo === null ? undefined : pecas[ativo];
        if (pa) {
          const ri = raioDentro.atual;
          const ini = ri * 0.2;
          feixe.position.set(Math.cos(pa.meio) * ((ini + ri) / 2), Math.sin(pa.meio) * ((ini + ri) / 2), 0.15);
          feixe.rotation.z = pa.meio;
          feixe.scale.set(ri - ini, 1 + excitacao * 2, 1);
          matFeixe.opacity += (0.55 + Math.sin(t * 8) * 0.15 - matFeixe.opacity) * 0.2;
        } else matFeixe.opacity += (0 - matFeixe.opacity) * 0.2;

        // onda que corre do núcleo até o anel a cada toque
        onda.scale.setScalar(0.4 + ondaT * RAIO_ANEL * 1.05);
        matOnda.opacity = ondaT < 1 ? (1 - ondaT) * 0.9 : 0;

        // mapa: flutua de leve; ao passar o mouse, acende o ponto e as ligações dele
        const destaque = focoNoMapa === null ? null : new Set([focoNoMapa, ...(vizinhos[focoNoMapa] ?? [])]);
        const blocoAtivo = estado.current.ativo;
        pontos.forEach((p, i) => {
          const b = base[i];
          const no = nosDoMapa[i];
          if (!b || !no) return;
          const fase = i * 1.7;
          const v = agora3[i]!;
          v.set(b.x + (parado ? 0 : Math.sin(t * 0.6 + fase) * 0.025), b.y + (parado ? 0 : Math.cos(t * 0.5 + fase) * 0.025), 0);
          p.sp.position.copy(v);
          const alvoLuz = destaque ? (destaque.has(i) ? 1.25 : 0.12) : blocoAtivo !== null ? (no.bloco === blocoAtivo ? 1.1 : 0.35) : 0.85;
          p.luz += (alvoLuz - p.luz) * (parado ? 1 : 0.15);
          p.mat.opacity = Math.min(1, p.luz);
          p.sp.scale.setScalar(p.tam * (i === focoNoMapa ? 1.6 : 1) * (0.9 + p.luz * 0.15));
        });
        ligacoesDoMapa.forEach(([a, b], k) => {
          const pa = agora3[a]!;
          const pb = agora3[b]!;
          posLig.set([pa.x, pa.y, pa.z, pb.x, pb.y, pb.z], k * 6);
          const luz = Math.min(pontos[a]!.luz, pontos[b]!.luz) * (destaque && destaque.has(a) && destaque.has(b) ? 1 : 0.45);
          const c = destaque && destaque.has(a) && destaque.has(b) ? [0.85, 0.92, 1] : [0.35, 0.5, 1];
          corLig.set([c[0]! * luz, c[1]! * luz, c[2]! * luz, c[0]! * luz, c[1]! * luz, c[2]! * luz], k * 6);
        });
        geoLig.attributes.position!.needsUpdate = true;
        geoLig.attributes.color!.needsUpdate = true;

        composer.render();

        // posição na tela de cada ponto (para o mouse) e os nomes do destaque
        pontos.forEach((p, i) => {
          projetado.copy(p.sp.position).add(mapa.position).project(camera);
          const x = ((projetado.x + 1) / 2) * tela.w;
          const y = ((1 - projetado.y) / 2) * tela.h;
          naTela[i] = { x, y };
          const nome = nomes[i];
          if (!nome) return;
          const visivel = destaque?.has(i) ?? false;
          nome.classList.toggle("visivel", visivel);
          nome.classList.toggle("principal", i === focoNoMapa);
          if (visivel) {
            nome.style.left = `${x.toFixed(1)}px`;
            nome.style.top = `${y.toFixed(1)}px`;
          }
        });

        // textos dos campos: em cima do meio da peça, já com a câmera do quadro
        const els = rotulos.current ?? [];
        const raioDosNomes = RAIO_ANEL * RAZAO_ROTULO;
        pecas.forEach((p, i) => {
          const rot = els[i];
          if (!rot) return;
          projetado.set(Math.cos(p.meio) * raioDosNomes, Math.sin(p.meio) * raioDosNomes, 0.1 + p.z * 0.3).project(camera);
          const x = ((projetado.x + 1) / 2) * tela.w;
          const y = ((1 - projetado.y) / 2) * tela.h;
          rot.style.left = `${x.toFixed(1)}px`;
          rot.style.top = `${y.toFixed(1)}px`;
        });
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
        if (quieto.matches) desenhar(4000);
        else if (!document.hidden) quadro = requestAnimationFrame(passo);
      };
      const aoMudarVisibilidade = () => (document.hidden ? cancelAnimationFrame(quadro) : comecar());
      document.addEventListener("visibilitychange", aoMudarVisibilidade);
      quieto.addEventListener("change", comecar);
      comecar();

      desfazer = () => {
        cancelAnimationFrame(quadro);
        document.removeEventListener("visibilitychange", aoMudarVisibilidade);
        quieto.removeEventListener("change", comecar);
        window.removeEventListener("pointermove", aoMover);
        renderer.domElement.removeEventListener("click", aoClicar);
        estado.current.aoTocar = () => {};
        observador.disconnect();
        for (const p of pecas) {
          p.malha.traverse((o) => (o as import("three").Mesh).geometry?.dispose());
          p.mat.dispose();
          p.borda.dispose();
        }
        for (const d of descartar) d.dispose();
        composer.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        camadaDeNomes.remove();
      };
    });
    return () => {
      vivo = false;
      desfazer();
    };
  }, [suporte, campos, rotulos, grafo]);

  return <div className="nucleo" ref={caixa} data-nucleo={modo} />;
}
