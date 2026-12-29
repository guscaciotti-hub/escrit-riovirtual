// Sala de Reunião: convocar, rodadas, pausas, fechamento e parecer, com um Claude de mentira.
// O servidor fala com o Claude falso pelo ANTHROPIC_BASE_URL; o navegador nunca fala com ele.
import { createServer } from "node:http";
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

/** Um Claude falso: responde cada fala com o nome do chat e o fechamento em JSON. Conta os pedidos. */
async function claudeFalso() {
  const pedidos = [];
  const servidor = createServer((req, res) => {
    let corpo = "";
    req.on("data", (d) => (corpo += d));
    req.on("end", () => {
      const p = JSON.parse(corpo || "{}");
      pedidos.push({ caminho: req.url, chave: req.headers["x-api-key"] ?? req.headers.authorization?.replace(/^Bearer /, ""), beta: req.headers["anthropic-beta"], corpo: p });
      const quem = /Chat: ([^(]+) \(/.exec(typeof p.system === "string" ? p.system : "")?.[1]?.trim() ?? "?";
      const pedido = p.messages?.[0]?.content ?? "";
      const rodada = /É a rodada (\d+)/.exec(pedido)?.[1] ?? "?";
      const texto = p.output_config?.format
        ? JSON.stringify({
            resumo: "Exemplo ilustrativo: Radar e Instagram Reel concordaram que o teste precisa de um número antes de crescer.",
            conclusao: "Seguir com o teste do Radar por mais duas semanas, com meta de 5 propostas.",
            acoes: [
              { responsavel: "Radar", texto: "Medir quantas ideias viraram proposta" },
              { responsavel: "Instagram Reel", texto: "Publicar dois reels sobre o teste" },
            ],
          })
        : `Exemplo ilustrativo. ${quem}, rodada ${rodada}: pela minha área, não tenho dado para afirmar o resultado; tenho 1 registro.`;
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_teste" });
      res.end(
        JSON.stringify({
          id: "msg_teste",
          type: "message",
          role: "assistant",
          model: p.model,
          content: [{ type: "text", text: texto }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 3000, output_tokens: 900, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        }),
      );
    });
  });
  await new Promise((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  return { url: `http://127.0.0.1:${servidor.address().port}`, pedidos, fechar: () => new Promise((pronto) => servidor.close(pronto)) };
}

const tirar = (pagina, nome) => pagina.screenshot({ path: captura(nome) });

export const reuniao = async ({ navegador, placar, porta }) => {
  const claude = await claudeFalso();
  try {
    await comSitePronto({ porta, env: { ANTHROPIC_API_KEY: "sk-ant-teste", ANTHROPIC_BASE_URL: claude.url } }, async (cenario) => {
      const { confere } = placar;
      const { BASE, banco } = cenario;
      placar.secao("Sala de Reunião");
      const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      await pagina.locator('[data-mapa="pronto"]').waitFor();
      await pagina.locator('[data-andar-botao="projetos"]').click();
      await pagina.locator('.placa[data-sala="Reunião"]').waitFor();
      confere("a sala Reunião tem placa no mapa (andar Projetos)", (await pagina.locator('.placa[data-sala="Reunião"]').count()) === 1);
      confere("ninguém sentado na sala de Reunião antes de convocar", (await pagina.locator(".boneco:not(.boneco-cliente)").count()) === 3);
      await pagina.locator("[data-mesa-reuniao]").click();
      const painel = pagina.locator("[data-painel-reuniao]");
      await painel.getByText("Convocar reunião").waitFor();
      confere("a Direção já vem marcada como moderadora", await painel.getByText("moderadora, sempre participa").isVisible());
      confere("sem reuniões passadas, o quadro diz isso", await painel.getByText("Nenhuma reunião ainda.").isVisible());
      await painel.getByLabel(/Radar/).check();
      await painel.getByLabel(/Instagram Reel/).check();
      await painel.getByLabel("Pauta").fill("Exemplo ilustrativo: o teste do Radar continua?");
      await painel.getByRole("button", { name: "Ver custo estimado" }).click();
      const estimativa = painel.locator("[data-estimativa]");
      await estimativa.waitFor();
      const textoEstimado = await estimativa.innerText();
      confere("mostra o custo estimado antes de começar", /US\$ \d/.test(textoEstimado) && textoEstimado.includes("3 participantes"), textoEstimado);
      confere("a estimativa não chama o Claude", claude.pedidos.length === 0);
      await tirar(pagina, "rn-1-convocar");

      await painel.getByRole("button", { name: "Iniciar reunião" }).click();
      await painel.locator('[data-etapa="pausa"]').waitFor({ timeout: 20_000 });
      confere("rodada 1: um parecer de cada participante, sem a moderadora", (await painel.locator('[data-rodada="1"] .rn-fala').count()) === 2);
      const mesa = await pagina.locator("[data-mesa-reuniao]").boundingBox();
      const perto = async (id) => {
        const b = await pagina.locator(`.boneco[data-boneco="${id}"]`).boundingBox();
        return b && b.x + b.width / 2 > mesa.x - 10 && b.x + b.width / 2 < mesa.x + mesa.width + 10 && Math.abs(b.y + b.height / 2 - (mesa.y + mesa.height / 2)) < mesa.height * 3;
      };
      confere("os convocados e a Direção aparecem sentados na mesa grande", (await perto(1)) && (await perto(2)) && (await perto(4)) && !(await perto(3)));
      const p1 = claude.pedidos[0];
      confere("cada fala vai ao Claude pelo servidor, com a chave e o modelo certo", p1?.chave === "sk-ant-teste" && p1?.corpo.model === "claude-sonnet-5-6" && p1?.caminho.startsWith("/v1/messages"), JSON.stringify({ c: p1?.caminho, k: p1?.chave, m: p1?.corpo.model }));
      confere("pedidos com esforço médio e fallback do servidor", p1?.corpo.output_config?.effort === "medium" && p1?.corpo.fallbacks === "default" && String(p1?.beta).includes("server-side-fallback"));
      confere("o representante recebe os registros da origem dele", claude.pedidos.some((p) => p.corpo.system.includes("Chat: Radar") && p.corpo.system.includes("registros")));
      confere("a reunião para na pausa e espera (2 falas, nada mais)", claude.pedidos.length === 2);
      await pagina.waitForTimeout(600);
      confere("nada avança sozinho na pausa", claude.pedidos.length === 2);
      confere("na pausa depois da rodada 1 só há Seguir", (await painel.locator(".rn-botoes button").allInnerTexts()).join("|") === "Seguir");
      await tirar(pagina, "rn-2-rodada1-pausa");
      // o andar Projetos abre sozinho e a mesa ocupada está na tela, sem rolar
      const mesaNaTela = await pagina.locator("[data-mesa-reuniao]").boundingBox();
      confere("a reunião abre o andar Projetos e a mesa fica na tela", (await pagina.locator('[data-andar-botao="projetos"]').getAttribute("aria-pressed")) === "true" && mesaNaTela && mesaNaTela.y + mesaNaTela.height <= 900);
      await tirar(pagina, "rn-2b-mesa-ocupada");

      await painel.getByLabel("Suas considerações").fill("Exemplo ilustrativo: quero o número de propostas.");
      await painel.locator(".rn-botoes").getByRole("button", { name: "Seguir" }).click();
      await painel.locator('[data-etapa="pausa"] [data-rodada="2"] .rn-fala').nth(1).waitFor({ timeout: 20_000 });
      confere("rodada 2 de réplica com as suas considerações no meio", (await painel.locator('[data-rodada="2"] .rn-fala:not(.rn-voce)').count()) === 2 && (await painel.locator(".rn-voce").count()) === 1);
      confere("a réplica leva as considerações ao Claude", claude.pedidos.slice(2).every((p) => p.corpo.messages[0].content.includes("quero o número de propostas")));
      confere("depois da rodada 2: Mais uma rodada ou Fechar", (await painel.locator(".rn-botoes button").allInnerTexts()).join("|") === "Mais uma rodada|Fechar");
      await painel.locator(".rn-pausa").scrollIntoViewIfNeeded();
      await tirar(pagina, "rn-3-rodada2-pausa");

      await painel.locator(".rn-botoes").getByRole("button", { name: "Fechar" }).click();
      await painel.locator('[data-etapa="parecer"]').waitFor({ timeout: 20_000 });
      const fech = claude.pedidos.at(-1);
      confere("o fechamento pede saída estruturada", fech?.corpo.output_config?.format?.type === "json_schema");
      confere("a Direção propõe conclusão e ações", (await painel.locator(".rn-fechamento li").count()) === 2 && (await painel.getByLabel("Conclusão (pode editar)").inputValue()).includes("5 propostas"));
      await painel.locator(".rn-fechamento").scrollIntoViewIfNeeded();
      await tirar(pagina, "rn-4-fechamento");

      await painel.getByLabel("Conclusão (pode editar)").fill("Seguir com o teste do Radar por duas semanas, meta de 5 propostas. Exemplo ilustrativo.");
      await painel.getByRole("button", { name: "Aprovar" }).click();
      await painel.locator('[data-etapa="aprovada"]').waitFor({ timeout: 20_000 });
      const custo = await painel.locator("[data-custo]").innerText();
      confere("mostra o custo real no fim", custo.includes("Custo real") && /US\$ 0,\d/.test(custo), custo);
      const escritas = banco.escritas().filter((e) => e.tabela === "cerebro_registros");
      const decisao = escritas.find((e) => e.corpo?.tipo === "decisao");
      confere("aprovar grava a decisão: origem Reunião, bloco Direção", decisao?.corpo.origem === "Reunião" && decisao.corpo.bloco === "Direção" && decisao.corpo.texto.includes("Participantes: Direção, Radar, Instagram Reel"), JSON.stringify(decisao?.corpo));
      const pend = escritas.filter((e) => e.corpo?.tipo === "pendencia");
      confere("uma pendência por ação, com a origem do responsável", pend.length === 2 && pend.some((p) => p.corpo.origem === "Radar") && pend.some((p) => p.corpo.origem === "Instagram Reel"));
      const tabelasEscritas = new Set(banco.escritas().map((e) => e.tabela));
      confere("só grava em cerebro_reunioes e cerebro_registros", [...tabelasEscritas].every((t) => t === "cerebro_reunioes" || t === "cerebro_registros"), [...tabelasEscritas].join(","));
      const guardada = cenario.tabelas.cerebro_reunioes.registros[0];
      confere("a reunião inteira fica guardada", guardada?.status === "aprovada" && guardada.transcricao.falas.length === 4 && typeof guardada.conclusao === "string" && guardada.custo_usd > 0);
      await painel.locator(".rn-fim").scrollIntoViewIfNeeded();
      await tirar(pagina, "rn-5-aprovada");

      await painel.getByRole("button", { name: /Sala de Reunião/ }).click();
      await painel.locator(".rn-passadas li").first().waitFor();
      confere("o quadro mostra a reunião passada", (await painel.locator(".rn-passadas li").innerText()).includes("aprovada"));
      await tirar(pagina, "rn-6-passadas");
      confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
      await contexto.close();
    });

    // Sem chave: a sala avisa e o escritório segue funcionando.
    await comSitePronto({ porta }, async ({ BASE }) => {
      const { confere } = placar;
      const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
      const pagina = await contexto.newPage();
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      await pagina.locator('[data-mapa="pronto"]').waitFor();
      await pagina.locator('[data-andar-botao="projetos"]').click();
      await pagina.locator("[data-mesa-reuniao]").click();
      await pagina.locator("[data-sem-chave]").waitFor();
      confere("sem chave: aviso na sala e o botão não deixa começar", await pagina.getByRole("button", { name: "Ver custo estimado" }).isDisabled());
      await pagina.locator(".pb-fechar").click();
      await pagina.locator('.boneco[data-boneco="2"]').click();
      confere("sem chave: o resto do escritório funciona", await pagina.locator('[data-painel-boneco="2"]').isVisible());
      await tirar(pagina, "rn-0-sem-chave");
      await contexto.close();
    });
  } finally {
    await claude.fechar();
  }
};
