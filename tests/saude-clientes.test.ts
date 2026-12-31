import { describe, expect, it } from "vitest";
import { montarSaude, type EntradaDaSaude } from "../src/lib/saude-clientes.ts";
import type { VigiaDeGasto } from "../src/lib/vigia-gasto.ts";

const HOJE = "2026-12-30";
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";

const dias = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, k) => new Date(Date.UTC(2026, 11, 29 - (de + k))).toISOString().slice(0, 10));

function entrada(mudar: Partial<EntradaDaSaude> = {}): EntradaDaSaude {
  return {
    clientes: [
      { id: A, mensalidade: 3000 },
      { id: B, mensalidade: 1500 },
      { id: C, mensalidade: null },
    ],
    contas: [
      { id: "conta-a", nome: "Conta A", cliente_id: A },
      { id: "conta-b", nome: "Conta B", cliente_id: B },
    ],
    metricas: [],
    faturas: [],
    relatorios: [
      { account_id: "conta-a", created_at: "2026-12-28T12:00:00Z" },
      { account_id: "conta-b", created_at: "2026-12-28T12:00:00Z" },
    ],
    vigia: { contas: [], porCor: { vermelho: 0, amarelo: 0, cinza: 0, verde: 0 }, ultimaSincronizacao: null, desatualizado: false, dadosAte: null, semGastoSincronizado: [] },
    marcacoes: [],
    hojeIso: HOJE,
    agora: new Date(`${HOJE}T15:00:00Z`),
    dataIso: (d) => d.toISOString().slice(0, 10),
    ...mudar,
  };
}

/** Linhas de métricas: n resultados por dia nos dias [de, ate] atrás de ontem, com gasto. */
const linhas = (conta: string, de: number, ate: number, resultados: number, gasto = 50) => dias(de, ate).map((date) => ({ account_id: conta, date, spend: gasto, results: 0, conversas: resultados }));

describe("semáforo de saúde dos clientes", () => {
  it("sem nenhum sinal fica verde; cliente sem conta só confere as faturas", () => {
    const m = [...linhas("conta-a", 0, 27, 5), ...linhas("conta-b", 0, 27, 5)];
    const { porCliente, resumo } = montarSaude(entrada({ metricas: m }));
    expect(porCliente.get(A)!.cor).toBe("verde");
    expect(porCliente.get(A)!.motivo).toBe("sem sinais");
    expect(porCliente.get(C)!.cor).toBe("verde");
    expect(porCliente.get(C)!.avisos.join(" ")).toMatch(/Sem conta de anúncio/);
    expect(resumo).toMatchObject({ verdes: 3, amarelos: 0, vermelhos: 0, mrrEmRisco: 0 });
  });

  it("fatura vencida: 1 a 7 dias amarelo, mais de 7 vermelho; o MRR em risco soma os vermelhos", () => {
    const m = [...linhas("conta-a", 0, 27, 5), ...linhas("conta-b", 0, 27, 5)];
    const { porCliente, resumo } = montarSaude(
      entrada({
        metricas: m,
        faturas: [
          { cliente_id: A, vencimento: "2026-12-20" },
          { cliente_id: B, vencimento: "2026-12-25" },
          { cliente_id: C, vencimento: "2027-01-05" },
        ],
      }),
    );
    expect(porCliente.get(A)!.cor).toBe("vermelho");
    expect(porCliente.get(A)!.sinais[0]!.texto).toMatch(/10 dias/);
    expect(porCliente.get(B)!.cor).toBe("amarelo");
    expect(porCliente.get(C)!.cor).toBe("verde");
    expect(resumo.mrrEmRisco).toBe(3000);
  });

  it("queda de resultados: mais de 40% vermelho, de 20% a 40% amarelo, com pouco volume não mede", () => {
    const m = [...linhas("conta-a", 0, 13, 5), ...linhas("conta-a", 14, 27, 10), ...linhas("conta-b", 0, 13, 7), ...linhas("conta-b", 14, 27, 10)];
    const { porCliente } = montarSaude(entrada({ metricas: m }));
    expect(porCliente.get(A)!.cor).toBe("vermelho");
    expect(porCliente.get(A)!.motivo).toBe("resultados −50%");
    expect(porCliente.get(B)!.cor).toBe("amarelo");
    const pouco = montarSaude(entrada({ metricas: [...linhas("conta-a", 0, 13, 0), ...dias(14, 27).slice(0, 3).map((date) => ({ account_id: "conta-a", date, spend: 10, results: 3, conversas: 0 }))] }));
    expect(pouco.porCliente.get(A)!.sinais.some((s) => s.curto.startsWith("resultados"))).toBe(false);
  });

  it("gasto zero nos 3 últimos dias com conta ativa e sem relatório na semana: amarelo", () => {
    const m = [...linhas("conta-a", 3, 27, 5), ...linhas("conta-a", 0, 2, 5, 0), ...linhas("conta-b", 0, 27, 5)];
    const { porCliente } = montarSaude(entrada({ metricas: m, relatorios: [{ account_id: "conta-b", created_at: "2026-12-04T12:00:00Z" }] }));
    expect(porCliente.get(A)!.cor).toBe("amarelo");
    expect(porCliente.get(A)!.sinais.map((s) => s.curto)).toEqual(expect.arrayContaining(["gasto zero 3d", "sem relatório"]));
    expect(porCliente.get(B)!.sinais.find((s) => s.curto === "sem relatório")!.texto).toMatch(/04\/12/);
  });

  it("Vigia de Gasto: gasto vermelho vira vermelho; saldo baixo do painel vira amarelo; sem saldo vira vermelho", () => {
    const m = [...linhas("conta-a", 0, 27, 5), ...linhas("conta-b", 0, 27, 5)];
    const conta = (contaId: string, cor: "vermelho" | "amarelo", saldoStatus: "baixo" | null, motivos: string[]) => ({ conta: contaId, clienteId: null, contasIds: [contaId], nome: contaId, cor, motivos, plataformas: [], gastoMes: 0, projecao: 0, teto: 1, ontem: 0, mediaAnterior: 0, ritmo7: 0, saldo: null, saldoStatus, recarga: saldoStatus ? 500 : null });
    const vigia: VigiaDeGasto = { contas: [conta("conta-a", "vermelho", null, ["projeção Meta passa do teto Meta"]), conta("conta-b", "amarelo", "baixo", ["Saldo baixo — recarregar R$ 500,00"])], porCor: { vermelho: 1, amarelo: 0, cinza: 0, verde: 1 }, ultimaSincronizacao: null, desatualizado: false, dadosAte: null, semGastoSincronizado: [] };
    const { porCliente } = montarSaude(entrada({ metricas: m, vigia }));
    expect(porCliente.get(A)!.cor).toBe("vermelho");
    expect(porCliente.get(A)!.sinais[0]!.texto).toMatch(/passa do teto/);
    expect(porCliente.get(B)!.cor).toBe("amarelo");
    expect(porCliente.get(B)!.motivo).toBe("saldo baixo");
    expect(porCliente.get(B)!.sinais[0]!.texto).toMatch(/recarregar R\$ 500,00/);
    const semSaldo: VigiaDeGasto = { ...vigia, contas: [{ ...conta("conta-b", "vermelho", null, ["Sem saldo — recarregar R$ 700,00"]), saldoStatus: "esgotado", recarga: 700 }] };
    const r = montarSaude(entrada({ metricas: m, vigia: semSaldo })).porCliente.get(B)!;
    expect([r.cor, r.motivo, r.sinais.some((s) => s.curto === "Vigia: gasto")]).toEqual(["vermelho", "sem saldo", false]);
  });

  it("a marcação manual vale acima do automático e conta no MRR em risco", () => {
    const m = [...linhas("conta-a", 0, 27, 5), ...linhas("conta-b", 0, 27, 5)];
    const { porCliente, resumo } = montarSaude(
      entrada({
        metricas: m,
        faturas: [{ cliente_id: A, vencimento: "2026-12-01" }],
        marcacoes: [
          { cliente_id: A, cor: "verde", motivo: "acordo de pagamento", atualizado_em: "2026-12-29T12:00:00Z" },
          { cliente_id: C, cor: "vermelho", motivo: "insatisfeito", atualizado_em: "2026-12-29T12:00:00Z" },
        ],
      }),
    );
    expect(porCliente.get(A)).toMatchObject({ cor: "verde", automatica: "vermelho", motivo: "acordo de pagamento" });
    expect(porCliente.get(C)).toMatchObject({ cor: "vermelho", motivo: "insatisfeito", marcacao: { quando: "29/12" } });
    expect(resumo).toMatchObject({ vermelhos: 1, mrrEmRisco: 0, marcacoesLidas: true });
    expect(montarSaude(entrada({ marcacoes: null })).resumo.marcacoesLidas).toBe(false);
  });
});
