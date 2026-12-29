// Reator: a vista padrão da página Cérebro, com os seis blocos lendo o banco.
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

export const reator = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE } = cenario;
    placar.secao("Reator na página Cérebro");
    for (const [largura, altura, nome] of [
      [1440, 900, "r-reator"],
      [390, 844, "r-reator-celular"],
    ]) {
      const contexto = await navegador.newContext({ vista: "reator", viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      const blocos = pagina.locator(".reator-bloco");
      await blocos.first().waitFor();
      confere(`abre no Reator, com os seis blocos (${largura}px)`, (await blocos.count()) === 6, String(await blocos.count()));
      if (largura < 600) {
        await pagina.locator(".anel-regua").waitFor({ state: "attached" });
        // celular em pé: o anel inteiro (com o que gira por fora) cabe na largura e na altura do palco
        const caixa = await pagina.evaluate(() => {
          const p = document.querySelector(".reator-palco").getBoundingClientRect();
          // a régua fica em R + 14; o que gira por fora vai até 1,22 R
          const regua = document.querySelector(".anel-regua");
          const svg = regua.ownerSVGElement.getBoundingClientRect();
          const R = regua.r.baseVal.value - 14, cx = svg.left + regua.cx.baseVal.value, cy = svg.top + regua.cy.baseVal.value, fora = 1.22 * R;
          return { l: cx - fora, r: cx + fora, t: cy - fora, b: cy + fora, topo: p.top, fundo: p.bottom, w: innerWidth };
        });
        confere("no celular em pé o anel cabe inteiro na tela", caixa.l >= 0 && caixa.r <= caixa.w && caixa.t >= caixa.topo && caixa.b <= caixa.fundo, JSON.stringify(caixa));
      }
      confere(`o seletor mostra Reator escolhido (${largura}px)`, (await pagina.getByRole("button", { name: "Reator", pressed: true }).count()) === 1);
      const evoluze = pagina.locator('[data-bloco="Evoluze"]');
      confere(`Evoluze mostra os clientes ativos (${largura}px)`, (await evoluze.innerText()).includes("2") && (await evoluze.innerText()).includes("clientes ativos"), await evoluze.innerText());
      const caixas = await blocos.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
      const sobrepoe = caixas.some((a, i) => caixas.some((b, j) => i < j && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]));
      const dentro = caixas.every(([l, , r]) => l >= 0 && r <= largura);
      confere(`os blocos cabem na tela e não se cobrem (${largura}px)`, !sobrepoe && dentro, JSON.stringify(caixas.map((c) => c.map(Math.round))));
      await pagina.waitForTimeout(600);
      await pagina.screenshot({ path: captura(nome) });

      if (largura > 1000) {
        // o mapa do centro: passar o mouse num ponto acende as ligações e mostra os nomes
        const palco = await pagina.locator(".reator-palco").boundingBox();
        let achou = false;
        if (palco)
          for (let dy = -150; dy <= 150 && !achou; dy += 12)
            for (let dx = -150; dx <= 150 && !achou; dx += 12) {
              await pagina.mouse.move(palco.x + palco.width / 2 + dx, palco.y + palco.height / 2 + dy);
              achou = (await pagina.locator(".grafo-nome.principal").count()) > 0;
            }
        confere("passar o mouse num ponto do mapa mostra o nome e as ligações", achou && (await pagina.locator(".grafo-nome.visivel").count()) >= 2);
        await pagina.waitForTimeout(500);
        await pagina.screenshot({ path: captura(`${nome}-mapa`) });
        await pagina.mouse.move(5, 5);
      }

      await evoluze.click();
      const painel = pagina.locator(".reator-lateral.aberto");
      await painel.waitFor();
      const texto = await painel.innerText();
      confere(`painel da Evoluze: mensalidade, recebido no mês e leads (${largura}px)`, texto.includes("R$ 3.700,00") && texto.includes("R$ 1.500,00") && texto.includes("leads do mês"), texto.slice(0, 300));
      const caminho = await painel.locator("[data-caminho]").innerText();
      confere(`painel da Evoluze mostra a meta do mês e se está no caminho dos R$ 35 mil (${largura}px)`, texto.includes("meta da mensalidade no mês") && /Abaixo do caminho para R\$ 35\.000,00/.test(caminho) && caminho.includes("nov/2027"), caminho);
      confere(`painel da Evoluze tem o botão para o escritório (${largura}px)`, (await painel.getByRole("link", { name: "Abrir no escritório" }).count()) === 1);
      await pagina.waitForTimeout(400);
      await pagina.screenshot({ path: captura(`${nome}-evoluze`) });
      await pagina.keyboard.press("Escape");

      if (largura > 1000) {
        await pagina.locator('[data-bloco="Incubadora"]').click();
        await pagina.waitForTimeout(900);
        const incubadora = await pagina.locator(".reator-lateral.aberto").innerText();
        confere("Incubadora lista as frentes com status", incubadora.includes("Infoprodutos") && incubadora.includes("em teste") && incubadora.includes("Radar achou 3 ideias"), incubadora.slice(0, 300));
        confere("o painel mostra o que entra no bloco e cada chat, com sala, mesa e registros", /o que entra aqui/i.test(incubadora) && /chats e agentes \(2\)/i.test(incubadora) && incubadora.includes("mesa Infoprodutos") && incubadora.includes("1 registro"), incubadora.slice(0, 900).replace(/\n/g, " | "));
        await pagina.keyboard.press("Escape");
        await pagina.locator('[data-bloco="Pessoal"]').click();
        const pessoal = await pagina.locator(".reator-lateral.aberto").innerText();
        confere("o bloco Pessoal não mostra nada de cliente", !/Clínica|Loja Exemplo|R\$/.test(pessoal), pessoal.slice(0, 200));
        await pagina.keyboard.press("Escape");
        const direcao = await pagina.locator('[data-bloco="Direção"]').innerText();
        confere("registro com origem da Direção entra no bloco Direção, mesmo com sala de outro bloco", direcao.includes("2") && direcao.includes("registro"), direcao);

        await pagina.getByRole("button", { name: "Rede neural" }).click();
        await pagina.locator("[data-area]").first().waitFor();
        confere("Rede neural mostra a rede de sempre", (await pagina.locator(".reator").count()) === 0 && (await pagina.locator("[data-area]").count()) > 0);
        await pagina.reload();
        await pagina.locator("[data-area]").first().waitFor();
        confere("a escolha fica guardada no aparelho", (await pagina.getByRole("button", { name: "Rede neural", pressed: true }).count()) === 1);
        await pagina.getByRole("button", { name: "Buscar" }).click();
        confere("a busca abre na Rede neural", await pagina.getByRole("dialog").isVisible());
        await pagina.keyboard.press("Escape");
        // o app instalado abre em /?vista=reator: Reator mesmo com a Rede neural guardada
        await pagina.goto(BASE + "/?vista=reator");
        await blocos.first().waitFor();
        confere("o endereço do app instalado abre no Reator", (await pagina.getByRole("button", { name: "Reator", pressed: true }).count()) === 1);
        await pagina.getByRole("button", { name: "Rede neural" }).click();
        await pagina.locator("[data-area]").first().waitFor();
        confere("trocar de vista no app vale e limpa o endereço", new URL(pagina.url()).search === "", pagina.url());
        await pagina.getByRole("button", { name: "Reator" }).click();
        await blocos.first().waitFor();
        await pagina.getByRole("button", { name: "Buscar" }).click();
        confere("a busca abre no Reator", await pagina.getByRole("dialog").isVisible());
        await pagina.keyboard.press("Escape");
      }
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
  });
