/**
 * Lê e confere o arquivo de áreas do Cérebro (config/cerebro-areas.json).
 *
 * É neste arquivo que o dono acrescenta áreas e tabelas. Por isso a conferência
 * é rígida e as mensagens são em português, dizendo onde está o problema.
 *
 * Nome de tabela e de coluna só pode ter letras minúsculas, números e
 * sublinhado. Essa regra também é uma trava de segurança: esses nomes entram
 * no endereço da consulta ao banco, e com ela nada além de um nome cabe ali.
 */

export interface TabelaConfig {
  /** Nome técnico no banco. Fica só no servidor. */
  tabela: string;
  /** Nome em português que aparece na tela. */
  nome: string;
  /** Coluna que guarda a data do registro. null quando a tabela não tem. */
  data: string | null;
  /** true para tabela muito grande: contagem por estimativa e data lida à parte. */
  grande: boolean;
}

export interface AreaConfig {
  id: string;
  nome: string;
  tabelas: TabelaConfig[];
}

export interface ConfigCerebro {
  centro: string;
  vivoAteDias: number;
  areas: AreaConfig[];
}

export type ConfigConferida = { ok: true; config: ConfigCerebro } | { ok: false; problemas: string[] };

const NOME_TECNICO = /^[a-z_][a-z0-9_]{0,62}$/;
const ID_AREA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAXIMO_AREAS = 24;
const MAXIMO_TABELAS_POR_AREA = 40;

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textoPreenchido(valor: unknown, maximo: number): valor is string {
  return typeof valor === "string" && valor.trim().length > 0 && valor.length <= maximo && valor === valor.trim();
}

export function conferirConfigCerebro(bruto: unknown): ConfigConferida {
  const problemas: string[] = [];
  if (!ehObjeto(bruto)) return { ok: false, problemas: ["O arquivo de áreas precisa ser um objeto com \"centro\", \"vivoAteDias\" e \"areas\"."] };

  const centro = bruto.centro;
  if (!textoPreenchido(centro, 40)) problemas.push("\"centro\" precisa ser um texto curto, como \"Direção\".");

  const vivoAteDias = bruto.vivoAteDias;
  if (typeof vivoAteDias !== "number" || !Number.isInteger(vivoAteDias) || vivoAteDias < 1 || vivoAteDias > 3650) {
    problemas.push("\"vivoAteDias\" precisa ser um número inteiro de dias, como 7.");
  }

  const areasBrutas = bruto.areas;
  const areas: AreaConfig[] = [];
  if (!Array.isArray(areasBrutas) || areasBrutas.length === 0) {
    problemas.push("\"areas\" precisa ser uma lista com pelo menos uma área.");
  } else if (areasBrutas.length > MAXIMO_AREAS) {
    problemas.push(`São ${areasBrutas.length} áreas. O limite é ${MAXIMO_AREAS}.`);
  } else {
    const idsVistos = new Set<string>();
    const tabelasVistas = new Map<string, string>();
    areasBrutas.forEach((areaBruta: unknown, i: number) => {
      const onde = `Área ${i + 1}`;
      if (!ehObjeto(areaBruta)) {
        problemas.push(`${onde}: precisa ser um objeto com "id", "nome" e "tabelas".`);
        return;
      }
      const nomeArea = textoPreenchido(areaBruta.nome, 40) ? areaBruta.nome : null;
      const rotulo = nomeArea ? `${onde} (${nomeArea})` : onde;
      if (!nomeArea) problemas.push(`${onde}: falta o "nome" em português.`);

      const id = areaBruta.id;
      if (typeof id !== "string" || !ID_AREA.test(id) || id.length > 40) {
        problemas.push(`${rotulo}: o "id" só pode ter letras minúsculas sem acento, números e hífen.`);
      } else if (idsVistos.has(id)) {
        problemas.push(`${rotulo}: o "id" "${id}" já foi usado em outra área.`);
      } else {
        idsVistos.add(id);
      }

      const tabelasBrutas = areaBruta.tabelas;
      const tabelas: TabelaConfig[] = [];
      if (!Array.isArray(tabelasBrutas) || tabelasBrutas.length === 0) {
        problemas.push(`${rotulo}: "tabelas" precisa ser uma lista com pelo menos uma tabela.`);
      } else if (tabelasBrutas.length > MAXIMO_TABELAS_POR_AREA) {
        problemas.push(`${rotulo}: são ${tabelasBrutas.length} tabelas. O limite por área é ${MAXIMO_TABELAS_POR_AREA}.`);
      } else {
        tabelasBrutas.forEach((tabelaBruta: unknown, j: number) => {
          const ondeTabela = `${rotulo}, tabela ${j + 1}`;
          if (!ehObjeto(tabelaBruta)) {
            problemas.push(`${ondeTabela}: precisa ser um objeto com "tabela", "nome" e "data".`);
            return;
          }
          const nome = textoPreenchido(tabelaBruta.nome, 60) ? tabelaBruta.nome : null;
          const rotuloTabela = nome ? `${ondeTabela} (${nome})` : ondeTabela;
          if (!nome) problemas.push(`${ondeTabela}: falta o "nome" em português.`);

          const tabela = tabelaBruta.tabela;
          let tabelaValida: string | null = null;
          if (typeof tabela !== "string" || !NOME_TECNICO.test(tabela)) {
            problemas.push(`${rotuloTabela}: "tabela" precisa ser o nome da tabela no banco, só com letras minúsculas, números e sublinhado.`);
          } else if (tabelasVistas.has(tabela)) {
            problemas.push(`${rotuloTabela}: esta tabela do banco já aparece em ${tabelasVistas.get(tabela)}.`);
          } else {
            tabelasVistas.set(tabela, rotuloTabela);
            tabelaValida = tabela;
          }

          const data = tabelaBruta.data;
          let dataValida: string | null = null;
          if (data === null || data === undefined) {
            dataValida = null;
          } else if (typeof data !== "string" || !NOME_TECNICO.test(data)) {
            problemas.push(`${rotuloTabela}: "data" precisa ser o nome da coluna de data, ou null quando a tabela não tem.`);
          } else {
            dataValida = data;
          }

          const grande = tabelaBruta.grande;
          if (grande !== undefined && typeof grande !== "boolean") {
            problemas.push(`${rotuloTabela}: "grande" só pode ser true ou false.`);
          }

          if (nome && tabelaValida) tabelas.push({ tabela: tabelaValida, nome, data: dataValida, grande: grande === true });
        });
      }

      if (nomeArea && typeof id === "string") areas.push({ id, nome: nomeArea, tabelas });
    });
  }

  if (problemas.length > 0) return { ok: false, problemas };
  return { ok: true, config: { centro: centro as string, vivoAteDias: vivoAteDias as number, areas } };
}
