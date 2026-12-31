// Leitor de Reuniões na zona dos líderes da sala Clientes e Retenção (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const LOJA = "c1000000-0000-4000-8000-000000000002";
const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const sobrepoe = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

export const leitorReunioes = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Leitor de Reuniões");
    const regs = tabelas.cerebro_registros;
    const por = (registros) => {
      regs.registros = [...registros, ...regs.registros.filter((r) => r.origem !== "Leitor de Reuniões")].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      regs.linhas = regs.registros.length;
    };
    const r = (id, texto, h) => ({ id, sala_id: null, origem: "Leitor de Reuniões", bloco: "Evoluze", tipo: "achado", texto, created_at: horasAtras(h) });

    // sem nenhuma rodada: cinza "aguardando"; calls da Aquisição antes das "Call realizada:"
    {
      const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
      const pagina = await contexto.newPage();
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      const bolinha = pagina.locator("[data-rotulo-reunioes] [data-estado-reunioes]");
      await bolinha.waitFor();
      confere('sem rodada: bolinha cinza e "aguardando"', (await bolinha.getAttribute("data-estado-reunioes")) === "aguardando" && (await pagina.locator("[data-status-reunioes]").innerText()) === "aguardando");
      await pagina.locator('[data-quadro="Aquisição"]').click();
      const painel = pagina.locator("[data-painel-aquisicao]");
      await painel.waitFor();
      await painel.locator('[data-periodo="d7"]').click();
      cenario.callsAntes = Number((await painel.locator('[data-cartao="calls"] .pa-cartao-valor').innerText()).trim());
      await contexto.close();
    }

    por([
      r(9801, "Rodada automática: Leitor de Reuniões [hoje] — 1 reunião, 1 cliente, 1 call de venda, 2 pendências", 0.1),
      r(9802, "Saúde Reunião: Ana (Loja Exemplo) — VERMELHO — reclamou do canal, sem ameaça de sair", 0.1),
      r(9803, "Pendência de reunião: Ana (Loja Exemplo) — baixar a verba do canal — prazo 30/12/2026", 0.1),
      r(9804, "Pendência de reunião: Ana (Loja Exemplo) — negativar termos — prazo sem prazo", 0.1),
      r(9805, "Reunião não identificada: call sem cliente no título", 0.1),
      r(9806, "Call realizada: Padaria Exemplo — diagnóstico", 2),
      r(9807, "Call realizada: Ótica Exemplo — proposta", 30),
    ]);
    for (const [largura, altura] of [[1280, 800], [1920, 1080], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      await pagina.locator("[data-boneco-leitor-reunioes]").waitFor();
      confere(`boneco do Leitor de Reuniões ao lado do Leitor de WhatsApp, no mesmo estilo (${largura}px)`, (await pagina.locator("[data-boneco-leitor]").count()) === 1 && (await pagina.locator("[data-boneco-leitor-reunioes] .boneco-corpo").count()) === 1);
      confere(`rodou hoje: bolinha verde e "rodou hh:mm" (${largura}px)`, (await pagina.locator("[data-estado-reunioes]").getAttribute("data-estado-reunioes")) === "verde" && /^rodou \d{2}:\d{2}$/.test(await pagina.locator("[data-status-reunioes]").innerText()));
      const zona = await pagina.evaluate(() => {
        const caixa = (el) => el.getBoundingClientRect();
        const sala = caixa(document.querySelector('[data-sala-luz="Clientes"]'));
        const b = caixa(document.querySelector("[data-boneco-leitor-reunioes]"));
        const w = caixa(document.querySelector("[data-boneco-leitor]"));
        return { dentro: b.left >= sala.left && b.right <= sala.right && b.top >= sala.top && b.bottom <= sala.bottom, separado: b.left >= w.right - 1 || b.top >= w.bottom - 1 || w.left >= b.right - 1 };
      });
      confere(`na sala, sem cair em cima do Leitor de WhatsApp (${largura}px)`, zona.dentro && zona.separado, JSON.stringify(zona));
      const caixas = await pagina.evaluate(() => [...document.querySelectorAll(".escritorio-topo .boneco-rotulo, .escritorio-topo .vigia-boneco, .escritorio-topo [data-reservado-selo], .escritorio-topo .funcao-lider, .escritorio-topo .barra-humor, .escritorio-topo [data-saude-sala], .escritorio-topo .placa")].map((e) => {
        const c = e.getBoundingClientRect();
        return { quem: e.className + (e.textContent ?? "").slice(0, 14), left: c.left, right: c.right, top: c.top, bottom: c.bottom };
      }));
      const batem = [];
      for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) if (sobrepoe(caixas[i], caixas[j])) batem.push(`${caixas[i].quem} x ${caixas[j].quem}`);
      confere(`sem bagunçar a sala: nomes, funções e barrinhas não se encostam (${largura}px)`, batem.length === 0, batem.join(" | "));
      const barra = pagina.locator(`.escritorio-topo [data-humor-cliente="${LOJA}"]`);
      const cores = await barra.evaluate((x) => [...x.children].map((i) => i.dataset.cor));
      confere(`barrinha de humor da loja: a "Saúde Reunião" de hoje entra (vermelho) (${largura}px)`, cores.at(-1) === "vermelho", cores.join(","));
      if (largura === 1280) {
        const sala = await pagina.locator('[data-sala-luz="Clientes"]').boundingBox();
        await pagina.screenshot({ path: captura("e3-leitor-reunioes"), clip: { x: sala.x, y: sala.y, width: Math.min(sala.width, 600), height: sala.height } });
      }
      await pagina.locator("[data-reservado-reunioes]").click();
      const ficha = pagina.locator("[data-ficha-reunioes]");
      await ficha.waitFor();
      const lidas = await ficha.locator("[data-reunioes-lidas] li").allInnerTexts();
      const pend = await ficha.locator("[data-pendencias-reuniao] li").allInnerTexts();
      const nao = await ficha.locator("[data-nao-identificadas] li").allInnerTexts();
      confere(`ficha: reuniões lidas, pendências abertas e não identificadas (${largura}px)`, lidas.length === 1 && /Ana \(Loja Exemplo\)[\s\S]*Vermelho/.test(lidas[0]) && pend.length === 2 && pend.some((x) => /baixar a verba[\s\S]*prazo 30\/12\/2026/.test(x)) && pend.some((x) => /negativar termos[\s\S]*sem prazo/.test(x)) && nao.length === 1, [lidas, pend, nao].map((x) => x.join(" / ")).join(" | "));
      await pagina.waitForTimeout(500);
      if (largura !== 1920) await pagina.screenshot({ path: captura(`e3-leitor-reunioes-ficha-${largura}`) });
      const larg = await ficha.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`ficha cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }

    // Aquisição: as "Call realizada:" dos últimos 7 dias somam nas calls da sala
    {
      const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
      const pagina = await contexto.newPage();
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      await pagina.locator('[data-quadro="Aquisição"]').click();
      const painel = pagina.locator("[data-painel-aquisicao]");
      await painel.waitFor();
      await painel.locator('[data-periodo="d7"]').click();
      const calls = Number((await painel.locator('[data-cartao="calls"] .pa-cartao-valor').innerText()).trim());
      confere('Aquisição, 7 dias: as 2 "Call realizada:" somam nas calls', calls === cenario.callsAntes + 2, `${cenario.callsAntes} → ${calls}`);
      await contexto.close();
    }

    // "Tactiq sem acesso": vermelho
    por([r(9810, "Rodada automática: Leitor de Reuniões [hoje] — Tactiq sem acesso, nenhuma reunião lida", 0.05)]);
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    const bolinha = pagina.locator("[data-estado-reunioes]");
    await bolinha.waitFor();
    const status = pagina.locator("[data-status-reunioes]");
    confere('"Tactiq sem acesso" na rodada: bolinha e status em vermelho', (await bolinha.getAttribute("data-estado-reunioes")) === "vermelho" && (await status.innerText()) === "Tactiq sem acesso" && (await status.evaluate((el) => getComputedStyle(el).color)) === "rgb(255, 138, 141)");
    await contexto.close();
  });
};
