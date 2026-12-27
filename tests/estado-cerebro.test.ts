import { describe, expect, it } from "vitest";
import { areaFalada, datasQueFaltam, estadoDaLinha } from "../src/components/cerebro/estado";
import { codigoDoErro } from "../src/components/comum/codigo-do-erro";
import { esperaParaRepetir } from "../src/components/comum/use-releitura";
import type { RetratoArea, RetratoTabela } from "../src/lib/tipos";

// Todos os números daqui são exemplos ilustrativos.
const tabela = (mudancas: Partial<RetratoTabela> = {}): RetratoTabela => ({
  chave: "area:0",
  nome: "Tabela",
  total: 100,
  aproximado: false,
  temData: true,
  ultimaData: "2026-09-01T00:00:00.000Z",
  dataTexto: "1 set 2026",
  haQuanto: "há 116 dias",
  diasDesde: 116,
  vivo: false,
  dataPendente: false,
  erro: null,
  erroData: null,
  ...mudancas,
});

const area = (tabelas: RetratoTabela[], mudancas: Partial<RetratoArea> = {}): RetratoArea => ({
  id: "area",
  nome: "Prospecção",
  total: tabelas.reduce((soma, t) => soma + (t.total ?? 0), 0),
  aproximado: false,
  vivas: tabelas.filter((t) => t.vivo).length,
  comErro: tabelas.filter((t) => t.erro).length,
  tabelas,
  ...mudancas,
});

const semData = { ultimaData: null, dataTexto: null, haQuanto: null, diasDesde: null };
const pendente = tabela({ ...semData, dataPendente: true });
const falhada = tabela({ ...semData, erroData: "Não foi possível ler a data." });

describe("o que se diz de uma área", () => {
  it("com tudo lido, conta as vivas e não fala de data", () => {
    expect(datasQueFaltam(area([tabela(), tabela()]))).toBe(0);
    expect(areaFalada(area([tabela(), tabela({ vivo: true })]))).toBe("Prospecção: 200 registros, 1 de 2 tabelas vivas");
  });

  it("com a data ainda a caminho ou falhada, avisa que ela não foi lida", () => {
    expect(datasQueFaltam(area([tabela(), pendente]))).toBe(1);
    expect(datasQueFaltam(area([falhada, pendente]))).toBe(2);
    expect(areaFalada(area([tabela(), pendente]))).toBe("Prospecção: 200 registros, 0 de 2 tabelas vivas, 1 data não lida");
    expect(areaFalada(area([falhada, pendente]))).toBe("Prospecção: 200 registros, 0 de 2 tabelas vivas, 2 datas não lidas");
  });

  it("tabela que não tem data nenhuma não conta como data que falta", () => {
    expect(datasQueFaltam(area([tabela({ ...semData, temData: false })]))).toBe(0);
  });

  it("junta tabela não lida e data não lida na mesma frase", () => {
    const comFalha = tabela({ ...semData, total: null, erro: "O banco não respondeu." });
    expect(areaFalada(area([pendente, comFalha]))).toBe("Prospecção: 100 registros, 0 de 2 tabelas vivas, 1 data não lida, 1 tabela não lida");
  });

  it("a linha da tabela diz o mesmo: lendo, data não lida ou parada", () => {
    expect([pendente, falhada, tabela()].map(estadoDaLinha)).toEqual(["lendo", "errodata", "parado"]);
  });
});

describe("repetição de uma leitura cortada", () => {
  it("é na hora da primeira vez e depois espera cada vez mais, até 5 minutos", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 40].map(esperaParaRepetir)).toEqual([0, 10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000, 300_000]);
  });
});

describe("código do erro", () => {
  it("só o erro que veio do servidor tem código", () => {
    expect(codigoDoErro(Object.assign(new Error("algo"), { digest: "4242" }))).toBe("4242");
    expect(codigoDoErro(new Error("Connection closed."))).toBe("");
    expect(codigoDoErro(new TypeError("network error"))).toBe("");
    expect([null, undefined, "texto", { digest: 1 }].map(codigoDoErro)).toEqual(["", "", "", ""]);
  });
});
