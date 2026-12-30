// Painel do Agente Muse Instagram na Aquisição (Exemplo ilustrativo).
import { confereRodadaDeHoje, captura, comSitePronto, entrar, ouvirErros } from "./apoio.mjs";

const ORIGEM = "Agente Muse Instagram";
const horasAtras = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

export const instagram = async ({ navegador, placar, porta }) => {
  await comSitePronto({ porta }, async (cenario) => {
    const { confere } = placar;
    const { BASE, tabelas } = cenario;
    placar.secao("Painel do Agente Muse Instagram");
    const participantes = tabelas.cerebro_participantes;
    participantes.registros.push({ id: 95, nome: ORIGEM, sala: "Aquisição", mesa: null, bloco_id: null, origem: ORIGEM, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: 95, salas_convidado: [], arquivado: false });
    participantes.linhas = participantes.registros.length;
    const r = (id, texto, horas) => ({ id, sala_id: null, origem: ORIGEM, bloco: "Evoluze", tipo: "resultado", texto, created_at: horasAtras(horas) });
    const novos = [
      r(9201, "Rodada automática: Instagram — 6 abordagens; 1 perfil bloqueou mensagens", 30),
      ...Array.from({ length: 6 }, (_, i) => r(9210 + i, `Abordagem enviada: Instagram — @perfil${i} — ${i < 4 ? "implante dentário" : "estética facial"}`, i < 3 ? 1 : 24 * 3)),
      r(9220, "Proposta respondida: Instagram — @perfil0", 0.5),
      r(9221, "Proposta respondida: Instagram — @perfil5", 0.5),
      r(9222, "Call agendada: Instagram — @perfil0", 0.4),
      r(9223, "Proposta fechada: Instagram — @perfil0 — R$2.000/mês", 0.3),
      r(9224, "Proposta perdida: Instagram — @perfil5", 0.3),
    ];
    const regs = tabelas.cerebro_registros;
    regs.registros = [...novos, ...regs.registros].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    regs.linhas = regs.registros.length;

    const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
    const pagina = await contexto.newPage();
    const erros = ouvirErros(pagina);
    await entrar(pagina, BASE);
    await pagina.goto(`${BASE}/escritorio`);
    const boneco = pagina.locator('.boneco[data-boneco="95"]');
    await boneco.waitFor();
    const cor = await boneco.locator(".termometro-cabeca").getAttribute("data-termometro");
    confere("termômetro na cabeça pela taxa de resposta (menos de 20 abordagens: aprendendo)", cor === "aprendendo", String(cor));
    await boneco.click();
    const painel = pagina.locator('[data-painel-boneco="95"] [data-instagram]');
    await painel.waitFor();
    const cab = (await painel.locator("thead").innerText()).replace(/\s+/g, " ").trim();
    confere("colunas Hoje | 7 dias | 30 dias | Total", cab === "Hoje 7 dias 30 dias Total", cab);
    const linha = async (k) => (await painel.locator(`[data-linha="${k}"]`).innerText()).replace(/\s+/g, " ").trim();
    confere("abordagens por período", (await linha("abordagens")) === "Abordagens 3 6 6 6", await linha("abordagens"));
    confere("odonto × outras nas abordagens", (await linha("abordagens-odonto")) === "· Odonto 3 4 4 4" && (await linha("abordagens-outras")) === "· Outras 0 2 2 2", `${await linha("abordagens-odonto")} | ${await linha("abordagens-outras")}`);
    confere("a resposta segue o segmento da abordagem da mesma pessoa", (await linha("respostas-odonto")).endsWith("1 1 1 1") && (await linha("respostas-outras")).endsWith("1 1 1 1"));
    confere("diagnósticos, fechadas, sem interesse e R$", (await linha("diagnosticos")).endsWith("1 1 1 1") && (await linha("sem-interesse")).endsWith("1 1 1 1") && /R\$\s2\.000$/.test(await linha("reais")));
    const taxas = (await painel.locator(".pd-taxas").innerText()).replace(/\s+/g, " ");
    confere("taxas de resposta (total e por segmento) e de diagnóstico", /abordagens · meta 10% .*33%/.test(taxas) && /Odonto 25%/.test(taxas) && /Outras especialidades 50%/.test(taxas) && /Diagnóstico.*50%/.test(taxas), taxas);
    const rodada = painel.locator('[data-rodada-de="Instagram"]');
    confere("última rodada com o problema marcado", (await rodada.getAttribute("data-rodada")) === "problema" && (await rodada.innerText()).includes("bloqueou mensagens"));
    const sp = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date());
    const hora = Number(sp.find((p) => p.type === "hour").value);
    const util = !["Sat", "Sun"].includes(sp.find((p) => p.type === "weekday").value);
    void [hora, util];
    // o registro mais novo é de 0,3h atrás
    // a única rodada é de 30h atrás: "Aguardando roda", mesmo com registros de hoje
    await confereRodadaDeHoje(confere, pagina.locator('[data-painel-boneco="95"]'), "topo do painel: “Última rodada: hoje HH:MM” ou “Aguardando roda”", 30);
    await pagina.waitForTimeout(600);
    const larg = await pagina.locator('[data-painel-boneco="95"]').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    confere("o painel cabe na largura, sem rolar de lado", larg.sw <= larg.cw + 1, JSON.stringify(larg));
    await pagina.screenshot({ path: captura("e3-painel-instagram") });
    confere("nenhum erro no console", erros.length === 0, erros.join(" | "));
    await contexto.close();
  });
};
