/**
 * Monta o retrato do Cérebro: lê cada tabela do arquivo de áreas e junta
 * os números por área.
 *
 * Puro: recebe o acesso ao banco, a configuração e o instante da leitura.
 * Nada aqui guarda resultado de uma leitura para a próxima.
 */
import type { ConfigCerebro, TabelaConfig } from "./config-cerebro.ts";
import { diasCorridosEntre, formatarDataCurta, formatarHora, haQuantoTempo, lerDataDoBanco } from "./formato.ts";
import {
  emParalelo,
  lerContagem,
  lerContagemEData,
  lerUltimaData,
  type AcessoBanco,
  type ErroLeitura,
  type Leitura,
  type TipoErroLeitura,
} from "./postgrest.ts";
import type { DataTardia, FalhaGeral, LeituraCerebro, Retrato, RetratoArea, RetratoTabela } from "./tipos.ts";

/** Quantas consultas ao banco correm ao mesmo tempo. */
const CONSULTAS_SIMULTANEAS = 10;

/**
 * Tempo máximo da leitura inteira. Cada pedido tem o próprio limite, mas as
 * tabelas entram em fila: com o banco sem responder, os limites se somariam
 * e a tela de falha demoraria 40 segundos. Passado este prazo, o que ainda
 * não respondeu conta como não lido.
 */
export const PRAZO_DA_LEITURA_MS = 12_000;

interface CamposDeData {
  ultimaData: string | null;
  dataTexto: string | null;
  haQuanto: string | null;
  diasDesde: number | null;
  vivo: boolean;
}

const SEM_DATA: CamposDeData = { ultimaData: null, dataTexto: null, haQuanto: null, diasDesde: null, vivo: false };

function camposDeData(valor: string | null, agora: Date, vivoAteDias: number): CamposDeData {
  const instante = valor === null ? null : lerDataDoBanco(valor);
  if (!instante) return SEM_DATA;
  const diasDesde = diasCorridosEntre(instante, agora);
  return {
    ultimaData: instante.toISOString(),
    dataTexto: formatarDataCurta(instante),
    haQuanto: haQuantoTempo(diasDesde),
    diasDesde,
    vivo: diasDesde <= vivoAteDias,
  };
}

interface Item {
  chave: string;
  indiceArea: number;
  tabela: TabelaConfig;
}

type LeituraDaTabela =
  | { modo: "com-data"; leitura: Leitura<{ total: number; ultimaData: string | null }> }
  | { modo: "so-total"; leitura: Leitura<number> }
  | { modo: "grande"; leitura: Leitura<number> };

async function lerTabela(acesso: AcessoBanco, tabela: TabelaConfig): Promise<LeituraDaTabela> {
  if (tabela.grande) return { modo: "grande", leitura: await lerContagem(acesso, tabela.tabela, true) };
  if (tabela.data) return { modo: "com-data", leitura: await lerContagemEData(acesso, tabela.tabela, tabela.data) };
  return { modo: "so-total", leitura: await lerContagem(acesso, tabela.tabela, false) };
}

function linhaDoRetrato(item: Item, lida: LeituraDaTabela, agora: Date, vivoAteDias: number): RetratoTabela {
  const base = { chave: item.chave, nome: item.tabela.nome, temData: item.tabela.data !== null };
  if (!lida.leitura.ok) {
    return { ...base, total: null, aproximado: false, ...SEM_DATA, dataPendente: false, erro: lida.leitura.erro.mensagem, erroData: null };
  }
  if (lida.modo === "com-data" && lida.leitura.ok) {
    const { total, ultimaData } = lida.leitura.valor;
    return { ...base, total, aproximado: false, ...camposDeData(ultimaData, agora, vivoAteDias), dataPendente: false, erro: null, erroData: null };
  }
  const total = (lida.leitura as { ok: true; valor: number }).valor;
  const grande = lida.modo === "grande";
  return { ...base, total, aproximado: grande, ...SEM_DATA, dataPendente: grande && base.temData, erro: null, erroData: null };
}

function falhaGeral(erros: ErroLeitura[], agora: Date): FalhaGeral {
  const tentativa = { tentadoEm: agora.toISOString(), tentadoEmHora: formatarHora(agora) };
  const contagem = new Map<TipoErroLeitura, number>();
  for (const erro of erros) contagem.set(erro.tipo, (contagem.get(erro.tipo) ?? 0) + 1);
  const maisComum = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (maisComum === "chave-recusada") {
    return {
      tipo: "chave-recusada",
      titulo: "O banco recusou a chave",
      detalhes: [
        "A chave guardada em SUPABASE_SERVICE_ROLE_KEY não foi aceita pelo Supabase.",
        "Confira se ela é a chave de servidor deste projeto e se SUPABASE_URL aponta para o mesmo projeto. Depois de corrigir na Vercel, publique de novo.",
      ],
      ...tentativa,
    };
  }
  return {
    tipo: "sem-conexao",
    titulo: "Não deu para ler o banco agora",
    detalhes: [
      erros.find((erro) => erro.tipo === maisComum)?.mensagem ?? "Nenhuma tabela respondeu.",
      "Nenhuma tabela pôde ser lida nesta tentativa. Tente de novo em instantes.",
    ],
    ...tentativa,
  };
}

/**
 * Lê todas as tabelas do arquivo de áreas e monta o retrato.
 *
 * As tabelas marcadas como grandes entram com o total estimado e a data
 * pendente; a data delas é lida em paralelo e entregue em `datasTardias`.
 */
export async function montarRetrato(
  banco: AcessoBanco,
  config: ConfigCerebro,
  agora: Date,
  prazoMs: number = PRAZO_DA_LEITURA_MS,
): Promise<LeituraCerebro> {
  const acesso: AcessoBanco = { ...banco, prazo: AbortSignal.timeout(prazoMs) };
  const itens: Item[] = config.areas.flatMap((area, indiceArea) =>
    area.tabelas.map((tabela, j) => ({ chave: `${area.id}:${j}`, indiceArea, tabela })),
  );

  // As datas lentas começam junto com o resto, para o tempo delas correr em paralelo.
  const lentas = itens.filter((item) => item.tabela.grande && item.tabela.data !== null);
  const leiturasLentas = lentas.map((item) =>
    lerUltimaData(acesso, item.tabela.tabela, item.tabela.data as string).catch(
      (): Leitura<string | null> => ({ ok: false, erro: { tipo: "resposta-inesperada", mensagem: "Não foi possível ler a data." } }),
    ),
  );

  const lidas = await emParalelo(itens, CONSULTAS_SIMULTANEAS, (item) => lerTabela(acesso, item.tabela));

  const erros = lidas.flatMap((lida) => (lida.leitura.ok ? [] : [lida.leitura.erro]));
  if (itens.length > 0 && erros.length === itens.length) return { ok: false, falha: falhaGeral(erros, agora) };

  const linhas = itens.map((item, i) => linhaDoRetrato(item, lidas[i] as LeituraDaTabela, agora, config.vivoAteDias));

  const areas: RetratoArea[] = config.areas.map((area, indiceArea) => {
    const tabelas = linhas.filter((_, i) => itens[i]?.indiceArea === indiceArea);
    const nadaLido = tabelas.length > 0 && tabelas.every((t) => t.total === null);
    return {
      id: area.id,
      nome: area.nome,
      total: nadaLido ? null : tabelas.reduce((soma, t) => soma + (t.total ?? 0), 0),
      aproximado: tabelas.some((t) => t.aproximado),
      vivas: tabelas.filter((t) => t.vivo).length,
      comErro: tabelas.filter((t) => t.erro !== null).length,
      tabelas,
    };
  });

  const retrato: Retrato = {
    lidoEm: agora.toISOString(),
    lidoEmHora: formatarHora(agora),
    centro: config.centro,
    vivoAteDias: config.vivoAteDias,
    totalGeral: areas.reduce((soma, a) => soma + (a.total ?? 0), 0),
    aproximado: areas.some((a) => a.aproximado),
    totalTabelas: linhas.length,
    tabelasVivas: linhas.filter((t) => t.vivo).length,
    tabelasComErro: linhas.filter((t) => t.erro !== null).length,
    areas,
  };

  // Só fica pendente a data de tabela grande cujo total foi lido.
  const pendentes = lentas
    .map((item, i) => ({ item, leitura: leiturasLentas[i] as Promise<Leitura<string | null>> }))
    .filter(({ item }) => linhas.find((l) => l.chave === item.chave)?.dataPendente === true);

  const datasTardias: Promise<DataTardia[]> | null =
    pendentes.length === 0
      ? null
      : Promise.all(
          pendentes.map(async ({ item, leitura }): Promise<DataTardia> => {
            const lida = await leitura;
            if (!lida.ok) return { chave: item.chave, ...SEM_DATA, erro: "Não foi possível ler a data." };
            return { chave: item.chave, ...camposDeData(lida.valor, agora, config.vivoAteDias), erro: null };
          }),
        );

  return { ok: true, retrato, datasTardias };
}
