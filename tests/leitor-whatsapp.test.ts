import { describe, expect, it } from "vitest";
import { casarCliente, lerLinhaDeSaude, montarLeitor } from "@/lib/leitor-whatsapp";
import { montarSaude } from "@/lib/saude-clientes";

// Exemplo ilustrativo: 31/12/2026 12:00 em São Paulo.
const AGORA = new Date("2026-12-31T15:00:00Z");
const CLIENTES = [
  { id: "c1", nome: "Clínica Odonto Exemplo" },
  { id: "c2", nome: "Loja Exemplo" },
  { id: "c3", nome: "Padaria Exemplo" },
];
const fmt = (d: Date) => d.toISOString().slice(0, 16);
const horas = (h: number) => new Date(AGORA.getTime() - h * 3_600_000).toISOString();
const reg = (texto: string, h: number, origem = "Leitor de WhatsApp") => ({ origem, texto, created_at: horas(h) });
const montar = (mudar: Partial<Parameters<typeof montarLeitor>[0]> = {}) =>
  montarLeitor({ mensagensDeHoje: [{ criado_em: horas(1) }, { criado_em: horas(2) }], limiteDeHoje: 5000, ultimaMensagem: [{ criado_em: horas(1) }], registros: [], clientes: CLIENTES, agora: AGORA, formatarDataHora: fmt, formatarCurto: fmt, ...mudar });

describe("Leitor de WhatsApp", () => {
  it("lê a linha de saúde no formato combinado", () => {
    expect(lerLinhaDeSaude("Saúde WhatsApp: Loja Exemplo — VERMELHO — reclamou do atraso")).toEqual({ cliente: "Loja Exemplo", cor: "vermelho", motivo: "reclamou do atraso" });
    expect(lerLinhaDeSaude("Saude WhatsApp: [Padaria Exemplo] - amarelo - [sumiu há 5 dias]")).toEqual({ cliente: "Padaria Exemplo", cor: "amarelo", motivo: "sumiu há 5 dias" });
    expect(lerLinhaDeSaude("Saúde WhatsApp: Clínica Odonto Exemplo — VERDE")).toEqual({ cliente: "Clínica Odonto Exemplo", cor: "verde", motivo: "" });
    expect(lerLinhaDeSaude("Rodada automática: Leitor de WhatsApp, 12 conversas")).toBeNull();
  });

  it("casa o nome sem acento e por parte única do nome", () => {
    expect(casarCliente("clinica odonto exemplo", CLIENTES)).toBe("c1");
    expect(casarCliente("Padaria", CLIENTES)).toBe("c3");
    expect(casarCliente("Exemplo", CLIENTES)).toBeNull();
    expect(casarCliente("Oficina Exemplo", CLIENTES)).toBeNull();
  });

  it("conexão: última mensagem e quantas hoje; parada depois de 6 h", () => {
    const ok = montar().leitor.conexao;
    expect(ok).toMatchObject({ hoje: 2, parada: false, ultima: fmt(new Date(horas(1))) });
    const parada = montar({ mensagensDeHoje: [], ultimaMensagem: [{ criado_em: horas(7) }] }).leitor.conexao;
    expect(parada).toMatchObject({ hoje: 0, parada: true });
    expect(montar({ mensagensDeHoje: null }).leitor.conexao).toHaveProperty("erro");
  });

  it("sem leitura: aguardando a 1ª roda", () => {
    const { leitor, porCliente } = montar();
    expect([leitor.aguardando, leitor.leitura, leitor.rodadaEm, porCliente.size]).toEqual([true, null, null, 0]);
  });

  it("humor da última leitura: de cada cliente a mais nova; leituras antigas e outras origens não contam", () => {
    const { leitor, porCliente } = montar({
      registros: [
        reg("Rodada automática: Leitor de WhatsApp, 30 conversas", 0.5),
        reg("Saúde WhatsApp: Loja Exemplo — VERMELHO — reclamou do atraso", 0.6),
        reg("Saúde WhatsApp: Loja Exemplo — VERDE — tudo certo", 1),
        reg("Saúde WhatsApp: Padaria Exemplo — AMARELO — sumiu há 5 dias", 0.7),
        reg("Saúde WhatsApp: Oficina Exemplo — VERMELHO — quer cancelar", 0.8),
        reg("Saúde WhatsApp: Clínica Odonto Exemplo — VERMELHO — leitura velha", 30),
        reg("Saúde WhatsApp: Clínica Odonto Exemplo — VERMELHO — de outra origem", 0.6, "Outro chat"),
      ],
    });
    expect(leitor.aguardando).toBe(false);
    expect(leitor.leitura).toMatchObject({ vermelhos: 2, amarelos: 1, verdes: 0 });
    expect(leitor.leitura!.clientes.find((c) => c.nome === "Oficina Exemplo")!.clienteId).toBeNull();
    expect(leitor.rodadaEm).toBe(fmt(new Date(horas(0.5))));
    expect([...porCliente.keys()].sort()).toEqual(["c2", "c3"]);
    expect(porCliente.get("c2")).toMatchObject({ cor: "vermelho", motivo: "reclamou do atraso" });
  });

  it("na saúde: vermelho do WhatsApp deixa vermelho; amarelo só se não houver nada pior", () => {
    const whatsapp = new Map([
      ["c1", { cor: "vermelho" as const, motivo: "quer cancelar", quando: "31/12" }],
      ["c2", { cor: "amarelo" as const, motivo: "sumiu", quando: "31/12" }],
      ["c3", { cor: "verde" as const, motivo: "", quando: "31/12" }],
    ]);
    const { porCliente } = montarSaude({
      clientes: CLIENTES.map((c) => ({ id: c.id, mensalidade: 1000 })),
      contas: [],
      metricas: [],
      faturas: [{ cliente_id: "c2", vencimento: "2026-12-10" }],
      relatorios: [],
      vigia: null,
      whatsapp,
      marcacoes: [],
      hojeIso: "2026-12-31",
      agora: AGORA,
      dataIso: (d) => d.toISOString().slice(0, 10),
    });
    expect(porCliente.get("c1")!.cor).toBe("vermelho");
    expect(porCliente.get("c1")!.sinais.map((s) => s.curto)).toContain("WhatsApp: quer cancelar");
    // c2: fatura vencida há 21 dias é vermelho, pior que o amarelo do WhatsApp; os dois aparecem
    expect(porCliente.get("c2")!.cor).toBe("vermelho");
    expect(porCliente.get("c2")!.sinais.map((s) => s.curto)).toContain("WhatsApp: sumiu");
    expect(porCliente.get("c3")!.sinais.some((s) => s.curto.startsWith("WhatsApp"))).toBe(false);
  });
});

describe("barrinha de humor", () => {
  it("tendência: piorando, melhorando e estável", async () => {
    const { tendenciaDoHumor } = await import("@/lib/leitor-whatsapp");
    expect(tendenciaDoHumor(["verde", "verde", null, "amarelo", "vermelho", null, null])).toBe("piorando");
    expect(tendenciaDoHumor([null, "vermelho", "amarelo", "verde", "verde", null, null])).toBe("melhorando");
    expect(tendenciaDoHumor(["amarelo", null, "amarelo", null, null, null, null])).toBe("estável");
    expect(tendenciaDoHumor([null, null, null, null, null, null, "vermelho"])).toBe("estável");
  });

  it("a última leitura de cada dia, ligada pelo nome exato; sem leitura fica tudo cinza", async () => {
    const { humorDosClientes } = await import("@/lib/leitor-whatsapp");
    const diaIso = (d: Date, dias = 0) => new Date(d.getTime() + dias * 86_400_000).toISOString().slice(0, 10);
    const h = humorDosClientes({
      registros: [
        reg("Saúde WhatsApp: Loja Exemplo — VERMELHO — reclamou", 1),
        reg("Saúde WhatsApp: Loja Exemplo — VERDE — antes, no mesmo dia", 3),
        reg("Saúde WhatsApp: loja exemplo — AMARELO — ontem", 24),
        reg("Saúde WhatsApp: Loja — VERMELHO — nome incompleto não liga", 2),
        reg("Saúde WhatsApp: Loja Exemplo — VERDE — velho demais", 24 * 8),
      ],
      clientes: CLIENTES,
      agora: AGORA,
      diaIso,
    });
    expect(h.get("c2")).toEqual({ dias: [null, null, null, null, null, "amarelo", "vermelho"], ultima: { cor: "vermelho", motivo: "reclamou" }, tendencia: "piorando" });
    expect(h.get("c1")).toEqual({ dias: [null, null, null, null, null, null, null], ultima: null, tendencia: "estável" });
  });
});
