import { lerStatusDaConexao } from "@/lib/status-whatsapp";
import { lerAmbiente } from "@/server/ambiente";
import { exigirSessao } from "@/server/sessao";

/**
 * A bolinha de status do Leitor de WhatsApp, pedida pela tela a cada 1 minuto.
 * Só leitura (whatsapp_status), só com sessão: a portaria barra quem não entrou
 * e a sessão é conferida de novo aqui. A chave do banco fica no servidor.
 */
export async function GET(): Promise<Response> {
  await exigirSessao();
  const amb = lerAmbiente();
  const status = amb.ok ? await lerStatusDaConexao({ url: amb.supabaseUrl, chave: amb.supabaseChave }, new Date()) : null;
  return Response.json({ status }, { headers: { "cache-control": "no-store" } });
}
