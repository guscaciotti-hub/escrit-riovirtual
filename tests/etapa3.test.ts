import { describe, expect, it } from "vitest";
import { lerEscritorio, sinalDosDias } from "@/lib/escritorio";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

const AGORA = new Date("2026-12-28T15:00:00Z");
const diasAtras = (n: number) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();

function acesso(tabelas: Parameters<typeof criarBancoFalso>[1]) {
  const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas);
  return { url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar };
}

const sala = (id: number, criadaHaDias: number) => ({ id, nome: `Sala ${id}`, estado: "aberta", canal: null, ordem: id, arquivada: false, created_at: diasAtras(criadaHaDias) });

describe("escritório: dias sem registro", () => {
  it("sinal: até 6 dias ok, 7 a 13 atenção, 14 ou mais parado", () => {
    expect([0, 6, 7, 13, 14, 40].map(sinalDosDias)).toEqual(["ok", "ok", "atencao", "atencao", "parado", "parado"]);
    expect(sinalDosDias(null)).toBeNull();
  });

  it("conta do último registro da sala ou, sem registro, de quando a sala foi criada", async () => {
    const lido = await lerEscritorio(
      acesso({
        cerebro_salas: { linhas: 3, registros: [sala(1, 30), sala(2, 9), sala(3, 20)] },
        cerebro_itens: { linhas: 0, registros: [] },
        cerebro_registros: {
          linhas: 3,
          registros: [
            { id: 1, sala_id: 1, created_at: diasAtras(20) },
            { id: 2, sala_id: 1, created_at: diasAtras(2) },
            { id: 3, sala_id: null, created_at: diasAtras(0) },
          ],
        },
      }),
      AGORA,
    );
    expect(lido.ok && lido.salas.map((s) => [s.id, s.diasParado, s.sinal])).toEqual([
      [1, 2, "ok"],
      [2, 9, "atencao"],
      [3, 20, "parado"],
    ]);
  });

  it("sem a tabela de registros o escritório abre, sem sinal", async () => {
    const lido = await lerEscritorio(acesso({ cerebro_salas: { linhas: 1, registros: [sala(1, 3)] }, cerebro_itens: { linhas: 0, registros: [] } }), AGORA);
    expect(lido.ok && lido.salas.map((s) => [s.diasParado, s.sinal])).toEqual([[null, null]]);
  });
});
