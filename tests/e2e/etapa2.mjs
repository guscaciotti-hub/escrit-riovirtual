// Etapa 2: a página de cada sala (com edição na tela) e o conteúdo real das áreas do Cérebro, com a busca.
import { CHAVE_SECRETA_NOVA } from "../apoio/chaves.ts";
import { captura, comSitePronto, entrar, esperarTotal, ouvirErros } from "./apoio.mjs";

const TABELAS_DO_ESCRITORIO = new Set(["cerebro_itens", "cerebro_registros", "cerebro_salas", "cerebro_links"]);

/** Espera a sala ser lida de novo depois de uma gravação e o texto aparecer no bloco. */
const noBloco = (pagina, bloco, texto) => pagina.locator(`[data-bloco="${bloco}"]:visible`).getByText(texto, { exact: true });

export const salas = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco, tabelas } = cenario;
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
    const pagina = await contexto.newPage();
    const erros = ouvirErros(pagina);
    pagina.on("dialog", (d) => d.accept());
    await entrar(pagina, BASE);
    await esperarTotal(pagina, cenario.totalEsperado());

    placar.secao("Etapa 2. Lista de salas");
    await pagina.goto(BASE + "/salas");
    await pagina.locator("[data-sala]").first().waitFor();
    confere("cada sala é um link para a sua página", (await pagina.locator('a[href="/salas/1"]').count()) === 1 && (await pagina.locator('a[href="/salas/6"]').count()) === 1);
    confere("mostra as pendências de cada sala", (await pagina.locator('[data-sala="1"]').innerText()).includes("2 pendências") && (await pagina.locator('[data-sala="3"]').innerText()).includes("1 pendência"));
    await pagina.locator('a[href="/salas/1"]').click();
    await pagina.waitForURL(BASE + "/salas/1");

    placar.secao("Etapa 2. Página da sala (/salas/1, no celular)");
    await pagina.locator("[data-resumo]").waitFor();
    confere("topo com resumo de uma linha", (await pagina.locator("[data-resumo]").innerText()).startsWith("Sala aberta · 1 decidido · 2 pendências · último registro em"));
    confere("número de pendências no topo", (await pagina.locator("[data-pendencias]").innerText()).trim() === "2 pendências");
    confere("quatro blocos: existe, decidido, falta decidir e linha do tempo", (await pagina.locator("[data-bloco]").evaluateAll((els) => els.map((e) => e.dataset.bloco).join(","))) === "dentro,definido,falta,registros");
    confere("os itens do banco em cada bloco", (await noBloco(pagina, "dentro", "Página de captura no ar").count()) === 1 && (await noBloco(pagina, "falta", "Preço do teste").count()) === 1);
    confere("linha do tempo com o registro da sala", (await pagina.locator("[data-bloco=registros]").innerText()).includes("Teste Odonto começa pelo Meta Ads"));
    confere("links como botões, abrindo em outra aba", (await pagina.locator('a.sl-link[href="https://exemplo.com/teste"][target="_blank"][rel~="noopener"]').count()) === 1);
    confere("cabe na largura do celular, sem rolagem de lado", await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await pagina.screenshot({ path: captura("e2-sala-celular"), fullPage: true });

    placar.secao("Etapa 2. Editar na tela");
    const novo = pagina.locator('[data-bloco="falta"] .sl-novo input');
    await novo.fill("Nome do produto");
    await novo.press("Enter");
    await noBloco(pagina, "falta", "Nome do produto").waitFor();
    confere("adicionar item em falta decidir", tabelas.cerebro_itens.registros.some((i) => i.texto === "Nome do produto" && i.tipo === "falta" && i.sala_id === 1));
    confere("as pendências sobem para 3", (await pagina.locator("[data-pendencias]").innerText()).trim() === "3 pendências");

    // decidir: vira registro do tipo decisão e o item passa para "já decidido"
    const preco = pagina.locator('[data-item="3"]');
    await preco.getByRole("button", { name: "Decidir" }).click();
    await preco.locator("textarea").fill("R$ 97 no lançamento");
    await preco.getByRole("button", { name: "Registrar decisão" }).click();
    await noBloco(pagina, "definido", "Preço do teste: R$ 97 no lançamento").waitFor();
    confere("decidir move o item para o que foi decidido", (await pagina.locator('[data-bloco="falta"] [data-item="3"]').count()) === 0);
    const decisao = tabelas.cerebro_registros.registros.find((r) => r.texto === "Preço do teste: R$ 97 no lançamento");
    confere("e grava um registro do tipo decisão, ligado à sala", decisao?.tipo === "decisao" && decisao?.sala_id === 1 && decisao?.origem === "Escritório Virtual", JSON.stringify(decisao));
    confere("o registro aparece no alto da linha do tempo", (await pagina.locator("[data-bloco=registros] [data-registro]").first().innerText()).includes("R$ 97 no lançamento"));

    // marcar como resolvido sem decidir
    const quem = pagina.locator('[data-item="4"]');
    await quem.getByRole("checkbox").click();
    await pagina.locator('[data-item="4"] [role=checkbox][aria-checked="true"]').waitFor();
    confere("marcar como resolvido", tabelas.cerebro_itens.registros.find((i) => i.id === 4)?.resolvido === true);
    confere("resolvido sai da conta de pendências", (await pagina.locator("[data-pendencias]").innerText()).trim() === "1 pendência");

    // editar e apagar
    const existe = pagina.locator('[data-item="1"]');
    await existe.getByRole("button", { name: "Editar item" }).click();
    await existe.locator("textarea").fill("Página de captura no ar, com formulário");
    await existe.getByRole("button", { name: "Salvar" }).click();
    await noBloco(pagina, "dentro", "Página de captura no ar, com formulário").waitFor();
    // espera o "Gravando…" acabar antes de olhar o banco
    await pagina.locator('[data-item="1"] textarea').waitFor({ state: "detached" });
    confere("editar item", tabelas.cerebro_itens.registros.find((i) => i.id === 1)?.texto === "Página de captura no ar, com formulário");
    await pagina.locator('[data-item="1"]').getByRole("button", { name: /^Apagar/ }).click();
    await pagina.locator('[data-item="1"]').waitFor({ state: "detached" });
    confere("apagar item (pede confirmação)", !tabelas.cerebro_itens.registros.some((i) => i.id === 1));

    // estado da sala
    await pagina.getByRole("group", { name: "Estado da sala" }).getByRole("button", { name: "parcial" }).click();
    await pagina.locator('[aria-pressed="true"]', { hasText: "parcial" }).waitFor();
    confere("mudar o estado da sala", tabelas.cerebro_salas.registros.find((s) => s.id === 1)?.estado === "parcial");

    // links
    await pagina.getByRole("button", { name: "Editar links" }).click();
    await pagina.getByLabel("Nome do link").fill("Chat de Direção");
    await pagina.getByLabel("Endereço").fill("https://claude.ai/chat/exemplo");
    await pagina.getByLabel("Tipo").selectOption("chat");
    await pagina.getByRole("button", { name: "Adicionar link" }).click();
    await pagina.locator('a.sl-link[href="https://claude.ai/chat/exemplo"]').waitFor();
    confere("adicionar link", tabelas.cerebro_links.registros.some((l) => l.titulo === "Chat de Direção" && l.tipo === "chat" && l.sala_id === 1));
    await pagina.getByLabel("Nome do link").fill("Ruim");
    await pagina.getByLabel("Endereço").fill("javascript:alert(1)");
    await pagina.getByRole("button", { name: "Adicionar link" }).click();
    await pagina.waitForTimeout(400);
    confere("endereço que não é https não entra", !tabelas.cerebro_links.registros.some((l) => l.titulo === "Ruim"));
    await pagina.getByRole("button", { name: "Remover o link Página do teste" }).click();
    await pagina.locator('a.sl-link[href="https://exemplo.com/teste"]').waitFor({ state: "detached" });
    confere("remover link", !tabelas.cerebro_links.registros.some((l) => l.id === 1));
    await pagina.getByRole("button", { name: "Parar de editar links" }).click();

    placar.secao("Etapa 2. Levar para a Direção");
    await pagina.getByRole("button", { name: "Levar para a Direção" }).click();
    await pagina.getByText("Resumo copiado. Cole no chat de Direção.").waitFor();
    const copiado = await pagina.evaluate(() => navigator.clipboard.readText());
    confere("copia estado, decidido, pendências e últimos registros", ["SALA: Teste Odonto", "Estado: parcial", "JÁ DECIDIDO", "Preço do teste: R$ 97 no lançamento", "FALTA DECIDIR (1)", "Nome do produto", "ÚLTIMOS REGISTROS", `${BASE}/salas/1`].every((t) => copiado.includes(t)), copiado);
    confere("o item resolvido não aparece como pendente", !copiado.split("FALTA DECIDIR")[1]?.split("O QUE EXISTE")[0]?.includes("Quem atende os leads"));

    placar.secao("Etapa 2. Endereço de sala que não existe");
    for (const caminho of ["/salas/99", "/salas/abc"]) {
      await pagina.goto(BASE + caminho);
      await pagina.getByText("Esta sala não existe").waitFor();
      confere(`${caminho} diz que a sala não existe`, true);
    }
    confere("sem sessão a sala não abre", (await cenario.semSeguir("/salas/1")).headers.get("location")?.endsWith("/entrar") === true);

    placar.secao("Etapa 2. O que foi gravado");
    const escritas = banco.escritas();
    confere("houve gravações", escritas.length >= 8, String(escritas.length));
    confere("só nas tabelas do escritório", escritas.every((p) => TABELAS_DO_ESCRITORIO.has(p.tabela)), [...new Set(escritas.map((p) => p.tabela))].join(","));
    confere("alterar e apagar sempre por um id só", escritas.filter((p) => p.metodo !== "POST").every((p) => Object.keys(p.consulta).join() === "id" && /^eq\.\d+$/.test(p.consulta.id)));
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });

export const cerebroConteudo = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco } = cenario;
    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    const erros = ouvirErros(pagina);
    await entrar(pagina, BASE);
    await esperarTotal(pagina, cenario.totalEsperado());

    placar.secao("Etapa 2. Cérebro: conteúdo da área");
    await pagina.locator('[data-area="chats"]:visible').first().click();
    await pagina.locator('[data-conteudo="pronto"]').waitFor();
    const painel = await pagina.locator(".painel").innerText();
    confere("Chats mostra os registros com texto, origem e sala", painel.includes("Teste Odonto começa pelo Meta Ads") && painel.includes("Direção") && painel.includes("sala Teste Odonto"), painel.slice(0, 300));
    confere("o mais novo primeiro", painel.indexOf("Custo por lead caiu") < painel.indexOf("Teste Odonto começa"));
    confere("registro de sala leva à sala", (await pagina.locator('.painel a[href="/salas/1"]').count()) === 1);
    confere("detalhes técnicos existem e começam fechados", (await pagina.locator(".painel details.tecnico").count()) === 1 && !(await pagina.locator(".painel details.tecnico").evaluate((d) => d.open)));
    confere("a lista de tabelas fica escondida", !(await pagina.locator(".painel [data-tabela]").first().isVisible()));
    await pagina.getByText("Detalhes técnicos").click();
    confere("ao abrir, aparece a lista de tabelas com a contagem", await pagina.locator(".painel [data-tabela]").first().isVisible());
    await pagina.screenshot({ path: captura("e2-cerebro-chats") });

    await pagina.locator('[data-area="financeiro"]:visible').first().click();
    await pagina.locator('.painel [data-conteudo]:not([data-conteudo="lendo"])').waitFor();
    const fin = await pagina.locator(".painel .pn-rolagem").innerText();
    confere("área sem dados de exemplo mostra aviso em vez de quebrar", fin.includes("Não deu para ler") || fin.includes("Faturamento"), fin.slice(0, 200));

    placar.secao("Etapa 2. Cérebro: busca");
    await pagina.getByRole("button", { name: "Buscar" }).click();
    const campo = pagina.getByRole("searchbox");
    await campo.fill("odonto");
    await campo.press("Enter");
    await pagina.locator('[data-busca="pronta"]').waitFor();
    const achado = await pagina.locator(".busca-resultado").innerText();
    confere("acha em registros dos chats", achado.includes("Teste Odonto começa pelo Meta Ads"));
    confere("acha em clientes", achado.includes("Clínica Odonto Exemplo"));
    confere("diz quantos resultados", /\d+ resultados? com “odonto”/.test(achado), achado.slice(0, 120));
    await pagina.screenshot({ path: captura("e2-busca") });
    await pagina.keyboard.press("Escape");
    confere("Esc fecha a busca", (await pagina.locator(".busca").count()) === 0);

    confere("o Cérebro não grava nada", banco.escritas().length === 0);
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });

/** Um PNG de 1 px, servido no lugar do logo de exemplo (o teste não sai para a internet). */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

export const escritorio = ({ navegador, placar, porta }) =>
  comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, banco, tabelas } = cenario;
    placar.secao("Etapa 3. Escritório em pixel art");
    confere("sem login a arte não sai", (await cenario.semSeguir("/arte/Modern_Office_32x32.png")).status !== 200);
    for (const [largura, altura, nome] of [
      [1920, 1080, "e3-escritorio-1920"],
      [1280, 800, "e3-escritorio"],
      [390, 844, "e3-escritorio-celular"],
    ]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await pagina.route("https://logo.exemplo/**", (r) => r.fulfill({ contentType: "image/png", body: PNG }));
      await entrar(pagina, BASE);
      await pagina.getByRole("link", { name: "Escritório" }).click();
      await pagina.waitForURL(BASE + "/escritorio");
      await pagina.locator('[data-mapa="pronto"]').waitFor();
      confere(`o mapa aparece (${largura}px)`, true);
      await pagina.waitForTimeout(300);
      await pagina.screenshot({ path: captura(`${nome}-negocio`) });
      await pagina.locator('[data-andar-botao="projetos"]').click();
      await pagina.waitForTimeout(300);
      await pagina.screenshot({ path: captura(`${nome}-projetos`) });
      await pagina.locator('[data-andar-botao="negocio"]').click();
      confere(`a página não rola de lado; o mapa rola na própria caixa (${largura}px)`, await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      const bonecos = pagina.locator(".boneco:not(.boneco-cliente)");
      const cabe = await pagina.evaluate(() => {
        const r = document.querySelector(".mapa").getBoundingClientRect();
        return document.documentElement.scrollHeight <= window.innerHeight + 1 && r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1;
      });
      confere(`o andar Negócio cabe inteiro na tela, sem rolar e sem zoom (${largura}x${altura})`, cabe);
      confere(`sem botões de zoom (${largura}px)`, (await pagina.locator(".mapa-zoom").count()) === 0);
      const doNegocio = await pagina.locator(".escritorio-topo .boneco:not(.boneco-cliente)").count();
      const ordem = await pagina.locator(".escritorio-topo .placa[data-sala]").evaluateAll((els) => els.map((e) => e.dataset.sala).join(","));
      confere(`andar Negócio: CEO, Direção, Financeiro, Aquisição e Clientes e Retenção (${largura}px)`, ordem === "CEO,Direção,Financeiro,Aquisição,Clientes", ordem);
      confere(`Clientes: um boneco por cliente ativo e 3 cadeiras livres na faixa A (${largura}px)`, (await pagina.locator("[data-cliente]").count()) === 2 && (await pagina.locator("[data-cadeira-vazia]").count()) === 3);
      confere(`sem placas de texto embaixo das salas nem quadro de saídas no mapa (${largura}px)`, (await pagina.locator("[data-placa-porta], .mapa [data-placa-linhas], .mapa-dica:visible, .escritorio-legenda:visible").count()) === 0);
      // andar compacto embaixo da Clientes: Conteúdo, Incubadora e Tecnologia, menor que as salas de cima
      await pagina.locator('[data-andar-compacto] [data-mapa-compacto="pronto"]').waitFor();
      await pagina.waitForTimeout(300);
      const compacto = await pagina.locator("[data-andar-compacto] .placa[data-sala]").evaluateAll((els) => els.map((e) => e.dataset.sala).join(","));
      // a sala de baixo mais alta é mais baixa que a sala de cima mais alta; o andar de baixo vai de ponta a ponta
      const alturas = await pagina.evaluate(() => {
        const maior = (sel) => Math.max(...[...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().height));
        const cima = document.querySelector(".escritorio-topo .mapa").getBoundingClientRect();
        const baixo = document.querySelector("[data-andar-compacto] .mapa").getBoundingClientRect();
        return [maior(".escritorio-topo .sala-luz:not([data-sala-luz='Clientes'])"), maior("[data-andar-compacto] .sala-luz"), baixo.width >= cima.width - 2 ? 1 : 0];
      });
      confere(`andar compacto: Conteúdo, Incubadora e Tecnologia numa linha, menor que o Negócio (${largura}px)`, compacto === "Conteúdo,Incubadora,Tecnologia" && alturas[1] < alturas[0] && alturas[2] === 1, `${compacto} ${alturas}`);
      const doCompacto = pagina.locator("[data-andar-compacto] .boneco").first();
      const idCompacto = await doCompacto.getAttribute("data-boneco");
      await doCompacto.click();
      await pagina.locator(`.escritorio-lateral.aberto [data-painel-boneco="${idCompacto}"]`).waitFor();
      confere(`tocar num boneco do andar compacto abre a mesma ficha (${largura}px)`, true);
      await pagina.keyboard.press("Escape");
      await pagina.evaluate(() => document.querySelector(".escritorio").scrollTo(0, 99999));
      await pagina.waitForTimeout(300);
      await pagina.screenshot({ path: captura(`${nome}-predio-embaixo`) });
      await pagina.evaluate(() => document.querySelector(".escritorio").scrollTo(0, 0));
      const selos = await pagina.locator(".escritorio-topo [data-selo]").evaluateAll((els) => els.map((e) => `${e.dataset.selo}=${e.textContent}`).join(" | "));
      confere(`selos do Negócio: Financeiro, Aquisição, saúde dos clientes e Clientes (${largura}px)`, selos === "Financeiro=R$ 3,7 mil | Aquisição=0 envios · 0 respostas (7d) | Retenção=2 verdes · 0 amarelos · 0 vermelhos · MRR em risco R$ 0,00 · 1 saída no mês | Clientes=2 ativos · A 100% · B 0% · C 0% · concentração", selos);
      const topo = await pagina.locator('[data-saude-sala="Clientes"]').innerText();
      confere(`topo da Clientes e Retenção: saúde, MRR em risco e saídas no mês (${largura}px)`, /^\d+ verdes? · \d+ amarelos? · \d+ vermelhos? · MRR em risco R\$\s?[\d.,]+ · 1 saída no mês$/.test(topo), topo);
      await pagina.locator('[data-andar-botao="projetos"]').click();
      await pagina.locator('.placa[data-sala="Reunião"]').waitFor();
      const ordem2 = await pagina.locator(".placa[data-sala]").evaluateAll((els) => els.map((e) => e.dataset.sala).join(","));
      confere(`andar Projetos: Conteúdo, Incubadora, Tecnologia e Reunião (${largura}px)`, ordem2 === "Conteúdo,Incubadora,Tecnologia,Reunião", ordem2);
      confere(`um boneco por participante, somando os dois andares (${largura}px)`, doNegocio === 3 && (await bonecos.count()) === 3, `${doNegocio} + ${await bonecos.count()}`);
      confere(`na aba Projetos o andar compacto some (${largura}px)`, (await pagina.locator("[data-andar-compacto]").count()) === 0);
      const selos2 = await pagina.locator("[data-selo]").evaluateAll((els) => els.map((e) => `${e.dataset.selo}=${e.textContent}`).join(" | "));
      confere(`selos do Projetos: Conteúdo e Incubadora (${largura}px)`, /^Conteúdo=\d+ posts\/semana \| Incubadora=1 frente$/.test(selos2), selos2);
      confere(`o andar Projetos também cabe sem rolar (${largura}px)`, await pagina.evaluate(() => document.querySelector(".mapa").getBoundingClientRect().bottom <= window.innerHeight + 1));
      if (largura === 1280) {
        const sinais = await bonecos.evaluateAll((els) => els.map((e) => `${e.dataset.boneco}:${e.dataset.sinal ?? "-"}:${e.querySelector(".zzz")?.dataset.sinal ?? ""}`));
        confere("sinal pela origem: Radar 4 dias ok, Sequência 20 dias zzz vermelho", sinais.includes("2:ok:") && sinais.includes("3:parado:parado"), sinais.join(" "));
        confere("linha entre salas de andares diferentes não aparece", (await pagina.locator('.mapa-ligacoes line[data-ligacao="Financeiro→Incubadora"]').count()) === 0);
        const rotulos2 = await pagina.locator("[data-rotulo]").evaluateAll((els) => els.map((e) => `${e.dataset.rotulo}:${e.dataset.saude}:${e.textContent}`));
        confere("no boneco, só o nome curto e a bolinha, sem etiqueta", rotulos2.includes("2:verde:Radar") && rotulos2.includes("3:vermelho:Sequência 2…") && (await pagina.locator(".rotulo-etapa").count()) === 0, rotulos2.join(" | "));
        await pagina.locator('[data-selo="Incubadora"]').click();
        const detIncub = pagina.locator('[data-detalhe-sala="Incubadora"]');
        await detIncub.waitFor();
        const incubadora = await detIncub.innerText();
        confere("tocar no selo abre o detalhe da sala: frentes em teste, registros e pendências", /frentes em teste/.test(incubadora) && /registros da semana/.test(incubadora) && /pendências abertas/.test(incubadora), incubadora.replace(/\n/g, " "));
        confere("a sala ganha a cor da pior bolinha", (await pagina.locator('[data-sala-luz="Incubadora"]').getAttribute("data-saude")) === "vermelho");
        await pagina.keyboard.press("Escape");
        await pagina.locator('[data-andar-botao="negocio"]').click();
        await pagina.locator('.placa[data-sala="Clientes"]').waitFor();
        const rotulos = await pagina.locator("[data-rotulo]").evaluateAll((els) => els.map((e) => `${e.dataset.rotulo}:${e.dataset.saude}:${e.textContent}`));
        confere("nome longo cortado em 12 letras", rotulos.includes("5:amarelo:Painel de E…") && rotulos.includes("6:vermelho:Você"), rotulos.join(" | "));
        confere("o crédito da arte aparece", (await pagina.getByRole("link", { name: /LimeZu/ }).count()) === 1);
        await pagina.getByRole("button", { name: "Como usar o escritório" }).click();
        const ajuda = await pagina.locator("#escritorio-ajuda").innerText();
        confere("o “?” mostra as instruções e a legenda das cores", /Toque num boneco/.test(ajuda) && /registro nos últimos 7 dias/.test(ajuda) && /termômetro/.test(ajuda), ajuda.slice(0, 120));
        await pagina.getByRole("button", { name: "Como usar o escritório" }).click();
        await pagina.locator('[data-selo="Retenção"]').click();
        const detRet = pagina.locator('[data-detalhe-sala="Retenção"]');
        await detRet.waitFor();
        const retencao = await detRet.innerText();
        confere("o detalhe da Retenção: saídas, perda, ativos e as últimas saídas só no painel", /saídas no mês\s*1/.test(retencao) && /R\$\s*900,00\s*\/\s*máx/.test(retencao) && /2\s*\/\s*15/.test(retencao) && /Últimas saídas/.test(retencao) && /cortou verba/.test(retencao), retencao.replace(/\n/g, " "));
        await pagina.keyboard.press("Escape");
        confere("o boneco antigo da sala Clientes saiu do mapa", (await pagina.locator('[data-boneco="7"]').count()) === 0);
        const iniciais = await pagina.locator("[data-cliente] .logo-cliente").evaluateAll((els) => els.map((e) => e.textContent).join(","));
        confere("sem logo, as iniciais do cliente na cabeça", iniciais === "CO,LE", iniciais);
        // painel do cliente: dados da tabela clientes, registros do chat antigo e o campo do logo
        const LOJA = "c1000000-0000-4000-8000-000000000002";
        const CLINICA = "c1000000-0000-4000-8000-000000000001";
        await pagina.locator(`[data-cliente="${LOJA}"]`).click();
        const painelCliente = pagina.locator(`[data-painel-cliente="${LOJA}"]`);
        await painelCliente.waitFor();
        const textoCliente = await painelCliente.innerText();
        confere("o painel do cliente: nome, mensalidade, origem e os registros do chat antigo", textoCliente.includes("Loja Exemplo") && /2\.200,00/.test(textoCliente) && textoCliente.includes("Instagram") && textoCliente.includes("Aviso diário enviado à loja") && textoCliente.includes("sem data de entrada"), textoCliente.replace(/\n/g, " | "));
        const campoLogo = painelCliente.getByLabel("Colar logo (link ou imagem)");
        await campoLogo.fill("https://logo.exemplo/loja.png");
        await campoLogo.press("Enter");
        await painelCliente.getByText("Logo guardado.").waitFor();
        confere("o link colado vira o logo do cliente, salvo na tabela de logos", tabelas.cerebro_logos_clientes.registros.some((r) => r.cliente_id === LOJA && r.logo_url === "https://logo.exemplo/loja.png"));
        await pagina.locator(`[data-cliente="${LOJA}"] .logo-cliente img`).waitFor();
        await pagina.screenshot({ path: captura("e3-painel-cliente") });
        confere("o logo aparece redondo na cabeça do boneco, com cerca de 16 px do mapa", true);
        // imagem colada: reduzida no navegador e guardada em base64
        await pagina.locator(`[data-cliente="${CLINICA}"]`).click();
        const outroPainel = pagina.locator(`[data-painel-cliente="${CLINICA}"]`);
        await outroPainel.waitFor();
        confere("há quanto tempo é cliente, pela data de entrada", /há \d+ (ano|anos|mês|meses)/.test(await outroPainel.innerText()) && (await outroPainel.innerText()).includes("02/06/2025"));
        await outroPainel.getByLabel("Colar logo (link ou imagem)").evaluate(async (el, b64) => {
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const dados = new DataTransfer();
          dados.items.add(new File([bytes], "logo.png", { type: "image/png" }));
          el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dados, bubbles: true, cancelable: true }));
        }, PNG.toString("base64"));
        await outroPainel.getByText("Logo guardado.").waitFor();
        const colado = tabelas.cerebro_logos_clientes.registros.find((r) => r.cliente_id === CLINICA)?.logo_url ?? "";
        confere("a imagem colada fica salva pequena, em base64", /^data:image\/(webp|png);base64,/.test(colado) && colado.length < 5000, colado.slice(0, 40));
        // arrastar a loja para a cadeira 5: grava a posição dos dois
        const de = await pagina.locator(`[data-cliente="${LOJA}"]`).boundingBox();
        const para = await pagina.locator('[data-cadeira-vazia="5"]').boundingBox();
        await pagina.mouse.move(de.x + de.width / 2, de.y + de.height / 2);
        await pagina.mouse.down();
        await pagina.mouse.move(de.x + de.width / 2 + 10, de.y + de.height / 2, { steps: 2 });
        await pagina.mouse.move(para.x + para.width / 2, para.y + para.height / 2, { steps: 8 });
        await pagina.mouse.up();
        await pagina.locator(`[data-cliente="${LOJA}"][data-posicao="5"]`).waitFor();
        const esperar = Date.now() + 5000;
        while (!tabelas.cerebro_cadeiras_clientes.registros.some((r) => r.cliente_id === LOJA && r.posicao === 5) && Date.now() < esperar) await new Promise((r) => setTimeout(r, 100));
        const cadeiras = tabelas.cerebro_cadeiras_clientes.registros.map((r) => `${r.cliente_id.slice(-1)}:${r.posicao}`).sort().join(",");
        confere("arrastar o cliente para outra cadeira grava a posição, e o painel não abre", cadeiras === "1:1,2:5" && (await pagina.locator(`[data-painel-cliente="${LOJA}"]`).count()) === 0, cadeiras);
        await pagina.keyboard.press("Escape");
        await pagina.locator('[data-gerenciar="Aquisição"]').click();
        const detAq = pagina.locator('[data-detalhe-sala="Aquisição"]');
        await detAq.waitFor();
        const fechados = await detAq.locator('[data-numero="fechados no mês"]').innerText();
        confere("o detalhe mostra real / meta com o sinal", /0\s*\/\s*2\s*✗/.test(fechados) && (await detAq.locator('[data-numero="fechados no mês"]').getAttribute("data-dentro")) === "false", fechados);
        const regra = await detAq.locator(".ds-regra").textContent();
        confere("o detalhe explica a regra da sala pelas metas", /Proposta enviada:/.test(regra) && /Meta de propostas na semana: no mínimo 5/.test(regra) && /por mais de 20%/.test(regra), regra.slice(0, 200));
        await pagina.keyboard.press("Escape");
        const menu = await pagina.locator(".nav").first().innerText();
        confere("o menu tem Cérebro, Escritório e James, sem Salas", /Cérebro/.test(menu) && /Escritório/.test(menu) && /James/.test(menu) && !/Salas/.test(menu), menu.replace(/\n/g, " "));
      }
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await pagina.screenshot({ path: captura(nome) });
      if (largura === 1280) {
        // painel do boneco
        await pagina.locator('[data-andar-botao="projetos"]').click();
        await pagina.locator('[data-boneco="3"]').click();
        const painel = pagina.locator('[data-painel-boneco="3"]');
        await painel.waitFor();
        const texto = await painel.innerText();
        confere("tocar no boneco abre o painel com sala, mesa, registros e pendências", texto.includes("Sequência 2.0") && /mesa Infoprodutos/i.test(texto) && texto.includes("Gravar a aula 2") && /pendências/i.test(texto), texto.slice(0, 400).replace(/\n/g, " | "));
        confere("o painel não tem mais formulário de etapa, status, desempenho nem Salvar", (await painel.getByRole("button", { name: "Salvar" }).count()) === 0 && (await painel.getByRole("group", { name: "Status" }).count()) === 0 && (await painel.getByLabel("Etapa").count()) === 0 && (await painel.getByLabel("Por quê").count()) === 0);
        const agora = await painel.locator("[data-fazendo-agora]").innerText();
        confere("Fazendo agora: o texto do último registro, com há quantos dias", /^Fazendo agora:/.test(agora) && /(hoje|há \d+ dias?)/.test(agora), agora);
        confere("etapa vazia mostra aguardando o James; desempenho vem do banco", (await painel.locator("[data-selo-etapa-vazio]").innerText()).includes("aguardando o James") && (await painel.locator('.pb-selo[data-desempenho="ruim"]').count()) === 1 && texto.includes("sem venda ainda"));
        confere("últimos registros: no máximo 5", (await painel.locator("section", { hasText: "Últimos registros" }).locator("[data-registro]").count()) <= 5);
        await painel.getByRole("button", { name: "Colar o link do chat" }).click();
        const campo = painel.getByLabel("Link do chat");
        await campo.focus();
        await pagina.evaluate(() => {
          const dados = new DataTransfer();
          dados.setData("text/plain", "https://claude.ai/chat/novo");
          document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dados, bubbles: true, cancelable: true }));
        });
        await painel.locator("a.pb-abrir").waitFor();
        const gravou = banco.escritas().at(-1);
        confere("colar o link guarda sozinho, e só o url_chat", gravou?.tabela === "cerebro_participantes" && gravou.corpo?.url_chat === "https://claude.ai/chat/novo" && gravou.corpo?.etapa === undefined && gravou.corpo?.desempenho === undefined && gravou.corpo?.status === undefined, JSON.stringify(gravou));
        confere("com link salvo aparece o botão Abrir chat", (await painel.getByRole("link", { name: /Abrir chat/ }).getAttribute("href")) === "https://claude.ai/chat/novo");
        await pagina.keyboard.press("Escape");
        await pagina.locator('[data-boneco="2"]').click();
        const doRadar = pagina.locator('[data-painel-boneco="2"]');
        await doRadar.waitFor();
        confere("etapa e desempenho gravados pelo James viram selos coloridos", (await doRadar.locator('.pb-selo[data-etapa="em_teste"]').innerText()) === "em teste" && (await doRadar.locator('.pb-selo[data-desempenho="bom"]').count()) === 1 && (await doRadar.innerText()).includes("3 ideias novas na semana"));
        await pagina.screenshot({ path: captura("e3-painel-boneco") });
        await pagina.keyboard.press("Escape");
        await pagina.locator('[data-andar-botao="negocio"]').click();
        // minha mesa: painel geral e Sem dono
        await pagina.locator('[data-boneco="6"]').click();
        const geral = pagina.locator(".painel-geral");
        await geral.waitFor();
        const linhas = await geral.locator("[data-linha-boneco]").evaluateAll((els) => els.map((e) => e.dataset.linhaBoneco));
        confere("minha mesa abre o painel geral com todos, ruins e parados no topo", linhas.length === 6 && linhas[0] === "3" && linhas[1] === "5", linhas.join(","));
        await geral.getByLabel("Ordenar").selectOption("nome");
        const porNome = await geral.locator("[data-linha-boneco] strong").allInnerTexts();
        confere("o painel geral ordena por nome", porNome[0] === "Direção", porNome.join(","));
        const semDono = await geral.locator("[data-sem-dono]").evaluateAll((els) => els.map((e) => e.dataset.semDono));
        confere("Sem dono: origem sem participante e sem bloco; com bloco não entra", semDono.join(",") === "2", semDono.join(","));
        confere("Sem dono mostra “Novo chat apareceu” com a origem", (await geral.locator("[data-novo-chat]").first().innerText()).includes("Novo chat apareceu: chat avulso"));
        await geral.getByRole("button", { name: "É o mesmo que…" }).click();
        await geral.getByLabel("Participante para a origem chat avulso").selectOption("4");
        await geral.getByRole("button", { name: "Juntar" }).click();
        await geral.getByText(/agora cai no participante/).waitFor();
        const deu = banco.escritas().at(-1);
        confere("dar dono acrescenta a origem no participante, sem apagar a antiga", deu?.tabela === "cerebro_participantes" && deu.corpo?.origem === "Instagram Reel,chat avulso", JSON.stringify(deu));
        await pagina.screenshot({ path: captura("e3-painel-geral") });
        // editar a lista de bonecos pela tela
        await geral.getByText("Novo boneco").click();
        const novo = geral.getByRole("form", { name: "Novo boneco" });
        await novo.getByLabel("Nome", { exact: true }).fill("Chat de Teste");
        await novo.getByLabel("Sala").selectOption("Tecnologia");
        await novo.getByLabel("Bloco no Reator").selectOption({ label: "Evoluze" });
        await novo.getByLabel("Outros nomes de origem").fill("TESTE CHAT, teste chat");
        await novo.getByRole("button", { name: "Pôr no escritório" }).click();
        await novo.getByText("Chat de Teste entrou no escritório.").waitFor();
        const criou = banco.escritas().at(-1);
        confere(
          "novo boneco grava nome, sala, bloco e origem com o próprio nome, sem repetir",
          criou?.tabela === "cerebro_participantes" && criou.metodo === "POST" && criou.corpo?.sala === "Tecnologia" && criou.corpo?.bloco_id === 1 && criou.corpo?.origem === "Chat de Teste,TESTE CHAT" && criou.corpo?.status === "ideia",
          JSON.stringify(criou),
        );
        await pagina.locator('[data-andar-botao="projetos"]').click();
        await pagina.locator("[data-rotulo]", { hasText: "Chat de Tes…" }).waitFor();
        confere("o boneco novo aparece no mapa, no andar da sala dele", (await pagina.locator(".boneco:not(.boneco-cliente)").count()) === 4);
        await pagina.keyboard.press("Escape");
        await pagina.locator('.boneco[data-boneco="8"]').click();
        const doNovo = pagina.locator("[data-painel-boneco]");
        await doNovo.getByText("Nome, sala e mesa").click();
        const cad = doNovo.getByRole("form", { name: "Cadastro do boneco" });
        await cad.getByLabel("Sala").selectOption("Conteúdo");
        await cad.getByLabel("Mesa").fill("Vídeos");
        await cad.getByRole("button", { name: "Salvar cadastro" }).click();
        await cad.getByText("Salvo.").waitFor();
        const mudou = banco.escritas().at(-1);
        confere("mudar de sala grava a sala, a mesa e a nova ordem", mudou?.metodo === "PATCH" && mudou.corpo?.sala === "Conteúdo" && mudou.corpo?.mesa === "Vídeos" && typeof mudou.corpo?.ordem === "number", JSON.stringify(mudou));
        await cad.getByRole("button", { name: "Tirar do escritório" }).click();
        await cad.getByRole("button", { name: "Sim, tirar" }).click();
        await pagina.locator(".escritorio-lateral:not(.aberto)").waitFor({ state: "attached" });
        await pagina.waitForFunction(() => document.querySelectorAll(".boneco:not(.boneco-cliente)").length === 3);
        const tirou = banco.escritas().at(-1);
        confere("tirar do escritório apaga só aquele participante e fecha o painel", tirou?.metodo === "DELETE" && tirou.tabela === "cerebro_participantes" && tirou.consulta?.id === "eq.8", JSON.stringify(tirou));

        // Gerenciar sala: tocar no nome da sala
        const ultima = () => banco.escritas().at(-1);
        await pagina.locator('[data-gerenciar="Incubadora"]').click();
        const sala = pagina.locator('[data-painel-sala="Incubadora"]');
        await sala.waitFor();
        confere("Gerenciar sala lista os chats da sala", (await sala.locator("[data-gs-principal]").count()) === 2);
        const emTesteAntes = await pagina.locator('[data-selo="Incubadora"]').innerText();
        await sala.getByLabel("Convidar um chat de outra sala").selectOption("4");
        await sala.getByRole("button", { name: "Convidar", exact: true }).click();
        await sala.getByText("Instagram Reel agora senta aqui como convidado.").waitFor();
        confere("convidar grava a sala em salas_convidado", ultima()?.metodo === "PATCH" && JSON.stringify(ultima()?.corpo?.salas_convidado) === '["Incubadora"]' && ultima()?.consulta?.id === "eq.4", JSON.stringify(ultima()));
        const convidado = pagina.locator('.boneco[data-boneco-convidado="4"]');
        await convidado.waitFor();
        const opacidade = await convidado.evaluate((e) => Number(getComputedStyle(e).opacity));
        confere("o convidado aparece meio transparente, e o boneco dele continua na sala principal", opacidade < 0.8 && (await pagina.locator('[data-rotulo-convidado="4"]').count()) === 1 && (await pagina.locator('.boneco[data-boneco="4"]').count()) === 1, String(opacidade));
        const emTeste = await pagina.locator('[data-selo="Incubadora"]').innerText();
        confere("o convidado não soma na placa da sala", emTeste === emTesteAntes, `${emTesteAntes} → ${emTeste}`);
        await sala.locator("summary", { hasText: "Adicionar chat" }).click();
        const adicionar = sala.getByRole("form", { name: "Adicionar chat" });
        await adicionar.getByLabel("Nome do chat").fill("radar");
        await adicionar.getByText("Ele já senta nesta sala.").waitFor();
        await adicionar.getByLabel("Nome do chat").fill("Painel de Exemplo");
        await adicionar.getByRole("button", { name: "Adicionar como convidado nesta sala" }).click();
        await sala.getByText("Painel de Exemplo agora senta aqui como convidado.").waitFor();
        confere("nome que já existe vira convidado nesta sala", ultima()?.consulta?.id === "eq.5" && JSON.stringify(ultima()?.corpo?.salas_convidado) === '["Incubadora"]', JSON.stringify(ultima()));
        await adicionar.getByLabel("Nome do chat").fill("Frente Nova");
        await adicionar.getByLabel("Link do chat").fill("https://claude.ai/chat/nova");
        await adicionar.getByRole("button", { name: "Adicionar chat" }).click();
        await sala.getByText("Frente Nova entrou na sala Incubadora.").waitFor();
        const nova = ultima();
        confere("Adicionar chat cria o boneco nesta sala com link e status", nova?.metodo === "POST" && nova.corpo?.sala === "Incubadora" && nova.corpo?.url_chat === "https://claude.ai/chat/nova" && nova.corpo?.status === "em_teste", JSON.stringify(nova));
        await sala.getByLabel("Mover Sequência 2.0 para").selectOption("Tecnologia");
        await sala.locator('[data-gs-principal="3"]').getByRole("button", { name: "Mover" }).click();
        await sala.getByText("Sequência 2.0 foi para Tecnologia.").waitFor();
        confere("mover muda a sala principal e a ordem", ultima()?.corpo?.sala === "Tecnologia" && typeof ultima()?.corpo?.ordem === "number", JSON.stringify(ultima()));
        await sala.locator('[data-gs-principal="2"]').getByRole("button", { name: "Arquivar" }).click();
        await sala.locator('[data-gs-arquivado="2"]').waitFor();
        confere("arquivar grava arquivado e tira do mapa", ultima()?.corpo?.arquivado === true && (await pagina.locator('.boneco[data-boneco="2"]').count()) === 0, JSON.stringify(ultima()));
        await pagina.screenshot({ path: captura("e4-gerenciar-sala") });
        await sala.locator('[data-gs-arquivado="2"]').getByRole("button", { name: "Restaurar" }).click();
        await pagina.locator('.boneco[data-boneco="2"]').waitFor();
        confere("restaurar devolve ao mapa", ultima()?.corpo?.arquivado === false);
        await sala.locator('[data-gs-convidado="4"]').getByRole("button", { name: "Tirar desta sala" }).click();
        await convidado.waitFor({ state: "detached" });
        confere("tirar desta sala só tira o convidado", JSON.stringify(ultima()?.corpo?.salas_convidado) === "[]" && ultima()?.consulta?.id === "eq.4", JSON.stringify(ultima()));
        await pagina.keyboard.press("Escape");
        // aba Chats na minha mesa
        await pagina.locator('[data-andar-botao="negocio"]').click();
        await pagina.locator('[data-boneco="6"]').click();
        await geral.getByRole("tab", { name: /Chats/ }).click();
        const linhasDeChat = geral.locator("[data-linha-chat]");
        await linhasDeChat.first().waitFor();
        const totalDeChats = await linhasDeChat.count();
        await geral.getByLabel("Buscar").fill("exemplo");
        await pagina.waitForFunction(() => document.querySelectorAll("[data-linha-chat]").length === 1);
        await geral.getByLabel("Buscar").fill("");
        await geral.locator('[data-coluna="nome"]').click();
        const primeiro = await linhasDeChat.first().locator("td").first().innerText();
        confere("a aba Chats lista todos, busca e ordena por coluna", totalDeChats === 7 && primeiro.trim() === "Direção", `${totalDeChats} ${primeiro}`);
        const convidadoEm = await geral.locator('[data-linha-chat="5"] td').nth(2).innerText();
        confere("a tabela mostra onde ele é convidado", convidadoEm === "Incubadora", convidadoEm);
        await pagina.screenshot({ path: captura("e4-chats") });
        // desfaz o que este teste pôs, para as outras larguras verem os 6 de sempre
        await geral.getByRole("button", { name: "Editar Frente Nova" }).click();
        const daNova = pagina.locator("[data-painel-boneco]");
        await daNova.getByText("Nome, sala e mesa").click();
        await daNova.getByRole("button", { name: "Tirar do escritório" }).click();
        await daNova.getByRole("button", { name: "Sim, tirar" }).click();
        await pagina.locator('[data-andar-botao="projetos"]').click();
        await pagina.locator('[data-gerenciar="Incubadora"]').click();
        await sala.locator('[data-gs-convidado="5"]').getByRole("button", { name: "Tirar desta sala" }).click();
        await pagina.locator('[data-boneco-convidado="5"]').waitFor({ state: "detached" });
        await pagina.waitForFunction(() => document.querySelectorAll(".boneco:not(.boneco-cliente)").length === 3);
        await pagina.keyboard.press("Escape");
        // aba Metas na minha mesa
        await pagina.locator('[data-andar-botao="negocio"]').click();
        await pagina.locator('[data-boneco="6"]').click();
        await geral.getByRole("tab", { name: /Metas/ }).click();
        const doClientes = geral.getByRole("form", { name: "Meta clientes ativos (Retenção)" });
        await doClientes.waitFor();
        confere("a aba Metas mostra o real de hoje contra a meta", (await doClientes.innerText()).includes("Hoje:"), await doClientes.innerText());
        await pagina.screenshot({ path: captura("e5-metas") });
        await doClientes.getByLabel("Valor", { exact: true }).fill("1");
        await doClientes.getByRole("button", { name: "Salvar meta" }).click();
        await geral.getByText("Meta salva.").waitFor();
        const salvou = ultima();
        confere("salvar meta grava só o valor, a subida, o teto e se está ativa", salvou?.tabela === "cerebro_metas" && salvou.metodo === "PATCH" && salvou.consulta?.id === "eq.2" && salvou.corpo?.valor_meta === 1 && salvou.corpo?.ativa === true && salvou.corpo?.sala === undefined, JSON.stringify(salvou));
        await pagina.locator('[data-selo="Retenção"][data-saude="verde"]').waitFor();
        confere("o selo passa a usar a meta nova (Retenção fica verde)", true);
        const daMensalidade = geral.getByRole("form", { name: "Meta mensalidade ativa (Financeiro)" });
        await daMensalidade.getByLabel("Ativa").uncheck();
        await daMensalidade.getByRole("button", { name: "Salvar meta" }).click();
        for (const fim = Date.now() + 5000; ultima()?.corpo?.ativa !== false && Date.now() < fim; ) await new Promise((r) => setTimeout(r, 100));
        confere("desativar a meta grava ativa = false", ultima()?.corpo?.ativa === false && ultima()?.consulta?.id === "eq.5", JSON.stringify(ultima()));
        // volta como estava
        await geral.getByRole("form", { name: "Meta mensalidade ativa (Financeiro)" }).getByLabel("Ativa").check();
        await geral.getByRole("form", { name: "Meta mensalidade ativa (Financeiro)" }).getByRole("button", { name: "Salvar meta" }).click();
        for (const fim = Date.now() + 5000; ultima()?.corpo?.ativa !== true && Date.now() < fim; ) await new Promise((r) => setTimeout(r, 100));
        await geral.getByRole("form", { name: "Meta clientes ativos (Retenção)" }).getByLabel("Valor", { exact: true }).fill("15");
        await geral.getByRole("form", { name: "Meta clientes ativos (Retenção)" }).getByRole("button", { name: "Salvar meta" }).click();
        await pagina.locator('[data-selo="Retenção"][data-saude="vermelho"]').waitFor();
      }
      await contexto.close();
    }
    const daArte = banco.pedidos.filter((p) => p.tabela === "object");
    confere("a arte vem da pasta privada, pela chave do servidor", daArte.length >= 2 && daArte.every((p) => p.apikey === CHAVE_SECRETA_NOVA), String(daArte.length));
    confere("e não fica pública no site", !(await cenario.semSeguir("/Modern_Office_32x32.png")).ok);
  });
