// Grupo de clientes num boneco só, na sala Clientes e Retenção (Exemplo ilustrativo; os ids são os da lista do código).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";
import { GRUPOS_DE_CLIENTES } from "../../src/lib/grupos-clientes.ts";

const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const diaIso = (deslocamento) => new Date(Date.now() + deslocamento * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export const grupoClientes = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Grupo de clientes (Alt Digital)");
    const [m1, m2, m3] = GRUPOS_DE_CLIENTES.find((g) => g.nome === "Alt Digital").membros;
    const nomes = { [m1]: "Membro Um Exemplo", [m2]: "Membro Dois Exemplo", [m3]: "Membro Três Exemplo" };
    tabelas.clientes.registros.push(
      { id: m1, nome: nomes[m1], status: "ativo", plataforma: "Meta", valor_mensal: 300, data_entrada: "2025-03-01", origem: "parceiro", churn_data: null, churn_motivo: null },
      { id: m2, nome: nomes[m2], status: "ativo", plataforma: "Meta", valor_mensal: 850, data_entrada: "2024-05-01", origem: "parceiro", churn_data: null, churn_motivo: null },
      { id: m3, nome: nomes[m3], status: "ativo", plataforma: "Meta", valor_mensal: 300, data_entrada: "2025-08-01", origem: "parceiro", churn_data: null, churn_motivo: null },
    );
    tabelas.clientes.linhas = tabelas.clientes.registros.length;
    const mes = diaIso(0).slice(0, 7);
    tabelas.faturas.registros.push(
      { id: "g1", cliente_id: m1, cliente_nome: nomes[m1], valor: 300, status: "recebido", emitida: true, vencimento: `${mes}-05`, recebido_em: diaIso(0), mes_referencia: mes },
      { id: "g2", cliente_id: m2, cliente_nome: nomes[m2], valor: 850, status: "pendente", emitida: true, emitida_em: diaIso(-1), vencimento: diaIso(4), recebido_em: null, mes_referencia: mes },
      { id: "g3", cliente_id: m3, cliente_nome: nomes[m3], valor: 300, status: "pendente", emitida: false, vencimento: diaIso(8), recebido_em: null, mes_referencia: mes },
    );
    tabelas.faturas.linhas = tabelas.faturas.registros.length;
    const regs = tabelas.cerebro_registros;
    regs.registros.unshift(
      { id: 9901, sala_id: null, origem: "Leitor de Reuniões", bloco: "Evoluze", tipo: "achado", texto: `Saúde Reunião: Contato (${nomes[m3]}) — AMARELO — pediu relatório`, created_at: horasAtras(0.2) },
      { id: 9902, sala_id: null, origem: "Leitor de WhatsApp", bloco: "Evoluze", tipo: "achado", texto: `Saúde WhatsApp: ${nomes[m1]} — VERDE — conversa tranquila`, created_at: horasAtras(1) },
    );
    regs.linhas = regs.registros.length;

    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      const rotulos = pagina.locator(".escritorio-topo [data-rotulo-cliente]");
      await rotulos.first().waitFor();
      const textos = await rotulos.allInnerTexts();
      confere(`um boneco "Alt Digital"; os 3 bonecos individuais saem da sala (${largura}px)`, textos.filter((t) => t.trim() === "Alt Digital").length === 1 && !textos.some((t) => /Membro/.test(t)), textos.join(" | "));
      const selo = await pagina.locator(`.escritorio-topo [data-mrr-grupo="${m2}"]`).innerText();
      confere(`etiqueta com o MRR somado dos três (${largura}px)`, selo === "R$ 1,5 mil · 3", selo);
      confere(`os outros clientes continuam lá (${largura}px)`, textos.some((t) => /Loja Exemplo|Loja Exe/.test(t)));
      const barra = await pagina.locator(`.escritorio-topo [data-humor-cliente="${m2}"]`).evaluate((x) => [...x.children].map((i) => i.dataset.cor));
      confere(`humor do grupo: a leitura mais recente de qualquer um (reunião amarela) (${largura}px)`, barra.at(-1) === "amarelo" && barra.length === 7, barra.join(","));
      if (largura === 1280) {
        const r = await pagina.locator(`.escritorio-topo [data-rotulo-cliente="${m2}"]`).boundingBox();
        await pagina.screenshot({ path: captura("e3-grupo-alt"), clip: { x: Math.max(0, r.x - 60), y: Math.max(0, r.y - 20), width: 200, height: 120 } });
      }
      await pagina.locator(`[data-cliente="${m2}"]`).click();
      const painel = pagina.locator(`[data-painel-cliente="${m2}"]`);
      await painel.locator("[data-membros-do-grupo]").waitFor();
      const faixa = await painel.locator("[data-faixa-cliente]").getAttribute("data-faixa-cliente");
      confere(`faixa pelo MRR somado: A (${largura}px)`, faixa === "A" && /R\$\s?1\.450,00/.test(await painel.locator("[data-mensalidade]").innerText()), String(faixa));
      const membros = (await painel.locator("[data-membro]").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
      confere(
        `ao clicar: os 3 clientes com MRR, fatura e status (${largura}px)`,
        membros.length === 3 && membros.some((t) => /Membro Um Exemplo R\$ 300,00 fatura R\$ 300,00 · vence \d{2}\/\d{2} · recebida · ativo/.test(t)) && membros.some((t) => /Membro Dois Exemplo R\$ 850,00 fatura R\$ 850,00 .* enviada · ativo/.test(t)) && membros.some((t) => /Membro Três Exemplo R\$ 300,00 .* a enviar · ativo/.test(t)),
        membros.join(" | "),
      );
      confere(`grupo: sem campo de logo nem marcação manual (só visualização) (${largura}px)`, (await painel.locator(".pc-marcar").count()) === 0);
      await pagina.waitForTimeout(400);
      await pagina.screenshot({ path: captura(`e3-grupo-alt-painel-${largura}`) });
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
  });
};
