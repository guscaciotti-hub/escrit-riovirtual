import { describe, expect, it } from "vitest";
import { dataIsoEmSaoPaulo } from "@/lib/formato";
import { lerPendencia, montarLeitorDeReunioes } from "@/lib/leitor-reunioes";
import { humorDosClientes } from "@/lib/leitor-whatsapp";
import { montarPainelDaAquisicao, tipoNaSala } from "@/lib/escritorio";

const AGORA = new Date("2026-12-31T15:00:00Z");
const reg = (texto: string, iso: string, origem = "Leitor de Reuniões") => ({ origem, texto, created_at: iso });
const montar = (registros: ReturnType<typeof reg>[]) => montarLeitorDeReunioes({ registros, agora: AGORA, diaIso: (d) => dataIsoEmSaoPaulo(d), formatarCurto: (d) => d.toISOString().slice(5, 16) });

describe("Leitor de Reuniões", () => {
  it("status: verde se rodou hoje, cinza aguardando se não, vermelho com Tactiq sem acesso", () => {
    expect(montar([]).estado).toBe("aguardando");
    expect(montar([reg("Rodada automática: Leitor de Reuniões [31/12] — 1 reunião", "2026-12-31T12:00:00Z")]).estado).toBe("verde");
    expect(montar([reg("Rodada automática: Leitor de Reuniões [30/12] — 1 reunião", "2026-12-30T12:00:00Z")]).estado).toBe("aguardando");
    expect(montar([reg("Rodada automática: Leitor de Reuniões [31/12] — Tactiq sem acesso", "2026-12-31T12:00:00Z")]).estado).toBe("vermelho");
    // outra origem não conta
    expect(montar([reg("Rodada automática: Leitor de Reuniões [31/12]", "2026-12-31T12:00:00Z", "Outra")]).estado).toBe("aguardando");
  });

  it("reuniões lidas, pendências abertas (sem repetir) e não identificadas", () => {
    const l = montar([
      reg("Saúde Reunião: Ana (Loja Exemplo) — VERMELHO — reclamou do canal", "2026-12-31T12:00:00Z"),
      reg("Pendência de reunião: Ana (Loja Exemplo) — baixar a verba — prazo 30/12/2026", "2026-12-31T12:00:00Z"),
      reg("Pendência de reunião: Ana (Loja Exemplo) — baixar a verba — prazo 30/12/2026", "2026-12-30T12:00:00Z"),
      reg("Pendência de reunião: Ana (Loja Exemplo) — negativar termos — prazo sem prazo", "2026-12-31T12:00:00Z"),
      reg("Reunião não identificada: call de 30/12 sem cliente no título", "2026-12-31T12:00:00Z"),
      reg("Saúde Reunião: Antiga — VERDE — ok", "2026-10-01T12:00:00Z"),
    ]);
    expect(l.reunioes.map((r) => [r.cliente, r.cor])).toEqual([["Ana (Loja Exemplo)", "vermelho"]]);
    expect(l.pendencias.map((p) => [p.tarefa, p.prazo])).toEqual([["baixar a verba", "30/12/2026"], ["negativar termos", "sem prazo"]]);
    expect(l.naoIdentificadas).toHaveLength(1);
    expect(lerPendencia("Pendência de reunião: X — fazer algo")).toEqual({ cliente: "X", tarefa: "fazer algo", prazo: null });
  });

  it("barrinha de humor: vale a mais recente entre WhatsApp e reunião; nome entre parênteses liga o cliente", () => {
    const h = humorDosClientes({
      registros: [
        reg("Saúde WhatsApp: Loja Exemplo — VERDE — tudo certo", "2026-12-31T10:00:00Z", "Leitor de WhatsApp"),
        reg("Saúde Reunião: Ana (Loja Exemplo) — VERMELHO — reclamou", "2026-12-31T12:00:00Z"),
        reg("Saúde Reunião: Padaria Exemplo — AMARELO — dúvida", "2026-12-30T12:00:00Z"),
        reg("Saúde WhatsApp: Padaria Exemplo — VERDE — ok", "2026-12-30T13:00:00Z", "Leitor de WhatsApp"),
      ],
      clientes: [{ id: "a", nome: "Loja Exemplo" }, { id: "b", nome: "Padaria Exemplo" }],
      agora: AGORA,
      diaIso: (d, dias = 0) => dataIsoEmSaoPaulo(d, dias),
    });
    expect(h.get("a")!.ultima).toEqual({ cor: "vermelho", motivo: "reclamou" });
    expect(h.get("b")!.dias.at(-2)).toBe("verde");
  });

  it("Aquisição: \"Call realizada:\" soma nas calls da sala, de qualquer origem, sem contar duas vezes", () => {
    expect(tipoNaSala("Call realizada: Loja Exemplo")?.tipo).toBe("call");
    const quando = new Date("2026-12-31T12:00:00Z");
    const p = montarPainelDaAquisicao([{ id: 1, nome: "Agente" }], [{ id: 10, boneco: 1, texto: "Call realizada: A", quando }], AGORA, [
      { id: 10, texto: "Call realizada: A", quando },
      { id: 11, texto: "Call realizada: B", quando },
      { id: 12, texto: "Outra coisa", quando },
    ]);
    expect(p.periodos.d7.atual.calls).toBe(2);
  });
});
