// Painel de desempenho do Agente de Propostas da Aquisição: Workana | 99Freelas | Total (Exemplo ilustrativo).
import { confereRodadaDeHoje, captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const ORIGEM = "Agente de Propostas";
const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const desempenho = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Painel do Agente de Propostas");
    const participantes = tabelas.cerebro_participantes;
    const base = { sala: "Aquisição", mesa: null, bloco_id: null, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, salas_convidado: [] };
    participantes.registros.push({ ...base, id: 90, nome: "Agente de Propostas", origem: ORIGEM, ordem: 90, arquivado: false }, { ...base, id: 91, nome: "Agente Workana", origem: "Agente Workana", ordem: 91, arquivado: true });
    participantes.linhas = participantes.registros.length;
    const r = (id, texto, horas) => ({ id, sala_id: null, origem: ORIGEM, bloco: "Evoluze", tipo: "resultado", texto, created_at: horasAtras(horas) });
    const novos = [
      r(9001, "Rodada automática: Workana — 4 propostas enviadas; 1 falhou no login (captcha)", 30),
      r(9002, "Proposta respondida: Workana — Projeto 1 de exemplo — pediu call", 3),
      // no dia 1, 26 h atrás cai no mês anterior: o fechamento fica dentro do mês
      r(9003, "Proposta fechada: Workana — Projeto 2 de exemplo — R$ 1.200/mês", new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).endsWith("-01") ? 0.2 : 26),
      ...Array.from({ length: 6 }, (_, i) => r(9010 + i, `Proposta enviada: Workana — Projeto ${i} de exemplo — R$ 500`, i < 2 ? 1 : 24 * i)),
      ...Array.from({ length: 3 }, (_, i) => r(9020 + i, `Proposta enviada: 99Freelas — Trabalho ${i} de exemplo — R$ 700 | PDF: sim`, 2)),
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
    confere("boneco arquivado não aparece na sala", (await pagina.locator('.boneco[data-boneco="91"]').count()) === 0);
    const cor = await boneco.locator(".termometro-cabeca").getAttribute("data-termometro");
    confere("na cabeça, o termômetro pela taxa de resposta total (menos de 20 enviadas: aprendendo)", cor === "aprendendo", String(cor));
    await boneco.click();
    const painel = pagina.locator('[data-painel-boneco="90"] [data-desempenho]');
    await painel.waitFor();
    const hora = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    const rw = painel.locator('[data-rodada-de="Workana"]');
    const rn = painel.locator('[data-rodada-de="99Freelas"]');
    confere("última rodada de cada plataforma, com o problema marcado", (await rw.innerText()).includes("falhou no login") && (await rw.getAttribute("data-rodada")) === "problema" && (await rn.getAttribute("data-rodada")) === "nenhuma");
    void hora;
    // o registro mais novo da Workana é de 1h atrás; o da 99Freelas, de 2h atrás
    // a única rodada é de 30h atrás: "Aguardando roda"
    await confereRodadaDeHoje(confere, pagina.locator('[data-painel-boneco="90"]'), "topo do painel: “Última rodada: hoje HH:MM” ou “Aguardando roda”", 30);
    const cab = await painel.locator("thead").innerText();
    confere("colunas Workana | 99Freelas | Total", /Workana\s+99Freelas\s+Total/.test(cab), cab);
    const linha = async (k) => (await painel.locator(`[data-linha="${k}"]`).innerText()).replace(/\s+/g, " ");
    const lh = await linha("enviadas-hoje");
    const l30 = await linha("enviadas-30");
    const pdf = await linha("com-pdf");
    const taxa = await linha("taxa");
    confere("enviadas hoje, 7 e 30 dias por plataforma e no total", /2 3 5$/.test(lh) && /6 3 9$/.test(l30), `${lh} / ${l30}`);
    confere("com PDF e %, meta de 100% só na 99Freelas", /0 \(0%\) 3 \(100%\) 3 \(33%\)$/.test(pdf) && (await painel.locator('[data-linha="com-pdf"] td[data-cor="verde"]').count()) === 1 && (await painel.locator('[data-linha="com-pdf"] td[data-cor]').count()) === 1, pdf);
    confere("respondidas, calls, fechadas, R$, em aberto e taxa", /17% 0% 11%$/.test(taxa) && /R\$ 1\.200,00 R\$ 0,00 R\$ 1\.200,00$/.test(await linha("reais")) && /4 3 7$/.test(await linha("em-aberto")), `${taxa} | ${await linha("em-aberto")}`);
    confere("meta de volume e gráfico de 14 dias continuam", (await painel.locator("[data-volume]").count()) === 1 && (await painel.locator(".pd-barra").count()) === 14);
    await pagina.waitForTimeout(600);
    const larg = await pagina.locator('[data-painel-boneco="90"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    confere("o painel cabe na largura, sem rolar de lado", larg.sw <= larg.cw + 1, JSON.stringify(larg));
    await pagina.screenshot({ path: captura("e3-painel-desempenho") });
    await pagina.keyboard.press("Escape");
    await pagina.locator('[data-gerenciar="Aquisição"]').click();
    const det = pagina.locator('[data-detalhe-sala="Aquisição"]');
    await det.waitFor();
    const placa = await det.innerText();
    confere("detalhe da sala: enviadas na semana, taxa da sala e fechado no mês", /enviadas pelos bonecos de proposta na semana\s*9/.test(placa) && /taxa de resposta da sala \(30 dias\)\s*11%/.test(placa) && /fechado no mês \(R\$ por mês\)\s*R\$\s*1\.200,00/.test(placa), placa.replace(/\n/g, " | ").slice(0, 600));
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });
};
