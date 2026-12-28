import "server-only";
import configBruta from "../../config/cerebro-areas.json";
import { montarRetrato } from "@/lib/cerebro";
import { conferirConfigCerebro } from "@/lib/config-cerebro";
import { formatarHora } from "@/lib/formato";
import { lerEscritorio as lerEscritorioDoBanco, type LeituraEscritorio } from "@/lib/escritorio";
import { lerJames as lerJamesDoBanco, type LeituraJames } from "@/lib/james";
import { lerReator as lerReatorDoBanco, type LeituraReator } from "@/lib/reator";
import { lerSalaCompleta, listarSalas } from "@/lib/salas";
import type { FalhaGeral, LeituraCerebro, LeituraSala, LeituraSalas } from "@/lib/tipos";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * Leituras do banco para as telas.
 *
 * Toda função daqui começa conferindo a sessão e lê o banco na hora, sem
 * guardar resultado: cada abertura da tela é uma leitura nova. Este arquivo
 * não tem nenhuma função que grave no banco (a escrita fica em salas-acoes.ts).
 */

function falhaDeConfiguracao(titulo: string, detalhes: string[], agora: Date): FalhaGeral {
  return { tipo: "configuracao", titulo, detalhes, tentadoEmHora: formatarHora(agora) };
}

function falhaDeAmbiente(problemas: { nome: string; motivo: string }[], agora: Date): FalhaGeral {
  return falhaDeConfiguracao("Falta configurar o escritório", problemas.map((p) => `${p.nome}: ${p.motivo}`), agora);
}

/** Lê o Cérebro inteiro: todas as áreas e tabelas do arquivo de áreas. */
export async function lerCerebro(): Promise<LeituraCerebro> {
  await exigirSessao();
  const agora = new Date();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  const config = conferirConfigCerebro(configBruta);
  if (!config.ok) return { ok: false, falha: falhaDeConfiguracao("O arquivo de áreas tem um problema", config.problemas, agora) };
  return montarRetrato({ url: amb.supabaseUrl, chave: amb.supabaseChave }, config.config, agora);
}

/** Lê os seis blocos do Reator, na página Cérebro. */
export async function lerReator(): Promise<LeituraReator> {
  await exigirSessao();
  const agora = new Date();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  return lerReatorDoBanco({ url: amb.supabaseUrl, chave: amb.supabaseChave }, agora);
}

/** Lê a lista de salas. */
export async function lerSalas(): Promise<LeituraSalas> {
  await exigirSessao();
  const agora = new Date();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  return listarSalas({ url: amb.supabaseUrl, chave: amb.supabaseChave }, agora);
}

/** Lê o escritório: as salas e há quantos dias cada uma está sem registro. */
export async function lerEscritorio(): Promise<LeituraEscritorio> {
  await exigirSessao();
  const agora = new Date();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  return lerEscritorioDoBanco({ url: amb.supabaseUrl, chave: amb.supabaseChave }, agora);
}

/** Lê o James: retratos, promessas abertas e o link da conversa. */
export async function lerJames(): Promise<LeituraJames> {
  await exigirSessao();
  const agora = new Date();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  return lerJamesDoBanco({ url: amb.supabaseUrl, chave: amb.supabaseChave }, agora);
}

/** Lê uma sala inteira pelo id do endereço (/salas/3). `sala` vem null quando o id não é de uma sala. */
export async function lerSala(params: Promise<{ id: string }>): Promise<LeituraSala> {
  await exigirSessao();
  const agora = new Date();
  const { id: texto } = await params;
  const id = /^[1-9]\d{0,9}$/.test(texto) ? Number(texto) : null;
  if (id === null) return { ok: true, sala: null, lidoEmHora: formatarHora(agora) };
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  return lerSalaCompleta({ url: amb.supabaseUrl, chave: amb.supabaseChave }, id, agora);
}
