import { describe, expect, it } from "vitest";
import { contagemInstagramVazia, ehAgenteInstagram, ehOdonto, estadoDaTaxaInstagram, lerEscritorio, pessoaDoRegistro, somarInstagram } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

// Exemplo ilustrativo. 28/12/2026 é segunda; 15h UTC = 12h em São Paulo.
const AGORA = new Date("2026-12-28T15:00:00Z");
const horasAtras = (n: number) => new Date(AGORA.getTime() - n * 3_600_000).toISOString();
const diasAtras = (n: number) => horasAtras(n * 24);
const O = "Agente Muse Instagram";

describe("painel do Agente Muse Instagram", () => {
  it("quem é o agente, odonto e como cada texto conta", () => {
    expect(ehAgenteInstagram({ sala: "Aquisição", nome: O, origens: [] })).toBe(true);
    expect(ehAgenteInstagram({ sala: "Aquisição", nome: "Agente LinkedIn Parceiros", origens: [] })).toBe(false);
    expect(["Dentista", "implantes", "Ortodontista", "Clínica odontológica", "Dermatologia"].map(ehOdonto)).toEqual([true, true, true, true, false]);
    expect(pessoaDoRegistro("Abordagem enviada: Instagram — @perfil.exemplo — dentista (SP)")).toBe("@perfil.exemplo");
    const c = contagemInstagramVazia();
    for (const t of ["Abordagem enviada: Instagram — @a — dentista", "Abordagem enviada: Instagram — @b — dermatologia", "Proposta respondida: Instagram — @a", "Call agendada: Instagram — @a", "Proposta fechada: Instagram — @a — R$1.800/mês", "Proposta perdida: Instagram — @b"]) expect(somarInstagram(c, t, t.includes("respondida") ? "odonto" : null)).toBe(true);
    expect(somarInstagram(c, "Convite enviado: LinkedIn — Pessoa")).toBe(false);
    expect(c).toEqual({ abordagens: 2, porSegmento: { odonto: 1, outras: 1 }, respostas: 1, respostasPorSegmento: { odonto: 1, outras: 0 }, diagnosticos: 1, fechadas: 1, semInteresse: 1, reais: 1800 });
    expect([estadoDaTaxaInstagram(19, 10), estadoDaTaxaInstagram(20, 2), estadoDaTaxaInstagram(20, 1), estadoDaTaxaInstagram(20, 0)]).toEqual(["aprendendo", "verde", "amarelo", "vermelho"]);
  });

  it("leitura: períodos, Odonto × Outras, a resposta no segmento da abordagem, taxas, rodada e termômetro", async () => {
    const p = (id: number, nome: string) => ({ id, nome, sala: "Aquisição", mesa: null, bloco_id: null, origem: nome, etapa: null, status: null, desempenho: null, motivo_desempenho: null, url_chat: null, ordem: id });
    const r = (id: number, texto: string, quando: string) => ({ id, sala_id: null, origem: O, bloco: "Evoluze", tipo: "resultado", texto, created_at: quando });
    const abordagens = Array.from({ length: 24 }, (_, i) => r(100 + i, `Abordagem enviada: Instagram — @perfil${i} — ${i % 2 ? "dermatologia" : "dentista"}`, diasAtras(i < 4 ? 0.1 : i < 10 ? 3 : 20)));
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 1, registros: [p(32, O)] },
      cerebro_registros: {
        linhas: 30,
        registros: [
          ...abordagens,
          r(1, "Rodada automática: Instagram 28/12 — 4 abordagens", horasAtras(1)),
          r(2, "Proposta respondida: Instagram — @perfil0", horasAtras(2)),
          r(3, "Proposta respondida: Instagram — @perfil1", diasAtras(2)),
          r(4, "Proposta respondida: Instagram — @perfil2", diasAtras(2)),
          r(5, "Call agendada: Instagram — @perfil0", horasAtras(1)),
          r(6, "Proposta fechada: Instagram — @perfil0 — R$1.500/mês", horasAtras(1)),
          r(7, "Proposta perdida: Instagram — @perfil1", horasAtras(1)),
        ].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      },
    });
    const l = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!l.ok) throw new Error("falhou");
    const ag = l.bonecos.find((b) => b.id === 32)!.termometro!;
    const d = ag.instagram!;
    expect([d.hoje.abordagens, d.d7.abordagens, d.d30.abordagens, d.total.abordagens]).toEqual([4, 10, 24, 24]);
    expect(d.total.porSegmento).toEqual({ odonto: 12, outras: 12 });
    expect(d.total.respostasPorSegmento).toEqual({ odonto: 2, outras: 1 });
    expect([d.total.respostas, d.total.diagnosticos, d.total.fechadas, d.total.semInteresse, d.total.reais]).toEqual([3, 1, 1, 1, 1500]);
    expect([d.taxaDeResposta, d.taxaDeDiagnostico]).toEqual([0.125, 1 / 3]);
    expect([d.estadoDaResposta, ag.estado, d.ultima?.texto.startsWith("Instagram 28/12"), d.naoRodouHoje]).toEqual(["verde", "verde", true, false]);
  });
});
