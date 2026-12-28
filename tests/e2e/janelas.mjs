// O Cérebro em janelas de verdade: o tamanho que sobra depois das barras do
// navegador, que é menor que o da tela. A rede tem de caber inteira.
import { captura, comSitePronto, config, dormir, entrar, esperarTotal } from "./apoio.mjs";

const JANELAS = [
  ["iPhone no Safari", 390, 664],
  ["iPhone sem as barras", 390, 797],
  ["Android no Chrome", 412, 785],
  ["Android menor no Chrome", 360, 672],
  ["tablet", 820, 1100],
  ["notebook 1280×720", 1280, 593],
  ["notebook 1366×768 com favoritos", 1366, 607],
  ["notebook 1366×768", 1366, 650],
  ["notebook 1536×864", 1536, 730],
  ["MacBook", 1440, 789],
  ["monitor 1920×1080", 1920, 937],
];

export const janelas = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    placar.secao("Janelas reais: a rede cabe inteira, sem rolar e sem nada por cima");
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 664 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, cenario.BASE);
    await esperarTotal(pagina, cenario.totalEsperado());
    for (const [nome, width, height] of JANELAS) {
      await pagina.setViewportSize({ width, height });
      await pagina.locator(".rede.pronta").waitFor();
      await dormir(400); // a rede é refeita no tamanho novo
      const visto = await pagina.evaluate(medirRede);
      placar.confere(`${nome} (${width}×${height})`, visto.areas === config.areas.length && visto.problemas.length === 0, visto.problemas.join(" | "));
      await pagina.screenshot({ path: captura(`8-janela-${width}x${height}`) });
    }
    await contexto.close();
  });

// Com nome comprido a rede ainda pode passar um pouco da altura do celular. O que não pode é dobrar de tamanho.
const ROLAGEM_ACEITA = 80;

/** O dono pode dar às áreas nomes maiores que os de hoje. Ao lado do centro, no celular, o nome quebra em linhas em vez de esticar a rede. */
export const nomesCompridos = ({ navegador, placar, porta }) =>
  comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
    placar.secao("Áreas com nome comprido, no celular");
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 664 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, cenario.BASE);
    await esperarTotal(pagina, cenario.totalEsperado());
    const TROCAS = [
      ["Prospecção", "Prospecção de clientes"],
      ["Time", "Equipe e contratações"],
      ["Produtos", "Produtos e assinaturas"],
      ["Chats", "Conversas com a Direção"],
    ];
    const FORA_DO_COMUM = [["Leads", "Relacionamento com clientes e parceiros"], ["Conteúdo", "Desenvolvimentos"]];
    for (const trocas of [...TROCAS.map((t) => [t]), FORA_DO_COMUM]) {
      await pagina.route(cenario.BASE + "/", async (rota) => {
        const resposta = await rota.fetch();
        let corpo = await resposta.text();
        for (const [de, para] of trocas) corpo = corpo.replaceAll(`"nome\\":\\"${de}\\"`, `"nome\\":\\"${para}\\"`).replaceAll(`>${de}<`, `>${para}<`).replaceAll(`"${de}: `, `"${para}: `);
        await rota.fulfill({ response: resposta, body: corpo });
      });
      await pagina.goto(cenario.BASE + "/");
      await pagina.locator(".rede.pronta").waitFor();
      await dormir(400);
      const nomes = await pagina.locator(".rede .r-nome").allTextContents();
      const visto = await pagina.evaluate(medirRede, ROLAGEM_ACEITA);
      const titulo = trocas.map(([, para]) => para).join(" e ");
      placar.confere(`${titulo}: cabe ou rola no máximo ${ROLAGEM_ACEITA} px, sem um nome em cima do outro`, trocas.every(([, para]) => nomes.includes(para)) && visto.areas === config.areas.length && visto.problemas.length === 0, `${nomes.join(", ")} | ${visto.problemas.join(" | ")}`);
      await pagina.screenshot({ path: captura(`8b-nome-comprido-${trocas[0][0]}`) });
      await pagina.unroute(cenario.BASE + "/");
    }
    await contexto.close();
  });

/**
 * No Windows a barra de rolagem ocupa lugar na janela. Se ela aparecer e sumir
 * conforme a rede cabe ou não, a rede é refeita sem parar e a tela pisca.
 */
export const barraDeRolagem = async ({ chromium, placar, porta }) => {
  const navegador = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    await comSitePronto({ porta, atrasoDataMs: 0 }, async (cenario) => {
      placar.secao("Barra de rolagem que ocupa lugar: a rede fica quieta com a janela parada");
      const contexto = await navegador.newContext({ viewport: { width: 1366, height: 607 } });
      await contexto.addInitScript(() => localStorage.setItem("ev-cerebro-vista", "rede"));
      const pagina = await contexto.newPage();
      await entrar(pagina, cenario.BASE);
      await esperarTotal(pagina, cenario.totalEsperado());
      await pagina.evaluate(() => {
        window.vezesRefeita = 0;
        new MutationObserver((m) => (window.vezesRefeita += m.length)).observe(document.querySelector(".rede-svg"), { attributes: true, attributeFilter: ["width"] });
      });
      for (const [width, height] of [[408, 500], [450, 550], [384, 650], [700, 550], [1280, 593], [1366, 607], [1366, 650]]) {
        await pagina.setViewportSize({ width, height });
        await dormir(300);
        await pagina.evaluate(() => (window.vezesRefeita = 0));
        await dormir(300);
        const vezes = await pagina.evaluate(() => window.vezesRefeita);
        placar.confere(`janela ${width}×${height}`, vezes === 0, `refeita ${vezes} vezes em 0,3 s`);
        if (width >= 1280) {
          const visto = await pagina.evaluate(medirRede);
          placar.confere(`janela ${width}×${height}: cabe inteira mesmo com o lugar da barra`, visto.problemas.length === 0, visto.problemas.join(" | "));
        }
      }
      await contexto.close();
    });
  } finally {
    await navegador.close();
  }
};

/** Roda no navegador: o que há de errado com a rede na tela. `podeRolar` é quanto ela pode passar da altura do palco, em px. */
function medirRede(podeRolar = 0) {
  const problemas = [];
  const rede = document.querySelector(".rede");
  const palco = rede.getBoundingClientRect();
  const rotulos = [...rede.querySelectorAll(".rotulo")];
  const sobra = rede.scrollHeight - rede.clientHeight;
  const fundo = palco.bottom + Math.min(sobra, podeRolar);
  if (sobra > podeRolar + 1) problemas.push(`a rede rola ${sobra} px`);
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problemas.push("a página rola para os lados");
  // Do nome vale o texto, e não a caixa: quebrado em duas linhas, ele é mais estreito que ela.
  const visivel = (r) => {
    const texto = document.createRange();
    texto.selectNodeContents(r.querySelector(".r-nome"));
    const [a, b] = [texto.getBoundingClientRect(), r.querySelector(".r-total").getBoundingClientRect()];
    const [left, top, right, bottom] = [Math.min(a.left, b.left), a.top, Math.max(a.right, b.right), b.bottom];
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const caixas = rotulos.map((r) => ({ nome: r.textContent, dono: r.closest("[data-area]"), c: visivel(r) }));
  for (const { nome, dono, c } of caixas) {
    if (c.left < palco.left || c.right > palco.right || c.top < palco.top || c.bottom > fundo) problemas.push(`${nome} sai do palco`);
    if (c.bottom <= palco.bottom && !dono.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2))) problemas.push(`${nome} está coberto`);
  }
  for (let i = 0; i < caixas.length; i++) {
    for (let j = i + 1; j < caixas.length; j++) {
      const a = caixas[i].c;
      const b = caixas[j].c;
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) problemas.push(`${caixas[i].nome} em cima de ${caixas[j].nome}`);
    }
  }
  return { areas: rotulos.length, problemas };
}
