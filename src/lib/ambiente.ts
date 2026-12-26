/**
 * Lê e confere as três variáveis de ambiente do escritório.
 *
 * - SUPABASE_URL               endereço do projeto, por exemplo https://abc.supabase.co
 * - SUPABASE_SERVICE_ROLE_KEY  chave de servidor do Supabase (segredo)
 * - ESCRITORIO_SENHA_HASH      hash da senha de entrada (segredo)
 *
 * Este módulo é puro: recebe o ambiente por parâmetro e nunca põe o valor de
 * uma variável numa mensagem. Quem lê process.env é src/server/ambiente.ts.
 */
import { classificarChaveSupabase } from "./chave-supabase.ts";
import { lerHashSenha, limparValorColado, type HashSenha } from "./senha.ts";

export type NomeVariavel = "SUPABASE_URL" | "SUPABASE_SERVICE_ROLE_KEY" | "ESCRITORIO_SENHA_HASH";

export interface ProblemaVariavel {
  nome: NomeVariavel;
  tipo: "ausente" | "invalida";
  /** Explicação em português. Nunca contém o valor da variável. */
  motivo: string;
}

export interface SenhaConfigurada {
  /** O texto exato da variável, já limpo. Entra na derivação da chave de sessão. */
  texto: string;
  hash: HashSenha;
}

export interface AmbienteCompleto {
  ok: true;
  supabaseUrl: string;
  supabaseChave: string;
  senha: SenhaConfigurada;
}

export interface AmbienteComProblema {
  ok: false;
  problemas: ProblemaVariavel[];
  /** Preenchido quando a senha, sozinha, está bem configurada. */
  senha: SenhaConfigurada | null;
}

export type Ambiente = AmbienteCompleto | AmbienteComProblema;

export type VariaveisDeAmbiente = Readonly<Record<string, string | undefined>>;

function lerUrl(bruto: string): { url: string } | { motivo: string } {
  let url: URL;
  try {
    url = new URL(bruto);
  } catch {
    return { motivo: "Não é um endereço válido. Deve ser algo como https://abc.supabase.co." };
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    return { motivo: "O endereço precisa começar com https://." };
  }
  if (url.username || url.password || url.search || url.hash) {
    return { motivo: "Use só o endereço do projeto, sem usuário, senha ou parâmetros." };
  }
  const caminho = url.pathname.replace(/\/+$/, "");
  if (caminho !== "" && caminho !== "/rest/v1") {
    return { motivo: "Use só o endereço do projeto, sem caminho depois do domínio." };
  }
  return { url: url.origin };
}

export function interpretarAmbiente(env: VariaveisDeAmbiente): Ambiente {
  const problemas: ProblemaVariavel[] = [];

  let supabaseUrl = "";
  const urlBruta = limparValorColado(env.SUPABASE_URL ?? "");
  if (!urlBruta) {
    problemas.push({ nome: "SUPABASE_URL", tipo: "ausente", motivo: "Falta o endereço do projeto no Supabase." });
  } else {
    const lida = lerUrl(urlBruta);
    if ("motivo" in lida) problemas.push({ nome: "SUPABASE_URL", tipo: "invalida", motivo: lida.motivo });
    else supabaseUrl = lida.url;
  }

  const supabaseChave = limparValorColado(env.SUPABASE_SERVICE_ROLE_KEY ?? "");
  if (!supabaseChave) {
    problemas.push({ nome: "SUPABASE_SERVICE_ROLE_KEY", tipo: "ausente", motivo: "Falta a chave de servidor do Supabase." });
  } else {
    const chave = classificarChaveSupabase(supabaseChave);
    if (!chave.ok) problemas.push({ nome: "SUPABASE_SERVICE_ROLE_KEY", tipo: "invalida", motivo: chave.motivo });
  }

  let senha: SenhaConfigurada | null = null;
  const hashBruto = limparValorColado(env.ESCRITORIO_SENHA_HASH ?? "");
  if (!hashBruto) {
    problemas.push({ nome: "ESCRITORIO_SENHA_HASH", tipo: "ausente", motivo: "A senha de entrada ainda não foi definida." });
  } else {
    const hash = lerHashSenha(hashBruto);
    if (!hash) {
      problemas.push({
        nome: "ESCRITORIO_SENHA_HASH",
        tipo: "invalida",
        motivo: "O valor não está no formato gerado pela tela de primeira configuração.",
      });
    } else {
      senha = { texto: hashBruto, hash };
    }
  }

  if (problemas.length > 0 || !senha) return { ok: false, problemas, senha };
  return { ok: true, supabaseUrl, supabaseChave, senha };
}
