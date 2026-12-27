import "server-only";
import configBruta from "../../config/cerebro-areas.json";
import { montarRetrato } from "@/lib/cerebro";
import { conferirConfigCerebro } from "@/lib/config-cerebro";
import { formatarHora } from "@/lib/formato";
import { listarSalas } from "@/lib/salas";
import type { FalhaGeral, LeituraCerebro, LeituraSalas } from "@/lib/tipos";
import { lerAmbiente } from "./ambiente";
import { exigirSessao } from "./sessao";

/**
 * Leituras do banco para as telas.
 *
 * Toda função daqui começa conferindo a sessão e lê o banco na hora, sem
 * guardar resultado: cada abertura da tela é uma leitura nova. Este arquivo
 * não tem nenhuma função que grave no banco.
 */

function falhaDeConfiguracao(titulo: string, detalhes: string[], agora: Date): FalhaGeral {
  return { tipo: "configuracao", titulo, detalhes, tentadoEm: agora.toISOString(), tentadoEmHora: formatarHora(agora) };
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

/** Lê a lista de salas. */
export async function lerSalas(): Promise<LeituraSalas> {
  await exigirSessao();
  const agora = new Date();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas, agora) };
  return listarSalas({ url: amb.supabaseUrl, chave: amb.supabaseChave }, agora);
}
