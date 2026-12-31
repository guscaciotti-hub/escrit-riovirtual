// Visão da Direção na sala Direção (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const diaMes = (deslocamento) => new Date(Date.now() + deslocamento * 86_400_000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const visaoDirecao = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Visão da Direção");
    const regs = tabelas.cerebro_registros;
    const texto = (dm, humor) => `Visão da Direção ${dm}: HUMOR ${humor} — caixa estável, aquisição sem call (Exemplo ilustrativo) | Aquisição: A — 3% de resposta | Retenção: V — nenhum cliente vermelho | Financeiro: V — 0 faturas vencidas | Operação: R — agente parado há 2 dias | Insight: dobrar o follow-up | Alerta: sem call há 7 dias`;
    const r = (id, origem, t, h) => ({ id, sala_id: null, origem, bloco: "Direção", tipo: "achado", texto: t, created_at: horasAtras(h) });
    regs.registros = [r(9701, "Direção", texto(diaMes(0), "AMARELO"), 0.05), r(9702, "Direção", texto(diaMes(-2), "VERDE"), 48), r(9703, "Financeiro", texto(diaMes(0), "VERMELHO"), 0.02), ...regs.registros].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    regs.linhas = regs.registros.length;
    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      const humor = pagina.locator("[data-humor-direcao]");
      await humor.waitFor();
      const corHumor = await humor.evaluate((el) => getComputedStyle(el).backgroundColor);
      confere(`boneco Direção: bolinha do humor amarela (a visão mais recente da origem Direção) (${largura}px)`, (await humor.getAttribute("data-humor-direcao")) === "amarelo" && corHumor === "rgb(229, 178, 32)", corHumor);
      const placa = pagina.locator("[data-placa-visao]");
      const areas = await placa.locator("[data-area-visao]").evaluateAll((l) => l.map((x) => `${x.textContent}:${x.getAttribute("data-cor")}`));
      confere(`placa: 4 bolinhas (Aquisição, Retenção, Financeiro, Operação) (${largura}px)`, areas.join(",") === "Aquisição:amarelo,Retenção:verde,Financeiro:verde,Operação:vermelho", areas.join(","));
      confere(`placa: visão de hoje, sem "desatualizada" (${largura}px)`, (await placa.locator("[data-visao-desatualizada]").count()) === 0);
      const sobre = await pagina.evaluate(() => {
        const caixa = (el) => el.getBoundingClientRect();
        const sala = caixa(document.querySelector('[data-sala-luz="Direção"]'));
        const itens = [document.querySelector("[data-placa-visao]"), document.querySelector("[data-humor-direcao]")];
        const dentro = itens.every((el) => { const a = caixa(el); return a.left >= sala.left && a.right <= sala.right && a.top >= sala.top && a.bottom <= sala.bottom; });
        const outros = itens.flatMap((el) => { const a = caixa(el); return [...document.querySelectorAll(".selo-sala, .placa, .boneco-rotulo")].filter((o) => { const b = caixa(o); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map((o) => o.className); });
        return { dentro, outros };
      });
      confere(`placa e bolinha dentro da sala Direção, sem encostar em nada (${largura}px)`, sobre.dentro && sobre.outros.length === 0, JSON.stringify(sobre));
      if (largura === 1280) {
        const sala = await pagina.locator('[data-sala-luz="Direção"]').boundingBox();
        await pagina.screenshot({ path: captura("e3-direcao-visao"), clip: sala });
      }
      await placa.click();
      const painel = pagina.locator("[data-painel-visao]");
      await painel.waitFor();
      await pagina.waitForTimeout(500);
      const t = await painel.innerText();
      confere(`lateral: frase do humor, as 4 áreas com motivo, Insight, Alerta e a data (${largura}px)`, /Humor amarelo/.test(t) && /caixa estável/.test(t) && /3% de resposta/.test(t) && /agente parado há 2 dias/.test(t) && /dobrar o follow-up/.test(t) && /sem call há 7 dias/.test(t) && t.includes(`Visão de ${diaMes(0)}`), t.slice(0, 300));
      const larg = await painel.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`lateral cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      await pagina.screenshot({ path: captura(`e3-direcao-lateral-${largura}`) });
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
    // só a de antes de ontem: "visão desatualizada" em cinza
    regs.registros = regs.registros.filter((x) => x.id !== 9701 && x.id !== 9703);
    regs.linhas = regs.registros.length;
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    const aviso = pagina.locator("[data-placa-visao] [data-visao-desatualizada]");
    await aviso.waitFor();
    const cor = await aviso.evaluate((el) => getComputedStyle(el).color);
    confere('visão de antes de ontem: "visão desatualizada" em cinza', (await aviso.innerText()) === "visão desatualizada" && cor === "rgb(154, 165, 180)", cor);
    await pagina.locator("[data-placa-visao]").click();
    confere("lateral também avisa: visão desatualizada", (await pagina.locator("[data-painel-visao] [data-visao-desatualizada]").count()) === 1);
    await contexto.close();
  });
};
