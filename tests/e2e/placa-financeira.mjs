// Placa de saúde financeira na sala Financeiro (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const diaIso = (deslocamento) => new Date(Date.now() + deslocamento * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export const placaFinanceira = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Placa de saúde financeira");
    const hoje = diaIso(0);
    const mes = hoje.slice(0, 7);
    const mesPassado = (() => { const [a, m] = mes.split("-").map(Number); const t = a * 12 + m - 2; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; })();
    // o painel organiza pelo mês de referência: o mês aberto é o mais recente (o próximo), o atual já fechou
    const aberto = (() => { const [a, m] = mes.split("-").map(Number); const t = a * 12 + m; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; })();
    tabelas.faturas.registros.push(
      { id: "f3", cliente_nome: "Loja Exemplo", valor: 1000, status: "pendente", emitida: true, emitida_em: hoje, vencimento: diaIso(5), recebido_em: null, mes_referencia: aberto },
      { id: "f4", cliente_nome: "Padaria Exemplo", valor: 500, status: "pendente", emitida: true, emitida_em: diaIso(-11), vencimento: diaIso(-6), recebido_em: null, mes_referencia: mes },
      { id: "f5", cliente_nome: "Antiga Exemplo", valor: 900, status: "recebido", emitida: true, recebido_em: hoje, mes_referencia: mes },
      { id: "f6", cliente_nome: "Nova Exemplo", valor: 700, status: "pendente", emitida: false, vencimento: diaIso(6), recebido_em: null, mes_referencia: aberto },
      { id: "f7", cliente_nome: "Adiantada Exemplo", valor: 1500, status: "recebido", emitida: true, recebido_em: hoje, mes_referencia: aberto },
      { id: "f8", cliente_nome: "Velha Exemplo", valor: 4000, status: "recebido", emitida: true, recebido_em: `${mesPassado}-10`, mes_referencia: mesPassado },
    );
    tabelas.faturas.linhas = tabelas.faturas.registros.length;
    tabelas.despesas = {
      linhas: 3,
      registros: [
        { id: "d1", nome: "Ferramenta Exemplo", valor: 800, ativo: true, dia_vencimento: 5, pago_meses: [aberto], parcela_inicio: null, parcelas_total: null },
        { id: "d2", nome: "Aluguel Exemplo", valor: 1200, ativo: true, dia_vencimento: 31, pago_meses: [], parcela_inicio: null, parcelas_total: null },
        { id: "d3", nome: "Parcela Acabou Exemplo", valor: 999, ativo: true, dia_vencimento: 10, pago_meses: [], parcela_inicio: "2020-01", parcelas_total: 3 },
        { id: "d4", nome: "Inativa Exemplo", valor: 999, ativo: false, dia_vencimento: 10, pago_meses: [], parcela_inicio: null, parcelas_total: null },
      ],
    };
    // mês aberto: recebido 1.500, enviadas 1.000, a enviar 700 (total 3.200), despesas 800 de 2.000 → cobre 1,6x, mas há 1 vencida (f4, do mês fechado): amarela
    for (const [largura, altura] of [[1280, 800], [390, 844]]) {
      const contexto = await navegador.newContext({ viewport: { width: largura, height: altura } });
      const pagina = await contexto.newPage();
      const erros = ouvirErros(pagina);
      await entrar(pagina, BASE);
      await pagina.goto(`${BASE}/escritorio`);
      const placa = pagina.locator("[data-placa-financeira]");
      await placa.waitFor();
      if (largura < 640) {
        const resumo = await placa.locator("[data-resumo-financeiro]").innerText();
        const nomeCurto = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"][Number(mes.slice(5, 7)) % 12];
        confere(`celular: placa vira 1 linha de resumo do mês aberto (total e vencida) (${largura}px)`, resumo === `${nomeCurto} R$ 3,2 mil · 1 vencida` && !(await placa.locator('span[data-linha="mrr"]').isVisible()), resumo);
      }
      const linhas = await placa.locator("span[data-linha]").evaluateAll((l) => l.map((x) => x.textContent));
      confere(`placa do mês aberto: MRR, recebido, enviadas com vencida, a enviar, despesas (${largura}px)`, linhas.length === 5 && /^MRR R\$/.test(linhas[0]) && linhas[1] === "Recebido R$ 1,5 mil" && linhas[2] === "Enviadas R$ 1 mil · 1 vencida" && linhas[3] === "A enviar R$ 700" && linhas[4] === "Despesas R$ 800 de R$ 2 mil", linhas.join(" | "));
      const fechado = await placa.locator("[data-fechado-anterior]").textContent();
      const nomeDoMes = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"][Number(mes.slice(5, 7)) - 1];
      confere(`linha pequena: "${nomeDoMes} fechado" com a soma das recebidas do mês anterior (${largura}px)`, fechado === `${nomeDoMes} fechado: R$ 900`, fechado);
      const vencidaCor = await placa.locator("[data-vencidas]").filter({ visible: true }).first().evaluate((el) => getComputedStyle(el).color);
      confere(`"1 vencida" em vermelho (${largura}px)`, vencidaCor === "rgb(255, 138, 141)", vencidaCor);
      confere(`bolinha amarela: fatura vencida (${largura}px)`, (await placa.getAttribute("data-cor")) === "amarelo");
      const fs = await placa.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      confere(`fonte pequena e legível (${largura}px)`, fs >= 6.5 && fs <= 11, String(fs));
      // dentro da sala Financeiro e sem encostar no selo, no nome da sala nem nos bonecos
      const sobre = await pagina.evaluate(() => {
        const caixa = (el) => el.getBoundingClientRect();
        const a = caixa(document.querySelector("[data-placa-financeira]"));
        const sala = caixa(document.querySelector('[data-sala-luz="Financeiro"]'));
        const dentro = a.left >= sala.left && a.right <= sala.right && a.top >= sala.top && a.bottom <= sala.bottom;
        const outros = [...document.querySelectorAll('.selo-sala, .placa, .boneco, .boneco-rotulo')].filter((el) => { const b = caixa(el); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map((el) => el.className);
        return { dentro, outros };
      });
      confere(`placa dentro da sala, sem encostar em nada (${largura}px)`, sobre.dentro && sobre.outros.length === 0, JSON.stringify(sobre));
      {
        await pagina.locator('[data-sala-luz="Financeiro"]').scrollIntoViewIfNeeded();
        const sala = await pagina.locator('[data-sala-luz="Financeiro"]').boundingBox();
        await pagina.screenshot({ path: captura(`e3-financeiro-placa${largura === 1280 ? "" : `-${largura}`}`), clip: sala });
      }
      await placa.click();
      const painel = pagina.locator("[data-painel-financeiro]");
      await painel.waitFor();
      const aReceber = await painel.locator("[data-faturas-a-receber] li").allInnerTexts();
      confere(`lateral: faturas a receber com cliente, valor, vencimento e enviada em (${largura}px)`, aReceber.length === 1 && /Loja Exemplo[\s\S]*R\$ 1\.000,00[\s\S]*vence \d{2}\/\d{2} · enviada \d{2}\//.test(aReceber[0]), aReceber.join(" | "));
      const vencidas = await painel.locator("[data-faturas-vencidas] li").allInnerTexts();
      confere(`lateral: vencidas em destaque (${largura}px)`, vencidas.length === 1 && /Padaria Exemplo/.test(vencidas[0]), vencidas.join(" | "));
      const aEnviar = await painel.locator("[data-faturas-a-enviar] li").allInnerTexts();
      confere(`lateral: a enviar do mês aberto (${largura}px)`, aEnviar.length === 1 && /Nova Exemplo[\s\S]*R\$ 700,00[\s\S]*ainda não enviada/.test(aEnviar[0]), aEnviar.join(" | "));
      const desp = await painel.locator("[data-despesas-do-mes] li").allInnerTexts();
      confere(`lateral: despesas do mês, pagas e a pagar, com vencimento (parcela vencida e inativa fora) (${largura}px)`, desp.length === 2 && /Aluguel Exemplo[\s\S]*a pagar · vence \d{2}\//.test(desp[0]) && /Ferramenta Exemplo[\s\S]*paga · vence 05\//.test(desp[1]), desp.join(" | "));
      const resultado = await painel.locator("[data-resultado-previsto]").innerText();
      confere(`lateral: resultado previsto = recebido + enviadas + a enviar − despesas previstas (${largura}px)`, /R\$ 1\.200,00/.test(resultado), resultado);
      const larg = await painel.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
      confere(`lateral cabe na largura (${largura}px)`, larg.sw <= larg.cw + 1, JSON.stringify(larg));
      await pagina.waitForTimeout(700);
      const dentroDaTela = await painel.evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; });
      confere(`lateral inteira na tela (${largura}px)`, dentroDaTela);
      await pagina.screenshot({ path: captura(`e3-financeiro-lateral-${largura}`) });
      // o boneco da sala continua igual: tocar nele abre o painel dele
      confere(`nenhum erro no console (${largura}px)`, erros.length === 0, erros.join(" | "));
      await contexto.close();
    }
  });
};
