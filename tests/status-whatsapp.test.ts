import { describe, expect, it } from "vitest";
import { statusDaConexao } from "@/lib/status-whatsapp";

// 31/12/2026 10:00 em São Paulo (13:00 UTC)
const AGORA = new Date("2026-12-31T13:00:00Z");
const min = (m: number) => new Date(AGORA.getTime() - m * 60_000).toISOString();
const base = { conectado: true, conectado_desde: "2026-12-31T10:15:00Z", ultimo_sinal: min(1), ultima_mensagem_em: min(30), motivo_desconexao: null, atualizado_em: min(1) };

describe("bolinha de status do Leitor de WhatsApp", () => {
  it("verde: conectado e sinal com menos de 5 minutos; o mouse mostra desde e última msg", () => {
    expect(statusDaConexao(base, AGORA)).toEqual({ cor: "verde", caiuAs: null, titulo: "conectado desde 07:15 · última msg 09:30" });
  });

  it("amarelo: conectado, sem mensagem há mais de 3 h entre 8h e 20h; fora desse horário, verde", () => {
    expect(statusDaConexao({ ...base, ultima_mensagem_em: min(200) }, AGORA).cor).toBe("amarelo");
    expect(statusDaConexao({ ...base, ultima_mensagem_em: null }, AGORA).cor).toBe("amarelo");
    const noite = new Date("2026-12-31T23:30:00Z"); // 20:30 em São Paulo
    expect(statusDaConexao({ ...base, ultimo_sinal: new Date(noite.getTime() - 60_000).toISOString(), ultima_mensagem_em: min(200) }, noite).cor).toBe("verde");
    // sinal entre 5 e 10 minutos: nem verde, nem caiu
    expect(statusDaConexao({ ...base, ultimo_sinal: min(7) }, AGORA).cor).toBe("amarelo");
  });

  it("vermelho: sinal com mais de 10 minutos ou desconectado, com 'caiu às' e o motivo", () => {
    expect(statusDaConexao({ ...base, ultimo_sinal: min(15) }, AGORA)).toEqual({ cor: "vermelho", caiuAs: "09:45", titulo: "caiu às 09:45" });
    expect(statusDaConexao({ ...base, conectado: false, atualizado_em: min(20), motivo_desconexao: "  sessão encerrada no celular " }, AGORA)).toEqual({ cor: "vermelho", caiuAs: "09:40", titulo: "caiu às 09:40 · sessão encerrada no celular" });
    expect(statusDaConexao({ conectado: true, ultimo_sinal: null }, AGORA).cor).toBe("vermelho");
  });
});
