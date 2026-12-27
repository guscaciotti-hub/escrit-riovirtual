/**
 * O que as telas recebem do servidor.
 *
 * Aqui só entram nomes em português e chaves opacas ("financeiro:0").
 * O nome técnico das tabelas e o nome das colunas nunca saem do servidor.
 * Datas e horas já chegam escritas, no horário de São Paulo, para o texto
 * ser idêntico no servidor e no navegador.
 */

/** Uma tabela dentro de uma área do Cérebro. */
export interface RetratoTabela {
  /** Identificador opaco, estável enquanto a ordem do arquivo de áreas não mudar. */
  chave: string;
  /** Nome em português, do arquivo de áreas. */
  nome: string;
  /** Quantidade de registros. null quando a leitura falhou. */
  total: number | null;
  /** true quando o total é estimativa do banco (tabela marcada como grande). */
  aproximado: boolean;
  /** false quando a tabela não tem coluna de data no arquivo de áreas. */
  temData: boolean;
  /** Data do registro mais recente em ISO 8601. null se vazia, sem data, pendente ou com erro. */
  ultimaData: string | null;
  /** A mesma data por extenso: "25 dez 2026". */
  dataTexto: string | null;
  /** Há quanto tempo: "hoje", "ontem", "há 3 dias", "há 6 meses". */
  haQuanto: string | null;
  /** Dias corridos entre o registro mais recente e a leitura, no calendário de São Paulo. */
  diasDesde: number | null;
  /** true quando o registro mais recente tem até `vivoAteDias` dias. */
  vivo: boolean;
  /** true quando a data ainda está sendo lida e chega depois do resto. */
  dataPendente: boolean;
  /** Motivo, em português, de a leitura ter falhado. null quando deu certo. */
  erro: string | null;
  /** Preenchido quando o total foi lido mas a data, que chega depois, não pôde ser. */
  erroData: string | null;
}

/** Uma área do Cérebro: um nó da rede. */
export interface RetratoArea {
  id: string;
  nome: string;
  /** Soma dos registros das tabelas lidas. null quando nenhuma tabela da área pôde ser lida: não ler não é ter zero. */
  total: number | null;
  /** true quando alguma parcela do total é estimativa. */
  aproximado: boolean;
  /** Quantas tabelas da área estão vivas. */
  vivas: number;
  /** Quantas tabelas da área não puderam ser lidas. */
  comErro: number;
  tabelas: RetratoTabela[];
}

/** Tudo o que a tela Cérebro mostra, lido do banco naquele instante. */
export interface Retrato {
  /** Momento da leitura, em ISO 8601. */
  lidoEm: string;
  /** Hora da leitura em São Paulo: "08:07". */
  lidoEmHora: string;
  /** Nome do nó central. */
  centro: string;
  /** Limite, em dias, para uma tabela contar como viva. */
  vivoAteDias: number;
  /** Soma dos registros das tabelas lidas. As não lidas ficam de fora e são contadas em `tabelasComErro`. */
  totalGeral: number;
  /** true quando alguma parcela do total geral é estimativa. */
  aproximado: boolean;
  totalTabelas: number;
  tabelasVivas: number;
  tabelasComErro: number;
  areas: RetratoArea[];
}

/** A data de uma tabela grande, que chega alguns segundos depois do resto. */
export interface DataTardia {
  chave: string;
  ultimaData: string | null;
  dataTexto: string | null;
  haQuanto: string | null;
  diasDesde: number | null;
  vivo: boolean;
  /** Motivo de a data não ter sido lida. null quando deu certo. */
  erro: string | null;
}

/** Problema que impede a tela inteira de ser montada. */
export interface FalhaGeral {
  tipo: "configuracao" | "chave-recusada" | "sem-conexao";
  titulo: string;
  /** Explicação em português. Nunca contém chave, senha ou nome técnico de tabela. */
  detalhes: string[];
  /** Hora da tentativa em São Paulo: "08:07". */
  tentadoEmHora: string;
}

/** Resultado da leitura do Cérebro. */
export type LeituraCerebro =
  | {
      ok: true;
      retrato: Retrato;
      /**
       * Datas que ainda estão sendo lidas (tabelas grandes). O servidor nunca
       * rejeita a promessa: em caso de falha, o item vem com `erro` preenchido.
       * No navegador ela só rejeita se a conexão cair antes de as datas chegarem.
       * null quando não há nada pendente.
       */
      datasTardias: Promise<DataTardia[]> | null;
    }
  | { ok: false; falha: FalhaGeral };

/** Uma sala, como aparece na lista de salas. */
export interface SalaResumo {
  id: number;
  nome: string;
  estado: "aberta" | "parcial" | "fechada";
  canal: string | null;
}

export type LeituraSalas = { ok: true; salas: SalaResumo[]; lidoEmHora: string } | { ok: false; falha: FalhaGeral };
