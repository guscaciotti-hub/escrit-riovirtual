import { describe, expect, it } from "vitest";
import { buscarNoCerebro, lerConteudoDaArea, limparTermo } from "@/lib/conteudo-areas";
import { formatarDinheiro } from "@/lib/formato";
import { alterar, apagar, inserir } from "@/lib/postgrest-escrita";
import { linhaDeResumo, resumoParaDirecao } from "@/lib/sala-texto";
import { lerSalaCompleta } from "@/lib/salas";
import type { BlocoConteudo, SalaCompleta } from "@/lib/tipos";
import { criarBancoFalso, type TabelaFalsa } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

const AGORA = new Date("2026-12-26T11:07:34Z"); // 08:07 de 26/12 em São Paulo

function montar(tabelas: Record<string, TabelaFalsa>) {
  const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
  return { banco, acesso: { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar } };
}
const tabela = (registros: Record<string, unknown>[], gravavel = false): TabelaFalsa => ({ linhas: registros.length, registros, gravavel });

describe("escrita no banco", () => {
  it("só grava nas tabelas e colunas do escritório", () => {
    const { acesso } = montar({});
    // @ts-expect-error tabela do painel não está na lista
    expect(() => inserir(acesso, "clientes", { nome: "x" })).toThrow();
    expect(() => inserir(acesso, "cerebro_itens", { senha: "x" })).toThrow();
    expect(() => inserir(acesso, "cerebro_salas", { estado: "aberta" })).toThrow(); // salas não se criam pela tela
    expect(() => apagar(acesso, "cerebro_registros", 1)).toThrow(); // registros não se apagam
    expect(() => alterar(acesso, "cerebro_salas", 1, { nome: "x" })).toThrow(); // só o estado muda
    expect(() => alterar(acesso, "cerebro_itens", 0, { texto: "x" })).toThrow();
  });

  it("altera e apaga um registro só, pelo id", async () => {
    const { acesso, banco } = montar({ cerebro_itens: tabela([{ id: 1, texto: "a" }, { id: 2, texto: "b" }], true) });
    expect(await alterar(acesso, "cerebro_itens", 2, { texto: "B" })).toEqual({ ok: true });
    expect(await apagar(acesso, "cerebro_itens", 1)).toEqual({ ok: true });
    expect(banco.tabelas.cerebro_itens?.registros).toEqual([{ id: 2, texto: "B" }]);
    expect(banco.escritas().map((p) => [p.metodo, p.consulta])).toEqual([
      ["PATCH", { id: "eq.2" }],
      ["DELETE", { id: "eq.1" }],
    ]);
  });

  it("traduz a recusa do banco", async () => {
    const { acesso } = montar({ cerebro_itens: { ...tabela([], true), erroStatus: 400 } });
    expect(await inserir(acesso, "cerebro_itens", { texto: "x" })).toEqual({ ok: false, mensagem: "O banco não aceitou esse valor." });
  });
});

describe("sala", () => {
  const tabelas = () => ({
    cerebro_salas: tabela([
      { id: 1, nome: "Teste Odonto", estado: "parcial", canal: null, arquivada: false },
      { id: 2, nome: "Arquivada", estado: "aberta", canal: null, arquivada: true },
    ]),
    cerebro_itens: tabela([
      { id: 10, sala_id: 1, tipo: "falta", texto: "Preço do teste", ordem: 2, resolvido: false },
      { id: 11, sala_id: 1, tipo: "definido", texto: "Público: dentistas", ordem: 1, resolvido: true },
      { id: 12, sala_id: 1, tipo: "dentro", texto: "Página no ar", ordem: 3, resolvido: false },
      { id: 13, sala_id: 2, tipo: "falta", texto: "De outra sala", ordem: 1, resolvido: false },
    ]),
    cerebro_registros: tabela([
      { id: 5, sala_id: 1, tipo: "decisao", texto: "Começar pelo Meta", origem: "Direção", created_at: "2026-12-20T15:00:00+00:00" },
      { id: 6, sala_id: 1, tipo: "achado", texto: "CPL alto", origem: "Campanhas", created_at: "2026-12-25T15:00:00+00:00" },
    ]),
    cerebro_links: tabela([{ id: 1, sala_id: 1, titulo: "Site", url: "https://exemplo.com", tipo: "site", ordem: 1 }, { id: 2, sala_id: 1, titulo: "Ruim", url: "javascript:alert(1)", tipo: "site", ordem: 2 }]),
  });

  it("lê a sala com itens em ordem, registros do mais novo e só links seguros", async () => {
    const { acesso } = montar(tabelas());
    const lido = await lerSalaCompleta(acesso, 1, AGORA);
    if (!lido.ok || !lido.sala) throw new Error("devia ler");
    expect(lido.sala.itens.map((i) => i.id)).toEqual([11, 10, 12]);
    expect(lido.sala.registros.map((r) => [r.id, r.dia])).toEqual([
      [6, "25/12"],
      [5, "20/12"],
    ]);
    expect(lido.sala.links.map((l) => l.titulo)).toEqual(["Site"]);
    expect(linhaDeResumo(lido.sala)).toBe("Sala parcial · 1 decidido · 1 pendência · último registro em 25/12");
  });

  it("sala arquivada ou inexistente vem como null", async () => {
    const { acesso } = montar(tabelas());
    expect(await lerSalaCompleta(acesso, 2, AGORA)).toEqual({ ok: true, sala: null, lidoEmHora: "08:07" });
    expect(await lerSalaCompleta(acesso, 99, AGORA)).toEqual({ ok: true, sala: null, lidoEmHora: "08:07" });
  });

  it("monta o resumo para a Direção", () => {
    const sala: SalaCompleta = {
      id: 1,
      nome: "SaaS",
      canal: null,
      estado: "aberta",
      etapa: "ideia",
      itens: [
        { id: 1, tipo: "definido", texto: "Nome: Evoluze App", resolvido: true },
        { id: 2, tipo: "falta", texto: "Preço", resolvido: false },
        { id: 3, tipo: "falta", texto: "Já resolvido", resolvido: true },
      ],
      registros: [{ id: 1, tipo: "decisao", texto: "Nome: Evoluze App", origem: "x", quando: "", dia: "26/12" }],
      links: [],
    };
    const texto = resumoParaDirecao(sala, "https://escritorio/salas/1");
    expect(texto).toContain("SALA: SaaS");
    expect(texto).toContain("JÁ DECIDIDO\n- Nome: Evoluze App");
    expect(texto).toContain("FALTA DECIDIR (1)\n- Preço");
    expect(texto).not.toContain("Já resolvido");
    expect(texto).toContain("- 26/12 · decisão: Nome: Evoluze App");
    expect(texto).toContain("https://escritorio/salas/1");
  });
});

describe("conteúdo das áreas", () => {
  const destaques = (b: BlocoConteudo | undefined) => Object.fromEntries((b?.destaques ?? []).map((d) => [d.rotulo, d.valor]));

  it("financeiro: faturamento do mês, vencidas, a vencer e despesas do mês", async () => {
    const { acesso } = montar({
      faturas: tabela([
        { mes_referencia: "2026-12", valor: 1000, status: "recebido", paga: true, cliente_nome: "A", vencimento: "2026-12-10" },
        { mes_referencia: "2026-12", valor: 500.5, status: "pendente", paga: false, cliente_nome: "B", item: "Gestão", vencimento: "2026-12-20" },
        { mes_referencia: "2027-01", valor: 700, status: "pendente", paga: false, cliente_nome: "C", vencimento: "2027-01-01" },
        { mes_referencia: "2027-01", valor: 900, status: "pendente", paga: false, cliente_nome: "D", vencimento: "2027-01-10" },
      ]),
      despesas: tabela([
        { nome: "Aluguel", valor: 2000, ativo: true, dia_vencimento: 5, pago_meses: ["2026-12"] },
        { nome: "Notebook", valor: 300, ativo: true, dia_vencimento: 10, pago_meses: [], parcela_inicio: "2026-10", parcelas_total: 3 },
        { nome: "Parcela acabou", valor: 999, ativo: true, pago_meses: [], parcela_inicio: "2026-01", parcelas_total: 2 },
        { nome: "Inativa", valor: 50, ativo: false, pago_meses: [] },
      ]),
    });
    const lido = await lerConteudoDaArea(acesso, "financeiro", AGORA);
    if (!lido.ok) throw new Error(lido.mensagem);
    const [mes, vencidas, proximas, despesas] = lido.blocos;
    expect(destaques(mes)).toEqual({ faturado: "R$ 1.500,50", recebido: "R$ 1.000,00", "a receber": "R$ 500,50" });
    expect(vencidas?.linhas.map((l) => l.principal)).toEqual(["B"]);
    expect(vencidas?.linhas[0]?.alerta).toBe(true);
    expect(proximas?.linhas.map((l) => l.principal)).toEqual(["C"]); // D vence depois de 7 dias
    expect(despesas?.linhas.map((l) => l.principal)).toEqual(["Aluguel", "Notebook"]);
    expect(destaques(despesas)).toEqual({ total: "R$ 2.300,00", pago: "R$ 2.000,00", "falta pagar": "R$ 300,00" });
  });

  it("campanhas: gasto, leads e custo por lead por cliente, e contas paradas", async () => {
    const { acesso } = montar({
      metrics_daily: tabela([
        { account_id: "a1", date: "2026-12-24", spend: 100, results: 4, conversas: 0 },
        { account_id: "a1", date: "2026-12-25", spend: 50, results: 1, conversas: 2 },
        { account_id: "a2", date: "2026-12-25", spend: 30, results: 0, conversas: 0 },
        { account_id: "a1", date: "2026-12-01", spend: 999, results: 1, conversas: 0 },
      ]),
      accounts: tabela([
        { id: "a1", nome: "Conta 1", cliente_id: "c1", ativo: true, arquivado: false, last_sync: "2026-12-26T10:00:00+00:00" },
        { id: "a2", nome: "Conta 2", cliente_id: null, ativo: true, arquivado: false, last_sync: "2026-12-18T10:00:00+00:00" },
      ]),
      clientes: tabela([{ id: "c1", nome: "Clínica Sorriso" }]),
    });
    const lido = await lerConteudoDaArea(acesso, "campanhas", AGORA);
    if (!lido.ok) throw new Error(lido.mensagem);
    const [porCliente, atrasadas] = lido.blocos;
    expect(porCliente?.linhas.map((l) => [l.principal, l.valor, l.alerta])).toEqual([
      ["Clínica Sorriso", "R$ 150,00", false],
      ["Conta 2", "R$ 30,00", true],
    ]);
    expect(destaques(porCliente)).toEqual({ gasto: "R$ 180,00", leads: "5", "custo por lead": "R$ 36,00" });
    expect(atrasadas?.linhas.map((l) => l.principal)).toEqual(["Conta 2"]);
  });

  it("área que não pôde ser lida vira aviso, sem derrubar a tela", async () => {
    const { acesso } = montar({});
    expect(await lerConteudoDaArea(acesso, "financeiro", AGORA)).toEqual({ ok: false, mensagem: "Não deu para ler o banco agora. Tente de novo em instantes." });
    expect(await lerConteudoDaArea(acesso, "inventada", AGORA)).toEqual({ ok: false, mensagem: "Esta área ainda não tem conteúdo montado." });
  });

  it("chats: registros do mais novo, com a sala", async () => {
    const { acesso } = montar({
      cerebro_registros: tabela([
        { id: 1, tipo: "achado", texto: "Velho", origem: "x", sala_id: null, created_at: "2026-12-01T10:00:00+00:00" },
        { id: 2, tipo: "decisao", texto: "Novo", origem: "Direção", sala_id: 3, created_at: "2026-12-25T10:00:00+00:00" },
      ]),
      cerebro_salas: tabela([{ id: 3, nome: "EUA" }]),
    });
    const lido = await lerConteudoDaArea(acesso, "chats", AGORA);
    if (!lido.ok) throw new Error(lido.mensagem);
    expect(lido.blocos[0]?.linhas.map((l) => [l.principal, l.detalhe, l.href])).toEqual([
      ["Novo", "decisão · Direção · sala EUA", "/salas/3"],
      ["Velho", "achado · x", null],
    ]);
  });
});

describe("busca", () => {
  it("limpa o termo e recusa o que é curto ou longo demais", () => {
    expect(limparTermo("  odonto ")).toBe("odonto");
    expect(limparTermo("a*b,c(d)")).toBe("a b c d");
    expect(limparTermo("a")).toBeNull();
    expect(limparTermo("x".repeat(61))).toBeNull();
    expect(limparTermo(5)).toBeNull();
  });

  it("acha a palavra em registros, itens, clientes e campanhas, sem diferenciar maiúsculas", async () => {
    const { acesso, banco } = montar({
      cerebro_registros: tabela([{ texto: "Teste ODONTO aprovado", tipo: "decisao", origem: "x", sala_id: 1, created_at: "2026-12-25T10:00:00+00:00" }, { texto: "outra coisa", tipo: "achado", origem: "x", sala_id: null, created_at: "2026-12-25T10:00:00+00:00" }]),
      cerebro_itens: tabela([{ texto: "Público odonto", tipo: "falta", sala_id: 1, resolvido: false, updated_at: "2026-12-25T10:00:00+00:00" }]),
      cerebro_salas: tabela([{ id: 1, nome: "Teste Odonto" }]),
      clientes: tabela([{ nome: "Odonto Prime", status: "ativo", plataforma: "Meta", valor_mensal: 1500 }]),
      campaigns: tabela([{ nome: "[ODONTO] Leads", status: "ACTIVE", objetivo: "LEADS", account_id: "a1", created_at: "2026-12-01T00:00:00Z" }]),
      accounts: tabela([{ id: "a1", nome: "Conta Odonto" }]),
    });
    const lido = await buscarNoCerebro(acesso, "odonto", AGORA);
    if (!lido.ok) throw new Error(lido.mensagem);
    expect(lido.blocos.map((b) => [b.titulo, b.linhas.map((l) => l.principal)])).toEqual([
      ["Registros", ["Teste ODONTO aprovado"]],
      ["Itens de sala", ["Público odonto"]],
      ["Clientes", ["Odonto Prime"]],
      ["Campanhas", ["[ODONTO] Leads"]],
    ]);
    expect(banco.escritas()).toEqual([]);
    expect(formatarDinheiro(1500)).toBe("R$ 1.500,00");
  });
});
