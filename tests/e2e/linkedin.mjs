// Painel do Agente LinkedIn Parceiros na Aquisição (Exemplo ilustrativo).
import { confereRodadaDeHoje, captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const ORIGEM = "Agente LinkedIn Parceiros";
const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const linkedin = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Painel do Agente LinkedIn Parceiros");
    const participantes = tabelas.cerebro_participantes;
    const base = { sala: "Aquisição", mesa: null, bloco_id: null, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, salas_convidado: [], arquivado: false };
    participantes.registros.push({ ...base, id: 93, nome: "Automação LinkedIn", origem: "Automação LinkedIn", ordem: 93 }, { ...base, id: 92, nome: ORIGEM, origem: ORIGEM, ordem: 94 });
    participantes.linhas = participantes.registros.length;
    const r = (id, texto, horas) => ({ id, sala_id: null, origem: ORIGEM, bloco: "Evoluze", tipo: "resultado", texto, created_at: horasAtras(horas) });
    const novos = [
      r(9101, "Rodada automática: LinkedIn — 10 convites enviados, 3 aceites novos", 30),
      ...Array.from({ length: 10 }, (_, i) => r(9110 + i, `Convite enviado: LinkedIn — Pessoa ${i}`, i < 4 ? 1 : 24 * 3)),
      ...Array.from({ length: 4 }, (_, i) => r(9130 + i, `Convite aceito: LinkedIn — Pessoa ${i}`, 2)),
      r(9140, "Mensagem enviada: LinkedIn — Pessoa 1 (toque 1)", 2),
      r(9141, "Mensagem enviada: LinkedIn — Pessoa 2 (toque 2)", 26),
      r(9142, "PDF enviado: LinkedIn — Pessoa 1", 2),
      r(9143, "Proposta respondida: LinkedIn — Pessoa 1", 2),
      r(9144, "Call agendada: LinkedIn — Pessoa 1", 2),
      r(9145, "Proposta fechada: LinkedIn — Pessoa 1 — R$1.500/mês", 50),
    ];
    const regs = tabelas.cerebro_registros;
    regs.registros = [...novos, ...regs.registros].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    regs.linhas = regs.registros.length;

    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    const erros = ouvirErros(pagina);
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    const boneco = pagina.locator('.boneco[data-boneco="92"]');
    await boneco.waitFor();
    const xs = await pagina.locator('.boneco[data-boneco="92"], .boneco[data-boneco="93"]').evaluateAll((els) => els.map((e) => [e.dataset.boneco, e.getBoundingClientRect().top, e.getBoundingClientRect().left]));
    const [ag, au] = [xs.find((x) => x[0] === "92"), xs.find((x) => x[0] === "93")];
    confere("o agente senta antes do boneco antigo (primeiras mesas)", ag[1] < au[1] || (ag[1] === au[1] && ag[2] < au[2]), JSON.stringify(xs));
    const cor = await boneco.locator(".termometro-cabeca").getAttribute("data-termometro");
    confere("termômetro na cabeça pela taxa de resposta (menos de 20 aceites: aprendendo)", cor === "aprendendo", String(cor));
    await boneco.click();
    const painel = pagina.locator('[data-painel-boneco="92"] [data-linkedin]');
    await painel.waitFor();
    const cab = (await painel.locator("thead").innerText()).replace(/\s+/g, " ").trim();
    confere("colunas Hoje | 7 dias | 30 dias | Total", cab === "Hoje 7 dias 30 dias Total", cab);
    const linha = async (k) => (await painel.locator(`[data-linha="${k}"]`).innerText()).replace(/\s+/g, " ").trim();
    const conv = await linha("convites");
    const msg = await linha("mensagens");
    confere("convites hoje, 7 dias, 30 dias e total", conv === "Convites 4 10 10 10", conv);
    confere("mensagens separadas por toque", msg === "Mensagens 1 2 2 2" && (await linha("toque-1")) === "· toque 1 1 1 1 1" && (await linha("toque-2")) === "· toque 2 0 1 1 1", msg);
    confere("R$ fechado/mês", /R\$\s1\.500$/.test(await linha("reais")));
    const rotulos = await painel.locator("tbody th").allInnerTexts();
    confere("as oito linhas na ordem", rotulos.join("|") === "Convites|Aceites|Mensagens|· toque 1|· toque 2|· toque 3|PDFs|Respostas|Calls|Fechadas|R$ fechado/mês", rotulos.join("|"));
    const taxas = (await painel.locator(".pd-taxas").innerText()).replace(/\s+/g, " ");
    confere("taxas de aceite, resposta e call", /aceite.*40%/.test(taxas) && /resposta.*25%/.test(taxas) && /Call.*100%/.test(taxas), taxas);
    const rodada = painel.locator('[data-rodada-de="LinkedIn"]');
    confere("última rodada com data e texto", (await rodada.innerText()).includes("10 convites enviados"));
    const sp = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date());
    const hora = Number(sp.find((p) => p.type === "hour").value);
    const util = !["Sat", "Sun"].includes(sp.find((p) => p.type === "weekday").value);
    void [hora, util];
    // o registro mais novo é de 1h atrás
    // a única rodada é de 30h atrás: "Aguardando roda", mesmo com registros de hoje
    await confereRodadaDeHoje(confere, pagina.locator('[data-painel-boneco="92"]'), "topo do painel: “Última rodada: hoje HH:MM” ou “Aguardando roda”", 30);
    await pagina.waitForTimeout(600);
    const larg = await pagina.locator('[data-painel-boneco="92"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    confere("o painel cabe na largura, sem rolar de lado", larg.sw <= larg.cw + 1, JSON.stringify(larg));
    await pagina.screenshot({ path: captura("e3-painel-linkedin") });
    await pagina.keyboard.press("Escape");
    await pagina.locator('.boneco[data-boneco="93"]').click();
    await pagina.locator('[data-painel-boneco="93"]').waitFor();
    confere("o boneco antigo continua sem o painel novo", (await pagina.locator('[data-painel-boneco="93"] [data-linkedin]').count()) === 0);
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });
};
