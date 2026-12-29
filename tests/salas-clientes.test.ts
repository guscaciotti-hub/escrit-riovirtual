import { describe, expect, it } from "vitest";
import { clienteDoBoneco, iniciaisDe, lerEscritorio, logoSeguro, sentarClientes, SALAS_DO_ESCRITORIO, tempoDeCliente } from "@/lib/escritorio";
import { apagarPorCliente, gravarPorCliente } from "@/lib/postgrest-escrita";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo: nomes genéricos, nenhum cliente real
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const AGORA = new Date("2026-12-28T15:00:00Z");
const diasAtras = (n: number) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();

describe("salas: ordem e sala Clientes", () => {
  it("a ordem das salas tem a Retenção depois da Aquisição", () => {
    expect([...SALAS_DO_ESCRITORIO]).toEqual(["CEO", "Direção", "Financeiro", "Aquisição", "Retenção", "Clientes", "Conteúdo", "Incubadora", "Tecnologia"]);
  });

  it("cadeiras: posição salva fica; os outros pegam os lugares livres; nunca menos de 25", () => {
    const r = sentarClientes([A, B, C], new Map([[B, 1], [C, 1]]));
    expect([r.posicao.get(A), r.posicao.get(B), r.posicao.get(C)]).toEqual([2, 1, 3]);
    expect(r.lugares).toBe(25);
    expect(sentarClientes([A], new Map([[A, 30]])).lugares).toBe(30);
  });

  it("boneco antigo vira o cliente de mesmo nome, com parênteses e acentos ignorados", () => {
    const clientes = [{ nome: "Clínica Exemplo" }, { nome: "Loja Modelo" }];
    expect(clienteDoBoneco(["Clinica Exemplo (aviso diário)"], clientes)?.nome).toBe("Clínica Exemplo");
    expect(clienteDoBoneco(["Mentoria Loja Modelo"], clientes)?.nome).toBe("Loja Modelo");
    expect(clienteDoBoneco(["Outra coisa"], clientes)).toBeNull();
    expect(clienteDoBoneco(["Marca Azul"], [{ nome: "Pedro (Marca Azul)" }])?.nome).toBe("Pedro (Marca Azul)");
    expect(clienteDoBoneco(["Dra. Ana Lima"], [{ nome: "Dra.Ana Lima" }])?.nome).toBe("Dra.Ana Lima");
  });

  it("logo, iniciais e tempo de cliente", () => {
    expect(logoSeguro("https://exemplo.com/logo.png")).toBe("https://exemplo.com/logo.png");
    expect(logoSeguro("http://exemplo.com/logo.png")).toBeNull();
    expect(logoSeguro("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    expect(logoSeguro("data:image/svg+xml;base64,AAAA")).toBeNull();
    expect(logoSeguro("javascript:alert(1)")).toBeNull();
    expect(iniciaisDe("Clínica Exemplo")).toBe("CE");
    expect(iniciaisDe("Zeta")).toBe("ZE");
    const hoje = { ano: 2026, mes: 12, dia: 28 };
    expect(tempoDeCliente("2025-10-10", hoje)).toBe("há 1 ano e 2 meses");
    expect(tempoDeCliente("2026-12-01", hoje)).toBe("há menos de 1 mês");
    expect(tempoDeCliente(null, hoje)).toBeNull();
  });

  it("leitura: um lugar por cliente ativo, registros dos bonecos antigos no cliente, o resto em Sem dono", async () => {
    const participante = (id: number, nome: string, sala: string) => ({ id, nome, sala, mesa: null, bloco_id: null, origem: nome, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [participante(1, "Clínica Exemplo (aviso diário)", "Clientes"), participante(2, "Chat sem cliente", "Clientes"), participante(3, "Relatório semanal", "Retenção")] },
      cerebro_registros: {
        linhas: 3,
        registros: [
          { id: 1, sala_id: null, origem: "Clínica Exemplo (aviso diário)", bloco: "Evoluze", tipo: "achado", texto: "Aviso enviado", created_at: diasAtras(1) },
          { id: 2, sala_id: null, origem: "Chat sem cliente", bloco: "Evoluze", tipo: "achado", texto: "Algo solto", created_at: diasAtras(1) },
          { id: 3, sala_id: null, origem: "Outro chat", bloco: "Evoluze", tipo: "decisao", texto: "Renovar a Loja Modelo por mais 6 meses", created_at: diasAtras(2) },
        ],
      },
      clientes: {
        linhas: 4,
        registros: [
          { id: A, nome: "Clínica Exemplo", status: "ativo", valor_mensal: 1500, data_entrada: "2025-10-10", origem: "indicação", churn_data: null, churn_motivo: null, created_at: diasAtras(400) },
          { id: B, nome: "Loja Modelo", status: "ativo", valor_mensal: 800, data_entrada: null, origem: null, churn_data: null, churn_motivo: null, created_at: diasAtras(300) },
          { id: C, nome: "Saiu Exemplo", status: "churn", valor_mensal: 900, data_entrada: null, origem: null, churn_data: "2026-12-10", churn_motivo: "preço", created_at: diasAtras(500) },
        ],
      },
      cerebro_cadeiras_clientes: { linhas: 2, registros: [{ cliente_id: B, posicao: 1 }, { cliente_id: C, posicao: 2 }] },
      cerebro_logos_clientes: { linhas: 1, registros: [{ cliente_id: B, logo_url: "https://exemplo.com/logo.png" }] },
    });
    const leitura = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!leitura.ok) throw new Error("falhou");
    // quem saiu não ocupa cadeira: a posição 2, salva para ele, fica livre e o próximo sem lugar salvo senta nela
    // curva ABC: a Clínica (R$ 1.500) fica na faixa A, com as vagas da carteira; a Loja (R$ 800) na B, depois delas
    expect(leitura.clientes.map((c) => [c.nome, c.posicao, c.logo, c.iniciais, c.faixa])).toEqual([["Clínica Exemplo", 1, null, "CE", "A"], ["Loja Modelo", 25, "https://exemplo.com/logo.png", "LM", "B"]]);
    expect(leitura.lugaresDeClientes).toBe(25);
    const clinica = leitura.clientes.find((c) => c.id === A)!;
    expect(clinica).toMatchObject({ mensalidade: 1500, desde: "10/10/2025", tempo: "há 1 ano e 2 meses", origem: "indicação" });
    expect(clinica.ultimos.map((r) => r.id)).toEqual([1]);
    expect(leitura.clientes.find((c) => c.id === B)!.ultimos.map((r) => r.id)).toEqual([3]);
    // os bonecos da sala Clientes saem do mapa; o que não bate com cliente vai para Sem dono
    expect(leitura.bonecos.map((b) => b.nome)).toEqual(["Relatório semanal"]);
    expect(leitura.semDono.map((r) => r.id)).toEqual([2]);
    const retencao = leitura.placas.find((p) => p.sala === "Retenção")!;
    expect(retencao.numeros.map((n) => [n.rotulo, n.valor])).toEqual([["saídas no mês", "1"], ["perda por saídas no mês", "R$ 900,00"], ["clientes ativos", "2"]]);
    expect(retencao.linhas).toEqual(["10/12: preço"]);
    // a tabela clientes só é lida, e sem documento, e-mail, telefone ou endereço
    const deClientes = banco.pedidos.filter((p) => p.tabela === "clientes");
    expect(deClientes.every((p) => p.metodo === "GET" && !/documento|email|telefone|endereco/.test(p.consulta.select ?? ""))).toBe(true);
  });

  it("escrita por cliente: só uuid e só as colunas da tabela", async () => {
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, { cerebro_cadeiras_clientes: { linhas: 1, gravavel: true, registros: [{ cliente_id: A, posicao: 3 }] } });
    const acesso = { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar };
    expect((await gravarPorCliente(acesso, "cerebro_cadeiras_clientes", [{ cliente_id: A, posicao: 5 }, { cliente_id: B, posicao: 1 }])).ok).toBe(true);
    expect((await apagarPorCliente(acesso, "cerebro_cadeiras_clientes", [B])).ok).toBe(true);
    expect(banco.pedidos.map((p) => [p.metodo, p.consulta.on_conflict ?? p.consulta.cliente_id])).toEqual([["POST", "cliente_id"], ["DELETE", `in.(${B})`]]);
    expect(() => gravarPorCliente(acesso, "cerebro_cadeiras_clientes", [{ cliente_id: "1 or 1=1", posicao: 1 }])).toThrow();
    expect(() => gravarPorCliente(acesso, "cerebro_cadeiras_clientes", [{ cliente_id: A, nome: "x" }])).toThrow();
    expect(() => gravarPorCliente(acesso, "clientes" as never, [{ cliente_id: A }])).toThrow();
  });
});
