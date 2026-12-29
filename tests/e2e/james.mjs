// James: a nota, as partes, o gráfico, as promessas, o histórico, o link e as instruções.
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

export const james = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco } = cenario;
    placar.secao("James");
    for (const [largura, altura, nome] of [
      // o celular primeiro: a parte larga guarda o link
      [390, 844, "j-james-celular"],
      [1440, 900, "j-james"],
    ]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, permissions: ["clipboard-read", "clipboard-write"] });
      const pagina = await contexto.newPage();
      // conta as falas pedidas ao navegador e se saíram dentro do próprio toque (exigência do celular)
      await pagina.addInitScript(() => {
        window.__falas = [];
        const original = window.speechSynthesis.speak.bind(window.speechSynthesis);
        window.speechSynthesis.speak = (u) => {
          window.__falas.push({ texto: u.text, lang: u.lang, noToque: navigator.userActivation?.isActive ?? null });
          return original(u);
        };
      });
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/james`);
      const nota = pagina.locator(".jm-nota");
      await nota.waitFor();
      const textoNota = await nota.innerText();
      confere(`o painel começa fechado: só vídeo, nota e botões (${largura}px)`, !(await pagina.locator(".jm-partes").isVisible()) && !(await pagina.locator(".jm-instrucoes").isVisible()));
      await pagina.waitForTimeout(400);
      await pagina.screenshot({ path: captura(`${nome}-fechado`) });
      await pagina.getByRole("button", { name: "Ouvir o James" }).click();
      const falas = await pagina.evaluate(() => window.__falas);
      confere(`Ouvir o James pede a fala na hora do toque, em pt-BR (${largura}px)`, falas.length >= 1 && falas.every((f) => f.lang.toLowerCase().startsWith("pt")) && falas[0].noToque !== false, JSON.stringify(falas).slice(0, 200));
      await pagina.getByText("Abrir painel").click();
      await pagina.getByText("Configurar James", { exact: true }).click();
      confere(`nota atual com a seta de quanto subiu (${largura}px)`, textoNota.includes("55") && textoNota.includes("+7"), textoNota.replace(/\n/g, " "));
      const partes = await pagina.locator(".jm-partes li").count();
      confere(`as 5 partes em barras, com o retrato anterior (${largura}px)`, partes === 5 && (await pagina.locator('.jm-barra[data-serie="anterior"]').count()) === 5);
      confere(`o gráfico da nota tem os dois retratos (${largura}px)`, (await pagina.locator(".jm-ponto").count()) === 2);
      const texto = await pagina.locator(".jm-texto").innerText();
      confere(`resumo, previsão e pergunta da semana (${largura}px)`, texto.includes("Caixa subiu") && texto.includes("No ritmo atual") && texto.includes("O que você corta"));
      const promessas = await pagina.locator(".jm-promessas li").allInnerTexts();
      confere(`só as promessas abertas, com prazo (${largura}px)`, promessas.length === 2 && promessas.some((p) => /até|venceu/.test(p)) && !promessas.join().includes("Já cumprida"), promessas.join(" | "));
      confere(`sem link ainda, a tela pede para colar (${largura}px)`, (await pagina.getByText(/Cole o link do projeto James/).count()) === 1);
      // com um vídeo de verdade (JAMES_VIDEO) ele toca; com o falso, que não abre, aparece o J no lugar
      if (process.env.JAMES_VIDEO) confere(`o vídeo fica no topo, sem som e em loop (${largura}px)`, await pagina.locator("video.jm-video").evaluate((v) => v.muted && v.loop && v.autoplay));
      else {
        await pagina.locator("[data-sem-video]").waitFor();
        confere(`sem vídeo que abra, o palco mostra o J e diz o que falta (${largura}px)`, (await pagina.locator("[data-sem-video]").innerText()).includes("james.mp4"));
      }
      await pagina.screenshot({ path: captura(nome), fullPage: largura > 1000 });
      if (largura > 1000) {
        await pagina.locator(".jm-historico button").last().click();
        confere("tocar num retrato do histórico mostra aquele retrato", (await pagina.locator(".jm-nota").innerText()).includes("48"));
        await pagina.getByRole("button", { name: "Copiar instruções" }).click();
        const copiado = await pagina.evaluate(() => navigator.clipboard.readText());
        confere("Copiar instruções copia o texto do James, com o projeto do banco", copiado.startsWith("Você é o James") && copiado.includes("cerebro_james_promessas") && !copiado.includes("{{PROJETO}}"), copiado.slice(0, 120));
        await pagina.getByLabel("Link do projeto James no Claude").fill("https://claude.ai/project/exemplo");
        await pagina.getByRole("button", { name: "Guardar link" }).click();
        await pagina.getByRole("link", { name: /Falar com o James/ }).waitFor();
        const gravou = banco.escritas().at(-1);
        confere("guardar o link grava só em cerebro_james_config", gravou?.tabela === "cerebro_james_config" && gravou.metodo === "POST" && gravou.corpo?.link_conversa === "https://claude.ai/project/exemplo", JSON.stringify(gravou));
        confere("o botão Falar com o James abre o link", (await pagina.getByRole("link", { name: /Falar com o James/ }).getAttribute("href")) === "https://claude.ai/project/exemplo");
        // Nova leitura: copia o pedido e abre a conversa do James (sem API, sem custo)
        const nova = pagina.locator("[data-nova-leitura]");
        confere("há o botão Nova leitura, que abre a conversa do James", (await nova.getAttribute("href")) === "https://claude.ai/project/exemplo" && (await nova.getAttribute("target")) === "_blank");
        const aba = contexto.waitForEvent("page");
        await nova.click();
        await (await aba).close();
        await pagina.locator("[data-aviso-leitura]").waitFor();
        const pedido = await pagina.evaluate(() => navigator.clipboard.readText());
        confere("Nova leitura copia o pedido e diz o que fazer", pedido.startsWith("James, faça uma nova leitura agora") && /cole \(Ctrl\+V\) e envie/.test(await pagina.locator("[data-aviso-leitura]").innerText()), pedido.slice(0, 60));
      }
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
  });
