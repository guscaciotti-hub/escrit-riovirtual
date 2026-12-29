// Painel de desempenho de um boneco de proposta da Aquisição (Exemplo ilustrativo).
import { captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const ORIGEM = "Chat de propostas, exemplo";
const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const desempenho = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Painel de desempenho da Aquisição");
    const participantes = tabelas.cerebro_participantes;
    participantes.registros.push({ id: 90, nome: "Workana", sala: "Aquisição", mesa: null, bloco_id: null, origem: ORIGEM, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: 90, arquivado: false, salas_convidado: [] });
    participantes.linhas = participantes.registros.length;
    const r = (id, texto, horas) => ({ id, sala_id: null, origem: ORIGEM, bloco: "Evoluze", tipo: "resultado", texto, created_at: horasAtras(horas) });
    const novos = [
      r(9001, "Rodada automática: 4 propostas enviadas; 1 falhou no login (captcha)", 30),
      r(9002, "Proposta respondida: Workana — Projeto 1 de exemplo — pediu call", 3),
      r(9003, "Proposta fechada: Workana — Projeto 2 de exemplo — R$ 1.200/mês", 26),
      ...Array.from({ length: 6 }, (_, i) => r(9010 + i, `Proposta enviada: Workana — Projeto ${i} de exemplo — R$ 500${i === 0 ? " | PDF: sim" : ""}`, i < 2 ? 1 : 24 * i)),
    ];
    const regs = tabelas.cerebro_registros;
    regs.registros = [...novos, ...regs.registros].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    regs.linhas = regs.registros.length;

    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    const erros = ouvirErros(pagina);
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    const boneco = pagina.locator('.boneco[data-boneco="90"]');
    await boneco.waitFor();
    const cor = await boneco.locator(".termometro-cabeca").getAttribute("data-termometro");
    confere("na cabeça, o termômetro pela taxa de resposta (menos de 20 enviadas: aprendendo)", cor === "aprendendo", String(cor));
    await boneco.click();
    const painel = pagina.locator('[data-painel-boneco="90"] [data-desempenho]');
    await painel.waitFor();
    const texto = await painel.innerText();
    confere("última rodada com data, texto e o problema marcado", /Última rodada/i.test(texto) && texto.includes("falhou no login") && (await painel.locator('[data-rodada="problema"]').count()) === 1, texto.slice(0, 200));
    const hora = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    const aviso = await painel.locator("[data-nao-rodou]").count();
    confere("aviso vermelho “Não rodou hoje” só depois das 10h sem rodada no dia", hora >= 10 ? aviso === 1 : aviso === 0, `hora ${hora}, aviso ${aviso}`);
    const cab = await painel.locator("thead").innerText();
    const linhas = await painel.locator("tbody tr").allInnerTexts();
    confere("tabela Hoje | 7 dias | 30 dias com enviadas, respondidas, calls, fechadas e R$ fechado/mês", /Hoje[\s\S]*7 dias[\s\S]*30 dias/.test(cab) && linhas.length === 6 && /Enviadas\s+2\s+6\s+6/.test(linhas[0]) && /R\$ fechado\/mês/.test(linhas[4]), linhas.join(" | "));
    const pdf = await painel.locator("[data-com-pdf]").innerText();
    confere("linha Com PDF com o percentual, sem meta na Workana", /Com PDF\s+1 \(50%\)\s+1 \(17%\)\s+1 \(17%\)/.test(pdf) && !/meta/.test(pdf) && (await painel.locator("[data-com-pdf] [data-pdf]").count()) === 0, pdf);
    const aberto = await painel.locator("[data-em-aberto] dd").innerText();
    confere("em aberto: enviadas sem resposta, perda ou fechamento", aberto.trim() === "4", aberto);
    confere("taxa de resposta contra a meta de 10%, cinza com menos de 20 enviadas", (await painel.locator('[data-taxa="aprendendo"]').count()) === 1 && /17%/.test(await painel.locator("[data-taxa] dd").innerText()));
    confere("meta de volume na semana (6 de 5: verde)", (await painel.locator('[data-volume="verde"]').count()) === 1);
    confere("gráfico de barras com 14 dias", (await painel.locator(".pd-barra").count()) === 14);
    await pagina.waitForTimeout(600);
    const larg = await pagina.locator('[data-painel-boneco="90"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, dir: el.getBoundingClientRect().right, tela: innerWidth }));
    confere("o painel cabe na tela, sem rolar de lado", larg.sw <= larg.cw + 1 && larg.dir <= larg.tela + 1, JSON.stringify(larg));
    await pagina.screenshot({ path: captura("e3-painel-desempenho") });
    await pagina.keyboard.press("Escape");
    await pagina.locator('[data-gerenciar="Aquisição"]').click();
    const det = pagina.locator('[data-detalhe-sala="Aquisição"]');
    await det.waitFor();
    const placa = await det.innerText();
    confere("detalhe da sala: enviadas na semana, taxa da sala e fechado no mês", /enviadas pelos bonecos de proposta na semana\s*6/.test(placa) && /taxa de resposta da sala \(30 dias\)\s*17%/.test(placa) && /fechado no mês \(R\$ por mês\)\s*R\$\s*1\.200,00/.test(placa), placa.replace(/\n/g, " | ").slice(0, 600));
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });
};
