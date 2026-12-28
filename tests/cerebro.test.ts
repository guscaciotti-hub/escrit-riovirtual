import { describe, expect, it } from "vitest";
import { montarRetrato } from "@/lib/cerebro";
import type { ConfigCerebro } from "@/lib/config-cerebro";
import { listarSalas } from "@/lib/salas";
import { criarBancoFalso, type TabelaFalsa } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo: números e datas inventados para o teste.
const AGORA = new Date("2026-12-26T11:07:34Z"); // 08:07 em São Paulo

const CONFIG: ConfigCerebro = {
  centro: "Direção",
  vivoAteDias: 7,
  areas: [
    {
      id: "financeiro",
      nome: "Financeiro",
      tabelas: [
        { tabela: "t_faturas", nome: "Faturas", data: "c_criado", grande: false },
        { tabela: "t_metas", nome: "Metas", data: "c_criado", grande: false },
      ],
    },
    {
      id: "prospeccao",
      nome: "Prospecção",
      tabelas: [
        { tabela: "t_envios", nome: "Envios de prospecção", data: "c_enviado", grande: false },
        { tabela: "t_empresas", nome: "Base de empresas (CNPJ)", data: "c_atualizado", grande: true },
      ],
    },
    {
      id: "operacao",
      nome: "Operação",
      tabelas: [
        { tabela: "t_checklists", nome: "Checklists", data: null, grande: false },
        { tabela: "t_pedidos", nome: "Pedidos", data: "c_criado", grande: false },
      ],
    },
  ],
};

const TABELAS = (): Record<string, TabelaFalsa> => ({
  t_faturas: { linhas: 108, datas: { c_criado: "2026-12-19T12:00:00+00:00" } }, // 7 dias: ainda viva
  t_metas: { linhas: 1, datas: { c_criado: "2026-12-18T12:00:00+00:00" } }, // 8 dias: parada
  t_envios: { linhas: 5820, datas: { c_enviado: "2026-12-26T02:00:00+00:00" } }, // 23:00 de ontem em São Paulo
  t_empresas: { linhas: 241034, estimativa: 240100, datas: { c_atualizado: "2026-06-12T15:00:00+00:00" }, atrasoDataMs: 40 },
  t_checklists: { linhas: 250 },
  t_pedidos: { linhas: 0, datas: { c_criado: null } },
});

function montar(tabelas = TABELAS()) {
  const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
  return { banco, acesso: { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar } };
}

describe("retrato do Cérebro", () => {
  it("monta áreas, totais, datas e o sinal de vivo", async () => {
    const { acesso } = montar();
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    const r = lido.retrato;

    expect(r).toMatchObject({
      lidoEm: "2026-12-26T11:07:34.000Z",
      lidoEmHora: "08:07",
      centro: "Direção",
      vivoAteDias: 7,
      totalGeral: 108 + 1 + 5820 + 240100 + 250 + 0,
      aproximado: true,
      totalTabelas: 6,
      tabelasVivas: 2,
      tabelasComErro: 0,
    });
    expect(r.areas.map((a) => [a.id, a.nome, a.total, a.aproximado, a.vivas, a.comErro])).toEqual([
      ["financeiro", "Financeiro", 109, false, 1, 0],
      ["prospeccao", "Prospecção", 245920, true, 1, 0],
      ["operacao", "Operação", 250, false, 0, 0],
    ]);

    const [faturas, metas] = r.areas[0]!.tabelas;
    expect(faturas).toEqual({
      chave: "financeiro:0", nome: "Faturas", total: 108, aproximado: false, temData: true,
      ultimaData: "2026-12-19T12:00:00.000Z", dataTexto: "19 dez 2026", haQuanto: "há 7 dias", diasDesde: 7,
      vivo: true, dataPendente: false, erro: null, erroData: null,
    });
    expect(metas).toMatchObject({ chave: "financeiro:1", diasDesde: 8, haQuanto: "há 8 dias", vivo: false });

    const [envios, empresas] = r.areas[1]!.tabelas;
    expect(envios).toMatchObject({ dataTexto: "25 dez 2026", haQuanto: "ontem", diasDesde: 1, vivo: true });
    expect(empresas).toEqual({
      chave: "prospeccao:1", nome: "Base de empresas (CNPJ)", total: 240100, aproximado: true, temData: true,
      ultimaData: null, dataTexto: null, haQuanto: null, diasDesde: null, vivo: false, dataPendente: true, erro: null, erroData: null,
    });

    const [checklists, pedidos] = r.areas[2]!.tabelas;
    expect(checklists).toMatchObject({ total: 250, temData: false, ultimaData: null, vivo: false, dataPendente: false, erro: null });
    expect(pedidos).toMatchObject({ total: 0, temData: true, ultimaData: null, dataTexto: null, vivo: false, erro: null });
  });

  it("entrega depois a data da tabela grande", async () => {
    const { acesso } = montar();
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    expect(lido.datasTardias).not.toBeNull();
    expect(await lido.datasTardias).toEqual([
      { chave: "prospeccao:1", ultimaData: "2026-06-12T15:00:00.000Z", dataTexto: "12 jun 2026", haQuanto: "há 6 meses", diasDesde: 197, vivo: false, erro: null },
    ]);
  });

  it("a data tardia nunca rejeita: falha vira texto", async () => {
    const tabelas = TABELAS();
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
    const buscar = (async (url: Parameters<typeof fetch>[0], opcoes?: RequestInit) => {
      const prefer = new Headers(opcoes?.headers).get("prefer");
      if (String(url).includes("/t_empresas") && !prefer) throw new DOMException("demorou", "TimeoutError");
      return banco.buscar(url, opcoes);
    }) as typeof fetch;
    const lido = await montarRetrato({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar }, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    expect(lido.retrato.areas[1]!.tabelas[1]).toMatchObject({ total: 240100, dataPendente: true, erro: null });
    expect(await lido.datasTardias).toEqual([
      { chave: "prospeccao:1", ultimaData: null, dataTexto: null, haQuanto: null, diasDesde: null, vivo: false, erro: "Não foi possível ler a data." },
    ]);
  });

  it("sem tabela grande não sobra nada pendente", async () => {
    const { acesso } = montar();
    const semGrande: ConfigCerebro = { ...CONFIG, areas: CONFIG.areas.filter((a) => a.id !== "prospeccao") };
    const lido = await montarRetrato(acesso, semGrande, AGORA);
    expect(lido.ok && lido.datasTardias).toBeNull();
  });

  it("isola o erro de uma tabela: o resto continua aparecendo", async () => {
    const tabelas = TABELAS();
    delete tabelas.t_metas;
    tabelas.t_envios = { linhas: 5820, datas: { c_outro: "2026-12-25T10:00:00+00:00" } };
    const { acesso } = montar(tabelas);
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    const r = lido.retrato;
    expect(r.tabelasComErro).toBe(2);
    expect(r.areas[0]).toMatchObject({ total: 108, comErro: 1, vivas: 1 });
    expect(r.areas[0]!.tabelas[1]).toMatchObject({ total: null, vivo: false, erro: "Tabela não encontrada no banco. Confira o nome no arquivo de áreas." });
    expect(r.areas[1]!.tabelas[0]).toMatchObject({ total: null, erro: "A coluna de data configurada não existe nesta tabela." });
    expect(r.totalGeral).toBe(108 + 240100 + 250);
  });

  it("área em que nenhuma tabela pôde ser lida fica sem total, nunca com zero", async () => {
    const tabelas = TABELAS();
    delete tabelas.t_checklists;
    delete tabelas.t_pedidos;
    const { acesso } = montar(tabelas);
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    const r = lido.retrato;
    expect(r.areas[2]).toMatchObject({ nome: "Operação", total: null, aproximado: false, vivas: 0, comErro: 2 });
    expect(r.totalGeral).toBe(108 + 1 + 5820 + 240100);
    expect(r.tabelasComErro).toBe(2);
    // Área com tabela lida e vazia continua com zero de verdade.
    const soVazia = TABELAS();
    delete soVazia.t_checklists;
    const outra = await montarRetrato(montar(soVazia).acesso, CONFIG, AGORA);
    expect(outra.ok && outra.retrato.areas[2]).toMatchObject({ total: 0, comErro: 1 });
  });

  it("se o total da tabela grande falha, a data dela não fica pendente", async () => {
    const tabelas = TABELAS();
    delete tabelas.t_empresas;
    const { acesso } = montar(tabelas);
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    expect(lido.retrato.areas[1]!.tabelas[1]).toMatchObject({ total: null, dataPendente: false, aproximado: false });
    expect(lido.datasTardias).toBeNull();
  });

  it("chave recusada em tudo vira uma falha geral, sem números", async () => {
    const banco = criarBancoFalso("sb_secret_outra_chave_0000", TABELAS());
    const lido = await montarRetrato({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, CONFIG, AGORA);
    expect(lido).toMatchObject({ ok: false, falha: { tipo: "chave-recusada", tentadoEmHora: "08:07" } });
    expect(JSON.stringify(lido)).not.toContain(CHAVE_SECRETA_NOVA);
    expect(JSON.stringify(lido)).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("banco fora do ar vira falha geral de conexão", async () => {
    const buscar = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const lido = await montarRetrato({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar }, CONFIG, AGORA);
    expect(lido).toMatchObject({ ok: false, falha: { tipo: "sem-conexao", tentadoEmHora: "08:07" } });
  });

  // Um banco que aceita o pedido e nunca responde: só termina quando o pedido é cortado.
  function pendurar(quais: (url: string) => boolean) {
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, TABELAS());
    let pedidos = 0;
    const buscar = (async (url: Parameters<typeof fetch>[0], opcoes?: RequestInit) => {
      pedidos++;
      if (!quais(String(url))) return banco.buscar(url, opcoes);
      return await new Promise<Response>((_, rejeitar) => {
        const sinal = opcoes?.signal;
        if (!sinal) throw new Error("pedido sem limite de tempo");
        if (sinal.aborted) rejeitar(sinal.reason);
        else sinal.addEventListener("abort", () => rejeitar(sinal.reason), { once: true });
      });
    }) as typeof fetch;
    return { acesso: { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar }, contar: () => pedidos };
  }

  it("com o banco sem responder, a leitura inteira para no prazo, mesmo com fila", async () => {
    // Quarenta e nove tabelas em levas de dez: sem o prazo único, seriam cinco esperas seguidas.
    const muitas: ConfigCerebro = {
      ...CONFIG,
      areas: [{ id: "tudo", nome: "Tudo", tabelas: Array.from({ length: 49 }, (_, i) => ({ tabela: `t_${i}`, nome: `Tabela ${i}`, data: "c_criado", grande: false })) }],
    };
    const { acesso, contar } = pendurar(() => true);
    const inicio = Date.now();
    const lido = await montarRetrato(acesso, muitas, AGORA, 200);
    const demorou = Date.now() - inicio;
    expect(demorou).toBeGreaterThanOrEqual(190);
    expect(demorou).toBeLessThan(700);
    expect(lido).toMatchObject({ ok: false, falha: { tipo: "sem-conexao", detalhes: ["O banco demorou demais para responder.", expect.any(String)] } });
    expect(contar()).toBe(10); // a primeira leva; quem estava na fila nem chega a pedir
  });

  it("com parte do banco sem responder, mostra o que chegou e marca o resto como não lido", async () => {
    const { acesso } = pendurar((url) => url.includes("/t_envios") || (url.includes("/t_empresas") && url.includes("c_atualizado")));
    const inicio = Date.now();
    const lido = await montarRetrato(acesso, CONFIG, AGORA, 200);
    expect(Date.now() - inicio).toBeLessThan(700);
    if (!lido.ok) throw new Error("não era para falhar");
    expect(lido.retrato.areas[1]!.tabelas[0]).toMatchObject({ total: null, erro: "O banco demorou demais para responder." });
    expect(lido.retrato.areas[1]!.tabelas[1]).toMatchObject({ total: 240100, dataPendente: true, erro: null });
    expect(lido.retrato).toMatchObject({ totalGeral: 108 + 1 + 240100 + 250, tabelasComErro: 1 });
    // A data lenta também respeita o prazo e vira aviso, sem segurar a página.
    expect(await lido.datasTardias).toMatchObject([{ chave: "prospeccao:1", ultimaData: null, erro: "Não foi possível ler a data." }]);
    expect(Date.now() - inicio).toBeLessThan(700);
  });

  it("só lê: nenhum pedido de escrita, e um pedido por tabela mais a data lenta", async () => {
    const { banco, acesso } = montar();
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (lido.ok) await lido.datasTardias;
    expect(banco.escritas()).toEqual([]);
    expect(banco.pedidos.map((p) => `${p.metodo} ${p.tabela} ${p.prefer ?? "-"}`).sort()).toEqual([
      "GET t_empresas -",
      "GET t_envios count=exact",
      "GET t_faturas count=exact",
      "GET t_metas count=exact",
      "GET t_pedidos count=exact",
      "HEAD t_checklists count=exact",
      "HEAD t_empresas count=planned",
    ]);
  });

  it("o que vai para a tela não contém nome técnico de tabela nem de coluna", async () => {
    const { acesso } = montar();
    const lido = await montarRetrato(acesso, CONFIG, AGORA);
    if (!lido.ok) throw new Error("não era para falhar");
    const texto = JSON.stringify([lido.retrato, await lido.datasTardias]);
    for (const tecnico of ["t_faturas", "t_metas", "t_envios", "t_empresas", "t_checklists", "t_pedidos", "c_criado", "c_enviado", "c_atualizado"]) {
      expect(texto, tecnico).not.toContain(tecnico);
    }
  });

  it("cada abertura lê de novo: nada fica guardado entre duas leituras", async () => {
    const tabelas = TABELAS();
    const { banco, acesso } = montar(tabelas);
    const antes = await montarRetrato(acesso, CONFIG, AGORA);
    tabelas.t_faturas!.linhas = 109;
    const depois = await montarRetrato(acesso, CONFIG, new Date(AGORA.getTime() + 60_000));
    if (!antes.ok || !depois.ok) throw new Error("não era para falhar");
    expect(antes.retrato.areas[0]!.tabelas[0]!.total).toBe(108);
    expect(depois.retrato.areas[0]!.tabelas[0]!.total).toBe(109);
    expect(depois.retrato.lidoEmHora).toBe("08:08");
    expect(banco.pedidos.filter((p) => p.tabela === "t_faturas")).toHaveLength(2);
  });
});

describe("lista de salas", () => {
  const SALAS = [
    { id: 1, nome: "Teste Odonto", estado: "aberta", canal: null, ordem: 1, arquivada: false },
    { id: 2, nome: "Evoluze Local", estado: "parcial", canal: "whatsapp", ordem: 2, arquivada: false },
  ];

  it("lê só as colunas da lista, na ordem certa, sem as arquivadas, com as pendências de cada sala", async () => {
    const ITENS = [
      { id: 1, sala_id: 2, tipo: "falta", resolvido: false },
      { id: 2, sala_id: 2, tipo: "falta", resolvido: false },
      { id: 3, sala_id: 2, tipo: "falta", resolvido: true },
      { id: 4, sala_id: 1, tipo: "definido", resolvido: false },
    ];
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, { cerebro_salas: { linhas: 2, registros: SALAS }, cerebro_itens: { linhas: 4, registros: ITENS } });
    const lido = await listarSalas({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    expect(lido).toEqual({
      ok: true,
      lidoEmHora: "08:07",
      salas: [
        { id: 1, nome: "Teste Odonto", estado: "aberta", canal: null, etapa: null, pendencias: 0 },
        { id: 2, nome: "Evoluze Local", estado: "parcial", canal: "whatsapp", etapa: null, pendencias: 2 },
      ],
    });
    expect(banco.pedidos).toEqual([
      expect.objectContaining({
        metodo: "GET",
        tabela: "cerebro_salas",
        consulta: { arquivada: "is.false", select: "id,nome,estado,canal,etapa", order: "ordem.asc,id.asc", limit: "200" },
        prefer: null,
      }),
      expect.objectContaining({ metodo: "GET", tabela: "cerebro_itens", consulta: { tipo: "eq.falta", resolvido: "is.false", select: "sala_id", order: "id.asc", limit: "5000" } }),
    ]);
    expect(banco.escritas()).toEqual([]);
  });

  it("ignora linha fora do formato e traduz falha", async () => {
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_salas: { linhas: 3, registros: [...SALAS, { id: "x", nome: 5, estado: "inventado", canal: null }] },
    });
    const lido = await listarSalas({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    expect(lido.ok && lido.salas.map((s) => s.id)).toEqual([1, 2]);
    const semTabela = criarBancoFalso(CHAVE_SECRETA_NOVA, {});
    const falhou = await listarSalas({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: semTabela.buscar }, AGORA);
    expect(falhou).toMatchObject({ ok: false, falha: { tipo: "sem-conexao", tentadoEmHora: "08:07" } });
  });
});
