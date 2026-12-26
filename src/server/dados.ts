import "server-only";
import configBruta from "../../config/cerebro-areas.json";
import { montarRetrato } from "@/lib/cerebro";
import { conferirConfigCerebro } from "@/lib/config-cerebro";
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

function falhaDeAmbiente(problemas: { nome: string; motivo: string }[]): FalhaGeral {
  return {
    tipo: "configuracao",
    titulo: "Falta configurar o escritório",
    detalhes: problemas.map((p) => `${p.nome}: ${p.motivo}`),
  };
}

/** Lê o Cérebro inteiro: todas as áreas e tabelas do arquivo de áreas. */
export async function lerCerebro(): Promise<LeituraCerebro> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas) };
  const config = conferirConfigCerebro(configBruta);
  if (!config.ok) {
    return { ok: false, falha: { tipo: "configuracao", titulo: "O arquivo de áreas tem um problema", detalhes: config.problemas } };
  }
  return montarRetrato({ url: amb.supabaseUrl, chave: amb.supabaseChave }, config.config, new Date());
}

/** Lê a lista de salas. */
export async function lerSalas(): Promise<LeituraSalas> {
  await exigirSessao();
  const amb = lerAmbiente();
  if (!amb.ok) return { ok: false, falha: falhaDeAmbiente(amb.problemas) };
  return listarSalas({ url: amb.supabaseUrl, chave: amb.supabaseChave }, new Date());
}
