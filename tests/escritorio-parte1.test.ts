import { describe, expect, it } from "vitest";
import { lerEscritorio, montarPlacas, piorSaude, saudeDoSinal, type Boneco, type DadosDasPlacas } from "@/lib/escritorio";
import { larguraDaSala, larguraDaSalaDeClientes, montarPlanta } from "@/lib/planta";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

const AGORA = new Date("2026-12-28T15:00:00Z");
const diasAtras = (n: number) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();

function acesso(tabelas: Parameters<typeof criarBancoFalso>[1]) {
  const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
  return { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar };
}

describe("planta: só há mesa para quem existe", () => {
  it("um lugar por boneco, salas juntas e do tamanho certo", () => {
    const p = montarPlanta({ CEO: 1, Direção: 1, Financeiro: 1, Clientes: 6, Aquisição: 3, Conteúdo: 4, Incubadora: 8, Tecnologia: 2 });
    const porSala = (s: string) => p.lugares.filter((l) => l.sala === s).length;
    expect([porSala("CEO"), porSala("Direção"), porSala("Clientes"), porSala("Incubadora"), porSala("Tecnologia")]).toEqual([1, 1, 0, 8, 2]);
    // Clientes: uma cadeira por lugar, em três fileiras, fora da lista de mesas
    expect(p.cadeiras).toHaveLength(6);
    expect(p.salas.find((s) => s.sala === "Clientes")!.largura).toBe(larguraDaSalaDeClientes(6) * 32);
    expect(larguraDaSalaDeClientes(25)).toBe(30);
    expect(p.salas.map((s) => s.sala)).toEqual(["CEO", "Direção", "Financeiro", "Aquisição", "Retenção", "Clientes", "Conteúdo", "Incubadora", "Tecnologia", "Reunião"]);
    expect(p.salas.find((s) => s.sala === "Incubadora")!.largura).toBe(larguraDaSala(8) * 32);
    expect(larguraDaSala(8)).toBe(15);
    expect(larguraDaSala(0)).toBe(10);
    // sala vazia: nenhuma cadeira de escritório (peça 0,8 da folha de móveis)
    const vazia = montarPlanta({});
    const cadeira = 225 + 8 * 16;
    expect(vazia.lugares).toEqual([]);
    expect(vazia.camadas.moveis.filter((g) => g === cadeira)).toHaveLength(0);
    // nenhum lugar cai fora da própria sala
    for (const l of p.lugares) {
      const s = p.salas.find((r) => r.sala === l.sala)!;
      expect(l.x >= s.x && l.x + 32 <= s.x + s.largura && l.y >= s.y && l.y < s.y + s.altura).toBe(true);
    }
  });
});

describe("saúde: bolinhas e salas", () => {
  it("bolinha pelos dias; nunca gravou é vermelha", () => {
    expect([saudeDoSinal("ok"), saudeDoSinal("atencao"), saudeDoSinal("parado"), saudeDoSinal(null)]).toEqual(["verde", "amarelo", "vermelho", "vermelho"]);
    expect(piorSaude("verde", "amarelo", "verde")).toBe("amarelo");
    expect(piorSaude()).toBe("verde");
  });

  const boneco = (sala: string, saude: Boneco["saude"], extra: Partial<Boneco> = {}) => ({ sala, saude, status: "ideia", totalPendencias: 0, ...extra }) as Boneco;
  const dados: DadosDasPlacas = { recebidoNoMes: 1000, mensalidadeAtiva: 2000, clientesAtivos: 3, faturasEmAberto: 1, maiorAtraso: 0, saidasNoMes: 0, leadsDoMes: 5, propostasDoMes: 2, fechadosNoMes: 1 };
  const vazio = new Map<string, { registrosDaSemana: number; pendencias: number }>();
  const placa = (sala: string, bonecos: Boneco[], d: Partial<DadosDasPlacas> = {}, contagens = vazio) => montarPlacas(bonecos, contagens, { ...dados, ...d }).find((p) => p.sala === sala)!;

  it("regras de cada sala", () => {
    expect(placa("Aquisição", [boneco("Aquisição", "verde")], { propostasDaSemana: 0 }).saude).toBe("amarelo");
    expect(placa("Aquisição", [boneco("Aquisição", "verde")], { propostasDaSemana: 3, leadsDoMes: 0 }).saude).toBe("verde");
    expect(placa("Aquisição", [boneco("Aquisição", "verde")]).saude).toBe("verde");
    expect(placa("Financeiro", [], { maiorAtraso: 20 }).saude).toBe("vermelho");
    expect(placa("Financeiro", [], { maiorAtraso: 3 }).motivos).toEqual(["Fatura em aberto vencida há 3 dias."]);
    expect(placa("Retenção", [], { saidasNoMes: 1 }).saude).toBe("vermelho");
    expect(placa("Retenção", [], { ultimasSaidas: [{ quando: "10/12", motivo: "preço" }] }).linhas).toEqual(["10/12: preço"]);
    expect(placa("Clientes", [], { clientesAtivos: 15 }).numeros.map((n) => [n.rotulo, n.valor, n.meta])).toEqual([["clientes ativos", "15", "25"], ["lugares vazios", "10", undefined]]);
    const incubadora = placa("Incubadora", [boneco("Incubadora", "verde", { status: "em_teste" })], {}, new Map([["Incubadora", { registrosDaSemana: 4, pendencias: 2 }]]));
    expect(incubadora.saude).toBe("verde");
    expect(incubadora.numeros.map((n) => n.valor)).toEqual(["1", "4", "2"]);
    expect(placa("Conteúdo", [boneco("Conteúdo", "verde")]).saude).toBe("amarelo");
  });

  it("a pior bolinha manda, e as salas sem números só têm a regra das bolinhas", () => {
    expect(placa("Aquisição", [boneco("Aquisição", "verde"), boneco("Aquisição", "vermelho")]).saude).toBe("vermelho");
    const tecnologia = placa("Tecnologia", [boneco("Tecnologia", "amarelo")]);
    expect(tecnologia.numeros).toEqual([]);
    expect(tecnologia.saude).toBe("amarelo");
    expect(placa("Direção", []).saude).toBe("verde");
  });
});

describe("leitura: placas com números do banco e Quadro 2027", () => {
  it("conta o mês, a semana e leva a sala antiga para o boneco", async () => {
    const participante = (id: number, nome: string, sala: string, status = "ideia") => ({ id, nome, sala, mesa: null, bloco_id: null, origem: nome, etapa: null, status, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const leitura = await lerEscritorio(
      acesso({
        cerebro_participantes: { linhas: 4, registros: [participante(1, "Direção", "Direção"), participante(2, "Odonto", "Incubadora", "em_teste"), participante(3, "Radar", "Incubadora", "em_teste"), { ...participante(4, "99 Freela/Upwork propostas", "Aquisição"), origem: "99 freela, up work propostas" }] },
        cerebro_registros: {
          linhas: 10,
          registros: [
            { id: 1, sala_id: null, origem: "Radar", bloco: null, tipo: "achado", texto: "a", created_at: diasAtras(1) },
            { id: 2, sala_id: null, origem: "Odonto", bloco: null, tipo: "pendencia", texto: "b", created_at: diasAtras(10) },
            { id: 3, sala_id: 7, origem: "Odonto", bloco: null, tipo: "decisao", texto: "Verba de teste definida", created_at: diasAtras(2) },
            { id: 4, sala_id: 8, origem: "Direção", bloco: null, tipo: "decisao", texto: "Meta do ano", created_at: diasAtras(3) },
            { id: 5, sala_id: null, origem: "Chat de propostas A", bloco: "Evoluze", tipo: "resultado", texto: "Proposta enviada: site de exemplo", created_at: diasAtras(1) },
            { id: 6, sala_id: null, origem: "Chat de propostas B", bloco: "Evoluze", tipo: "resultado", texto: "proposta enviada: landing", created_at: diasAtras(2) },
            { id: 7, sala_id: null, origem: "Chat de propostas A", bloco: "Evoluze", tipo: "resultado", texto: "Proposta enviada: antiga", created_at: diasAtras(9) },
            { id: 8, sala_id: null, origem: "Chat de propostas A", bloco: "Evoluze", tipo: "achado", texto: "Proposta respondida: pediu ajuste", created_at: diasAtras(1) },
            { id: 9, sala_id: null, origem: "Chat de propostas B", bloco: "Evoluze", tipo: "resultado", texto: "Proposta fechada: landing", created_at: diasAtras(2) },
            { id: 10, sala_id: null, origem: "Chat de propostas A", bloco: "Incubadora", tipo: "achado", texto: "Proposta enviada: outro bloco", created_at: diasAtras(1) },
          ],
        },
        cerebro_salas: { linhas: 3, registros: [{ id: 7, nome: "Teste Odonto", arquivada: false }, { id: 8, nome: "Base", arquivada: false }, { id: 9, nome: "Evoluze a empresa", arquivada: false }] },
        cerebro_itens: {
          linhas: 3,
          registros: [
            { id: 1, sala_id: 7, tipo: "dentro", texto: "Landing no ar", ordem: 1, resolvido: false },
            { id: 2, sala_id: 7, tipo: "falta", texto: "Roteiro do vídeo", ordem: 2, resolvido: false },
            { id: 3, sala_id: 9, tipo: "definido", texto: "Assessoria pré-paga", ordem: 1, resolvido: false },
          ],
        },
        cerebro_links: { linhas: 1, registros: [{ id: 1, sala_id: 7, titulo: "Página", url: "https://exemplo.com", ordem: 1 }] },
        clientes: { linhas: 3, registros: [{ status: "ativo", valor_mensal: 1500, churn_data: null, created_at: diasAtras(90) }, { status: "ativo", valor_mensal: "500", churn_data: null, created_at: diasAtras(90) }, { status: "inativo", valor_mensal: 900, churn_data: "2026-12-10", created_at: diasAtras(90) }] },
        faturas: { linhas: 2, registros: [{ status: "recebido", valor: 1200, recebido_em: "2026-12-05", vencimento: "2026-12-05" }, { status: "pendente", valor: 300, recebido_em: null, vencimento: "2026-12-20" }] },
        leads: { linhas: 2, registros: [{ status: "convertido", proposta_valor: 1200, created_at: diasAtras(3) }, { status: "novo", proposta_valor: null, created_at: diasAtras(4) }] },
      }),
      AGORA,
    );
    if (!leitura.ok) throw new Error("falhou");
    const placa = (s: string) => Object.fromEntries(leitura.placas.find((p) => p.sala === s)!.numeros.map((n) => [n.rotulo, n.valor]));
    expect(placa("Financeiro")["faturas em aberto"]).toBe("1");
    expect(placa("Financeiro")["recebido no mês"]).toMatch(/1\.200/);
    expect(placa("Financeiro")["mensalidade ativa"]).toMatch(/2\.000/);
    expect(leitura.placas.find((p) => p.sala === "Financeiro")!.motivos).toContain("Fatura em aberto vencida há 8 dias.");
    expect(placa("Retenção")).toMatchObject({ "clientes ativos": "2", "saídas no mês": "1" });
    // propostas contam pelo começo do texto no bloco Evoluze, de qualquer chat
    expect(placa("Aquisição")).toMatchObject({ "propostas na semana": "2", respondidas: "1", "fechados no mês": "1" });
    const dasPropostas = leitura.bonecos.find((b) => b.id === 4)!;
    expect(dasPropostas.ultimos.map((r) => r.id).sort()).toEqual([5, 6, 7, 8, 9]);
    expect(dasPropostas.diasParado).toBe(1);
    expect(placa("Incubadora")).toMatchObject({ "frentes em teste": "2", "registros da semana": "2", "pendências abertas": "1" });

    const odonto = leitura.bonecos.find((b) => b.nome === "Odonto")!;
    expect(odonto.quadro).toMatchObject({ salas: ["Teste Odonto"], dentro: ["Landing no ar"], falta: [{ texto: "Roteiro do vídeo", resolvido: false }], links: [{ titulo: "Página" }] });
    expect(odonto.quadro!.decisoes.map((d) => d.id)).toEqual([3]);
    const direcao = leitura.bonecos.find((b) => b.nome === "Direção")!;
    expect(direcao.quadro!.salas).toEqual(["Base", "Evoluze a empresa"]);
    expect(direcao.quadro!.definido).toEqual(["Assessoria pré-paga"]);
    expect(leitura.bonecos.find((b) => b.nome === "Radar")!.quadro).toBeNull();
    // Odonto: último registro há 2 dias → verde; Direção: 3 dias → verde
    expect(odonto.saude).toBe("verde");
  });
});
