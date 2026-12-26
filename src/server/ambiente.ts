import "server-only";
import { interpretarAmbiente, type Ambiente } from "@/lib/ambiente";

/**
 * Único ponto, junto com o proxy, que lê as variáveis de ambiente.
 * Lê a cada chamada: nada fica guardado entre um pedido e outro.
 */
export function lerAmbiente(): Ambiente {
  return interpretarAmbiente({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    ESCRITORIO_SENHA_HASH: process.env.ESCRITORIO_SENHA_HASH,
  });
}
