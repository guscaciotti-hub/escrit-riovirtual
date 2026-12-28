import { describe, expect, it } from "vitest";
import { lerEscritorio, ordenarBonecos, sinalDosDias } from "@/lib/escritorio";
import { acrescentarOrigem, normalizarOrigem, separarOrigens } from "@/lib/origem";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

const AGORA = new Date("2026-12-28T15:00:00Z");
const diasAtras = (n: number) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();

function acesso(tabelas: Parameters<typeof criarBancoFalso>[1]) {
  const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
  return { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar };
}

const participante = (id: number, nome: string, sala: string, origem: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  nome,
  sala,
  mesa: null,
  bloco_id: 1,
  origem,
  etapa: null,
  status: "ideia",
  desempenho: null,
  motivo_desempenho: null,
  url_chat: null,
  ordem: id,
  ...extra,
});
const registro = (id: number, origem: string | null, dias: number, extra: Record<string, unknown> = {}) => ({
  id,
  sala_id: null,
  origem,
  bloco: null,
  tipo: "achado",
  texto: `registro ${id}`,
  created_at: diasAtras(dias),
  ...extra,
});

describe("origem dos registros", () => {
  it("compara sem maiúscula, acento e espaços nas pontas", () => {
    expect(normalizarOrigem("  SEQUENCIA 2.0 ")).toBe(normalizarOrigem("Sequência 2.0"));
    expect(normalizarOrigem("RADAR")).toBe("radar");
    expect(separarOrigens("Odonto, Teste  Odonto,")).toEqual(["odonto", "teste odonto"]);
  });

  it("acrescentar não apaga o que já estava nem repete nome igual", () => {
    expect(acrescentarOrigem("Evoluze Painel Gestão", "Painel Evoluze")).toBe("Evoluze Painel Gestão,Painel Evoluze");
    expect(acrescentarOrigem("Radar", " radar ")).toBe("Radar");
    expect(acrescentarOrigem(null, "Novo")).toBe("Novo");
  });
});

describe("escritório: bonecos pela origem", () => {
  const tabelas = () => ({
    cerebro_participantes: {
      linhas: 4,
      registros: [
        participante(1, "Gustavo", "CEO", "Gustavo"),
        participante(17, "Radar", "Incubadora", "Radar", { mesa: "Infoprodutos", bloco_id: 2 }),
        participante(3, "Evoluze Painel Gestão", "Financeiro", "Evoluze Painel Gestão,Painel Evoluze", { desempenho: "ruim" }),
        participante(18, "Sequência 2.0", "Incubadora", "Sequência 2.0,SEQUENCIA 2.0", { url_chat: "javascript:alert(1)" }),
      ],
    },
    cerebro_blocos: { linhas: 2, registros: [{ id: 1, nome: "Evoluze" }, { id: 2, nome: "Incubadora" }] },
    cerebro_registros: {
      linhas: 7,
      registros: [
        registro(11, "RADAR", 1, { bloco: "Incubadora" }),
        registro(12, " radar ", 3, { tipo: "pendencia" }),
        registro(9, "Painel Evoluze", 20),
        registro(30, "sequencia 2.0", 8),
        registro(13, "chat avulso", 2),
        registro(23, "Filho doente", 0, { bloco: "Pessoal" }),
        registro(24, null, 0),
      ],
    },
    cerebro_conexoes: { linhas: 2, registros: [{ id: 1, registro_id: 9, sala_origem: "Financeiro", sala_destino: "Incubadora" }, { id: 2, registro_id: 11, sala_origem: "Incubadora", sala_destino: "Financeiro" }] },
  });

  it("cada registro cai no boneco cuja origem bate, e o sinal conta do último", async () => {
    const lido = await lerEscritorio(acesso(tabelas()), AGORA);
    if (!lido.ok) throw new Error("não leu");
    const por = (id: number) => lido.bonecos.find((b) => b.id === id)!;
    expect(por(17).ultimos.map((r) => r.id)).toEqual([11, 12]);
    expect(por(17).pendencias.map((r) => r.id)).toEqual([12]);
    expect([por(17).diasParado, por(17).sinal, por(17).mesa, por(17).bloco]).toEqual([1, "ok", "Infoprodutos", "Incubadora"]);
    expect([por(3).ultimos.map((r) => r.id), por(3).diasParado, por(3).sinal]).toEqual([[9], 20, "parado"]);
    expect([por(18).diasParado, por(18).sinal, por(18).link]).toEqual([8, "atencao", null]);
    expect([por(1).diasParado, por(1).sinal]).toEqual([null, null]);
  });

  it("sem dono: origem sem participante e sem bloco; com bloco não entra", async () => {
    const lido = await lerEscritorio(acesso(tabelas()), AGORA);
    expect(lido.ok && lido.semDono.map((r) => r.id)).toEqual([24, 13]);
  });

  it("ligações entre salas juntam os dois sentidos", async () => {
    const lido = await lerEscritorio(acesso(tabelas()), AGORA);
    expect(lido.ok && lido.ligacoes).toEqual([{ de: "Financeiro", para: "Incubadora", registros: 2 }]);
  });

  it("o painel geral põe ruins e parados no topo", async () => {
    const lido = await lerEscritorio(acesso(tabelas()), AGORA);
    if (!lido.ok) throw new Error("não leu");
    expect(ordenarBonecos(lido.bonecos).map((b) => b.id)).toEqual([3, 18, 1, 17]);
    expect(ordenarBonecos(lido.bonecos, "nome").map((b) => b.nome)).toEqual(["Evoluze Painel Gestão", "Gustavo", "Radar", "Sequência 2.0"]);
  });

  it("sinal: até 6 dias ok, 7 a 13 atenção, 14 ou mais parado", () => {
    expect([0, 6, 7, 13, 14, 40].map(sinalDosDias)).toEqual(["ok", "ok", "atencao", "atencao", "parado", "parado"]);
    expect(sinalDosDias(null)).toBeNull();
  });

  it("sem a tabela de registros o escritório abre, sem sinal", async () => {
    const t = tabelas();
    const lido = await lerEscritorio(acesso({ cerebro_participantes: t.cerebro_participantes, cerebro_blocos: t.cerebro_blocos }), AGORA);
    expect(lido.ok && lido.bonecos.map((b) => b.sinal)).toEqual([null, null, null, null]);
  });
});
