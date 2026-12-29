import { describe, expect, it } from "vitest";
import { contarPorSala, sentarBonecos } from "@/components/escritorio/mapa";
import { lerEscritorio, type Boneco } from "@/lib/escritorio";
import { montarPlanta } from "@/lib/planta";
import { criarBancoFalso } from "./apoio/banco-falso";
import { CHAVE_SECRETA_NOVA } from "./apoio/chaves";

const AGORA = new Date("2026-12-28T15:00:00Z");
const ontem = new Date(AGORA.getTime() - 86_400_000).toISOString();

const b = (id: number, sala: string, convidadoEm: string[] = []) => ({ id, nome: `Chat ${id}`, sala, convidadoEm }) as Boneco;

describe("convidados no mapa", () => {
  it("o convidado ganha mesa na outra sala, depois dos principais", () => {
    const bonecos = [b(1, "Incubadora"), b(2, "Conteúdo", ["Incubadora", "Conteúdo"]), b(3, "Incubadora")];
    const quantos = contarPorSala(bonecos);
    // a sala principal repetida em convidadoEm não senta duas vezes
    expect(quantos).toEqual({ Incubadora: 3, Conteúdo: 1 });
    const { sentados, semMesa } = sentarBonecos(bonecos, 4, montarPlanta(quantos).lugares);
    const naIncubadora = sentados.filter((s) => s.lugar.sala === "Incubadora").map((s) => [s.boneco.id, !!s.convidado]);
    expect(naIncubadora).toEqual([
      [1, false],
      [3, false],
      [2, true],
    ]);
    expect(sentados.filter((s) => s.boneco.id === 2)).toHaveLength(2);
    expect(semMesa.size).toBe(0);
  });
});

describe("arquivados e convidados na leitura", () => {
  it("arquivado sai do mapa e da placa; os registros continuam dele; convidado não conta na outra sala", async () => {
    const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, {
      cerebro_participantes: { linhas: 3, registros: [
        { id: 1, nome: "Frente A", sala: "Incubadora", origem: "Frente A", status: "em_teste", ordem: 1, salas_convidado: ["Conteúdo", "Sala Que Não Existe"], arquivado: false },
        { id: 2, nome: "Frente B", sala: "Incubadora", origem: "Frente B", status: "em_teste", ordem: 2, arquivado: true },
        { id: 3, nome: "Vídeos", sala: "Conteúdo", origem: "Vídeos", status: "validado", ordem: 1 },
      ] },
      cerebro_registros: { linhas: 2, registros: [
        { id: 10, origem: "Frente A", tipo: "achado", texto: "ok", created_at: ontem },
        { id: 11, origem: "Frente B", tipo: "pendencia", texto: "ok", created_at: ontem },
      ] },
    });
    const r = await lerEscritorio({ url: "https://projeto-de-teste.supabase.co", chave: CHAVE_SECRETA_NOVA, buscar: banco.buscar }, AGORA);
    if (!r.ok) throw new Error("leitura falhou");
    expect(r.bonecos.map((x) => x.id)).toEqual([1, 3]);
    expect(r.arquivados.map((x) => x.id)).toEqual([2]);
    expect(r.bonecos[0]!.convidadoEm).toEqual(["Conteúdo"]);
    // o registro do arquivado não vira "sem dono"
    expect(r.semDono).toEqual([]);
    expect(r.arquivados[0]!.totalRegistros).toBe(1);
    const incubadora = r.placas.find((p) => p.sala === "Incubadora")!;
    expect(incubadora.numeros.find((n) => n.rotulo === "frentes em teste")!.valor).toBe("1");
    expect(incubadora.numeros.find((n) => n.rotulo === "pendências abertas")!.valor).toBe("0");
    const conteudo = r.placas.find((p) => p.sala === "Conteúdo")!;
    expect(conteudo.numeros.find((n) => n.rotulo === "registros da semana")!.valor).toBe("0");
  });
});
