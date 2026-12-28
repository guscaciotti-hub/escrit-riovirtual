import { describe, expect, it } from "vitest";
import { emParalelo, lerContagem, lerContagemEData, lerLinhas, lerTotalDoContentRange, lerUltimaData } from "@/lib/postgrest";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA, CHAVE_SERVICO_ANTIGA } from "./apoio/chaves";

const URL_BANCO = "https://projeto-de-teste.supabase.co";

function montar(chave = CHAVE_SECRETA_NOVA) {
  const banco = criarBancoFalso(chave, {
    faturas: { linhas: 108, datas: { created_at: "2026-12-17T14:03:00.123456+00:00" } },
    metas: { linhas: 1, datas: { created_at: "2026-07-21T10:00:00+00:00" } },
    vazia: { linhas: 0, datas: { created_at: null } },
    sem_valor: { linhas: 5, datas: { created_at: null } },
    checklists: { linhas: 250 },
    empresas: { linhas: 241034, estimativa: 240100, datas: { updated_at: "2026-06-12T08:00:00+00:00" }, atrasoDataMs: 30 },
    quebrada: { linhas: 3, erroStatus: 500 },
  });
  return { banco, acesso: { url: URL_BANCO, chave, buscar: banco.buscar } };
}

describe("leitura pelo PostgREST", () => {
  it("lê total exato e data mais recente num pedido só", async () => {
    const { banco, acesso } = montar();
    expect(await lerContagemEData(acesso, "faturas", "created_at")).toEqual({
      ok: true,
      valor: { total: 108, ultimaData: "2026-12-17T14:03:00.123456+00:00" },
    });
    expect(banco.pedidos).toEqual([
      {
        metodo: "GET",
        tabela: "faturas",
        consulta: { select: "created_at", order: "created_at.desc.nullslast", limit: "1" },
        prefer: "count=exact",
        apikey: CHAVE_SECRETA_NOVA,
        authorization: null,
        corpo: null,
      },
    ]);
  });

  it("entende tabela de uma linha, tabela vazia e coluna de data vazia", async () => {
    const { acesso } = montar();
    expect(await lerContagemEData(acesso, "metas", "created_at")).toEqual({ ok: true, valor: { total: 1, ultimaData: "2026-07-21T10:00:00+00:00" } });
    expect(await lerContagemEData(acesso, "vazia", "created_at")).toEqual({ ok: true, valor: { total: 0, ultimaData: null } });
    expect(await lerContagemEData(acesso, "sem_valor", "created_at")).toEqual({ ok: true, valor: { total: 5, ultimaData: null } });
  });

  it("conta sem ler linhas quando a tabela não tem data", async () => {
    const { banco, acesso } = montar();
    expect(await lerContagem(acesso, "checklists", false)).toEqual({ ok: true, valor: 250 });
    expect(banco.pedidos[0]).toMatchObject({ metodo: "HEAD", prefer: "count=exact", consulta: { select: "*", limit: "1" } });
  });

  it("usa a estimativa do banco na tabela grande e lê a data à parte, sem contar", async () => {
    const { banco, acesso } = montar();
    expect(await lerContagem(acesso, "empresas", true)).toEqual({ ok: true, valor: 240100 });
    expect(await lerUltimaData(acesso, "empresas", "updated_at")).toEqual({ ok: true, valor: "2026-06-12T08:00:00+00:00" });
    expect(banco.pedidos.map((p) => [p.metodo, p.prefer])).toEqual([["HEAD", "count=planned"], ["GET", null]]);
  });

  it("manda a chave antiga também em Authorization", async () => {
    const { banco, acesso } = montar(CHAVE_SERVICO_ANTIGA);
    expect((await lerContagem(acesso, "checklists", false)).ok).toBe(true);
    expect(banco.pedidos[0]).toMatchObject({ apikey: CHAVE_SERVICO_ANTIGA, authorization: `Bearer ${CHAVE_SERVICO_ANTIGA}` });
  });

  it("traduz os erros do banco sem citar tabela nem chave", async () => {
    const { acesso } = montar();
    const naoExiste = await lerContagemEData(acesso, "nao_existe", "created_at");
    expect(naoExiste).toMatchObject({ ok: false, erro: { tipo: "tabela-nao-encontrada" } });
    const colunaErrada = await lerContagemEData(acesso, "faturas", "criado_em");
    expect(colunaErrada).toMatchObject({ ok: false, erro: { tipo: "coluna-nao-encontrada" } });
    const quebrada = await lerContagem(acesso, "quebrada", false);
    expect(quebrada).toMatchObject({ ok: false, erro: { tipo: "resposta-inesperada" } });
    const semTabela = await lerContagem(acesso, "nao_existe", false);
    expect(semTabela).toMatchObject({ ok: false, erro: { tipo: "tabela-nao-encontrada" } });
    for (const r of [naoExiste, colunaErrada, quebrada, semTabela]) {
      const texto = JSON.stringify(r);
      expect(texto).not.toContain("nao_existe");
      expect(texto).not.toContain("faturas");
      expect(texto).not.toContain(CHAVE_SECRETA_NOVA);
      expect(texto).not.toContain("supabase.co");
    }
  });

  it("avisa quando a chave é recusada", async () => {
    const banco = criarBancoFalso("sb_secret_outra_chave_0000", { faturas: { linhas: 1, datas: { created_at: null } } });
    const r = await lerContagemEData({ url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, "faturas", "created_at");
    expect(r).toMatchObject({ ok: false, erro: { tipo: "chave-recusada" } });
  });

  it("separa queda de conexão de demora", async () => {
    const semRede = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await lerContagem({ url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: semRede }, "faturas", false)).toMatchObject({
      ok: false,
      erro: { tipo: "sem-conexao" },
    });
    const demorou = (async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }) as unknown as typeof fetch;
    expect(await lerContagem({ url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: demorou }, "faturas", false)).toMatchObject({
      ok: false,
      erro: { tipo: "tempo-esgotado" },
    });
  });

  it("deixa passar os erros internos do Next, que não são falha do banco", async () => {
    const interrompido = (async () => {
      throw Object.assign(new Error("render interrompido"), { digest: "HANGING_PROMISE_REJECTION" });
    }) as unknown as typeof fetch;
    await expect(lerContagem({ url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: interrompido }, "faturas", false)).rejects.toThrow("render interrompido");
  });

  it("pede sempre sem cache, sem seguir redirecionamento e com limite de tempo", async () => {
    const vistos: RequestInit[] = [];
    const espiao = (async (_url: unknown, opcoes?: RequestInit) => {
      vistos.push(opcoes ?? {});
      return new Response("[]", { status: 200, headers: { "content-range": "*/0" } });
    }) as unknown as typeof fetch;
    const acesso = { url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: espiao };
    await lerContagemEData(acesso, "faturas", "created_at");
    await lerContagem(acesso, "faturas", true);
    await lerUltimaData(acesso, "faturas", "created_at");
    await lerLinhas(acesso, "faturas", { select: "id", order: "id.asc", limit: 5 });
    expect(vistos).toHaveLength(4);
    for (const opcoes of vistos) {
      expect(opcoes.cache).toBe("no-store");
      expect(opcoes.redirect).toBe("error");
      expect(opcoes.signal).toBeInstanceOf(AbortSignal);
      expect(["GET", "HEAD"]).toContain(opcoes.method);
      expect(opcoes.body).toBeUndefined();
    }
  });

  it("monta o endereço só com o nome da tabela, e recusa nome fora do formato antes de pedir", async () => {
    const enderecos: string[] = [];
    const espiao = (async (url: unknown) => {
      enderecos.push(String(url));
      return new Response("[]", { status: 200, headers: { "content-range": "*/0" } });
    }) as unknown as typeof fetch;
    const acesso = { url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: espiao };
    await lerContagemEData(acesso, "faturas", "created_at");
    expect(enderecos).toEqual([`${URL_BANCO}/rest/v1/faturas?select=created_at&order=created_at.desc.nullslast&limit=1`]);
    for (const ruim of ["faturas?select=*", "../auth/v1/admin/users", "faturas/../x", "Faturas", "", "rpc/qualquer"]) {
      await expect(lerContagem(acesso, ruim, false)).rejects.toThrow(/fora do formato/);
      await expect(lerContagemEData(acesso, "faturas", ruim)).rejects.toThrow(/fora do formato/);
    }
    expect(enderecos).toHaveLength(1);
  });

  it("recusa resposta sem total ou com corpo estranho", async () => {
    const resposta = (corpo: string, cabecalhos: Record<string, string>) =>
      ({ url: URL_BANCO, chave: CHAVE_SECRETA_NOVA, buscar: (async () => new Response(corpo, { status: 200, headers: cabecalhos })) as unknown as typeof fetch });
    expect(await lerContagemEData(resposta("[]", {}), "t", "c")).toMatchObject({ ok: false, erro: { tipo: "resposta-inesperada" } });
    expect(await lerContagemEData(resposta("[]", { "content-range": "*/*" }), "t", "c")).toMatchObject({ ok: false });
    expect(await lerContagemEData(resposta("não é json", { "content-range": "*/0" }), "t", "c")).toMatchObject({ ok: false });
    expect(await lerContagemEData(resposta("{}", { "content-range": "*/0" }), "t", "c")).toMatchObject({ ok: false });
    expect(await lerContagemEData(resposta('[{"c":123}]', { "content-range": "0-0/1" }), "t", "c")).toMatchObject({ ok: false });
    expect(await lerLinhas(resposta("[1,2]", {}), "t", { select: "id", order: "id.asc", limit: 5 })).toMatchObject({ ok: false });
  });

  it("lê o total do cabeçalho Content-Range", () => {
    expect(lerTotalDoContentRange("0-0/108")).toBe(108);
    expect(lerTotalDoContentRange("*/0")).toBe(0);
    expect(lerTotalDoContentRange("0-24/241034")).toBe(241034);
    expect(lerTotalDoContentRange(" 0-0/7 ")).toBe(7);
    for (const ruim of [null, "", "*/*", "0-0/*", "abc", "0-0/-1", "0-0/1.5", "items 0-0/5"]) expect(lerTotalDoContentRange(ruim)).toBeNull();
  });

  it("respeita o limite de pedidos simultâneos e mantém a ordem", async () => {
    let emAndamento = 0;
    let pico = 0;
    const resultado = await emParalelo([5, 1, 4, 2, 3, 6, 0], 3, async (n) => {
      emAndamento++;
      pico = Math.max(pico, emAndamento);
      await new Promise((pronto) => setTimeout(pronto, n * 3));
      emAndamento--;
      return n * 10;
    });
    expect(resultado).toEqual([50, 10, 40, 20, 30, 60, 0]);
    expect(pico).toBe(3);
    expect(await emParalelo([], 3, async (n: number) => n)).toEqual([]);
  });
});
