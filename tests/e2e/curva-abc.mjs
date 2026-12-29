// Sala Clientes dividida na curva ABC (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const novo = (n, nome, valor) => ({ id: `c1000000-0000-4000-8000-00000000009${n}`, nome, status: "ativo", plataforma: "Meta", valor_mensal: valor, data_entrada: null, origem: null, churn_data: null, churn_motivo: null });
const MEDIO = novo(1, "Escritório Médio Exemplo", 800);
const PRE = novo(2, "Academia Pré Exemplo", 0);
const PEQ1 = novo(3, "Ateliê Pequeno Exemplo", 300);
const PEQ2 = novo(4, "Padaria Pequena Exemplo", 200);

export const curvaAbc = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Sala Clientes: curva ABC");
    tabelas.clientes.registros.push(MEDIO, PRE, PEQ1, PEQ2);
    tabelas.clientes.linhas = tabelas.clientes.registros.length;

    const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
    const pagina = await contexto.newPage();
    const erros = ouvirErros(pagina);
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    await pagina.locator("[data-faixa-abc]").first().waitFor();
    const placas = await pagina.locator("[data-placa-faixa]").evaluateAll((els) => els.map((e) => e.textContent));
    // receita: 1.500 + 2.200 (A) · 800 + 0 (B) · 300 + 200 (C) = 5.000
    confere("três faixas, cada uma com a plaquinha calculada na hora", JSON.stringify(placas) === JSON.stringify(["A · 2 clientes · 74% da receita", "B · 2 clientes · 16% da receita", "C · 2 clientes · 10% da receita"]), JSON.stringify(placas));
    const caixas = await pagina.locator("[data-faixa-abc]").evaluateAll((els) => els.map((e) => [e.dataset.faixaAbc, e.getBoundingClientRect().left, e.getBoundingClientRect().width]));
    confere("lado a lado, a A à esquerda e maior", caixas.map((c) => c[0]).join("") === "ABC" && caixas[0][1] < caixas[1][1] && caixas[1][1] < caixas[2][1] && caixas[0][2] > caixas[1][2] && caixas[0][2] > caixas[2][2], JSON.stringify(caixas));
    confere("divisória baixa entre as faixas", (await pagina.locator(".faixa-divisoria").count()) === 2);
    const faixaDe = async (c) => pagina.locator(`[data-cliente="${c.id}"]`).getAttribute("data-faixa");
    confere("cada cliente na faixa do valor mensal (0 é pré-pago, na B)", [await faixaDe(MEDIO), await faixaDe(PRE), await faixaDe(PEQ1)].join("") === "BBC");
    confere("selinho “pré-pago” só no cliente de valor 0", (await pagina.locator("[data-pre-pago]").count()) === 1 && (await pagina.locator(`[data-pre-pago="${PRE.id}"]`).count()) === 1);
    const vazias = await pagina.locator("[data-cadeira-vazia]").evaluateAll((els) => els.map((e) => Number(e.dataset.cadeiraVazia)));
    const posA = await pagina.locator('[data-cliente][data-faixa="A"]').evaluateAll((els) => els.map((e) => Number(e.dataset.posicao)));
    const fimA = posA.length + vazias.length;
    confere("as cadeiras tracejadas ficam todas na faixa A", vazias.length === 19 && vazias.every((p) => p <= fimA), `${vazias.length} vazias, até ${Math.max(...vazias)}`);
    const selo = await pagina.locator('[data-selo="Clientes"]').innerText();
    confere("placa da sala: ativos, parte de cada faixa e alerta de concentração", selo === "6 ativos · A 74% · B 16% · C 10% · concentração", selo);
    const cor = await pagina.locator('[data-selo="Clientes"]').evaluate((el) => el.closest("[data-saude]")?.getAttribute("data-saude") ?? el.getAttribute("data-saude"));
    confere("o alerta de concentração deixa a sala amarela", cor === "amarelo", String(cor));
    await pagina.screenshot({ path: captura("e3-curva-abc") });

    const arrastar = async (de, para) => {
      const a = await pagina.locator(de).boundingBox();
      const b = await pagina.locator(para).boundingBox();
      await pagina.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await pagina.mouse.down();
      await pagina.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 2 });
      await pagina.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
      await pagina.mouse.up();
    };
    const antes = await pagina.locator(`[data-cliente="${PEQ1.id}"]`).getAttribute("data-posicao");
    await arrastar(`[data-cliente="${PEQ1.id}"]`, '[data-cadeira-vazia="5"]');
    await pagina.waitForTimeout(800);
    confere("arrastar para outra faixa não muda nada", (await pagina.locator(`[data-cliente="${PEQ1.id}"]`).getAttribute("data-posicao")) === antes && tabelas.cerebro_cadeiras_clientes.registros.length === 0);
    const doOutro = await pagina.locator(`[data-cliente="${PEQ2.id}"]`).getAttribute("data-posicao");
    await arrastar(`[data-cliente="${PEQ1.id}"]`, `[data-cliente="${PEQ2.id}"]`);
    await pagina.locator(`[data-cliente="${PEQ1.id}"][data-posicao="${doOutro}"]`).waitFor();
    const esperar = Date.now() + 5000;
    while (tabelas.cerebro_cadeiras_clientes.registros.length === 0 && Date.now() < esperar) await new Promise((r) => setTimeout(r, 100));
    const gravado = Object.fromEntries(tabelas.cerebro_cadeiras_clientes.registros.map((r) => [r.cliente_id, r.posicao]));
    confere("dentro da faixa, arrastar troca os dois e grava o lugar dentro da faixa", gravado[PEQ1.id] === 2 && gravado[PEQ2.id] === 1, JSON.stringify(gravado));

    await pagina.locator(`[data-cliente="${PRE.id}"]`).click();
    const painel = pagina.locator(`[data-painel-cliente="${PRE.id}"] [data-faixa-cliente]`);
    await painel.waitFor();
    confere("o painel do cliente mostra a faixa", (await painel.innerText()).replace(/\s+/g, " ") === "B · pré-pago", await painel.innerText());
    // no celular e numa tela baixa: as plaquinhas não se encostam e a placa da sala não cobre o crédito da arte
    await pagina.keyboard.press("Escape");
    for (const [w, h] of [[390, 844], [360, 740], [1280, 720]]) {
    await pagina.setViewportSize({ width: w, height: h });
    await pagina.waitForTimeout(700);
    const rets = await pagina.locator("[data-placa-faixa], [data-selo='Clientes'], .escritorio-credito").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    const cruza = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
    const batidas = rets.flatMap((a, i) => rets.slice(i + 1).filter((b) => cruza(a, b)).map((b) => JSON.stringify([a, b])));
    confere(`plaquinhas, placa da sala e crédito não se sobrepõem (${w}x${h})`, rets.length >= 4 && batidas.length === 0, `${rets.length} caixas; ${batidas.join(" ")}`);
    if (w === 390) await pagina.screenshot({ path: captura("e3-curva-abc-celular") });
    }
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });
};
