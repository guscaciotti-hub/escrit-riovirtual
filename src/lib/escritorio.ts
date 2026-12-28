/** Leitura do escritório em pixel art: as salas e há quantos dias cada uma está sem registro. Só leitura. */
import { lerDataDoBanco } from "./formato.ts";
import { lerLinhas, type AcessoBanco } from "./postgrest.ts";
import { listarSalas } from "./salas.ts";
import type { FalhaGeral, SalaNaLista } from "./tipos.ts";

/** ok: registro nos últimos 7 dias; atencao: 7 a 13 dias sem registro; parado: 14 dias ou mais. */
export type Sinal = "ok" | "atencao" | "parado";

export interface SalaNoEscritorio extends SalaNaLista {
  /** Dias desde o último registro da sala (ou desde que a sala foi criada, se nunca teve registro). null: não deu para saber. */
  diasParado: number | null;
  sinal: Sinal | null;
}

export type LeituraEscritorio = { ok: true; salas: SalaNoEscritorio[]; lidoEmHora: string } | { ok: false; falha: FalhaGeral };

const DIA = 24 * 60 * 60 * 1000;

export function sinalDosDias(dias: number | null): Sinal | null {
  if (dias === null) return null;
  return dias >= 14 ? "parado" : dias >= 7 ? "atencao" : "ok";
}

export async function lerEscritorio(acesso: AcessoBanco, agora: Date): Promise<LeituraEscritorio> {
  const [lista, criadas, registros] = await Promise.all([
    listarSalas(acesso, agora),
    lerLinhas(acesso, "cerebro_salas", { select: "id,created_at", filtros: { arquivada: "is.false" }, order: "id.asc", limit: 200 }),
    lerLinhas(acesso, "cerebro_registros", { select: "sala_id,created_at", order: "created_at.desc", limit: 5000 }),
  ]);
  if (!lista.ok) return lista;
  // Sem as datas o escritório ainda abre: os bonecos aparecem sem o sinal.
  const ultimo = new Map<number, number>();
  const marcar = (id: unknown, data: unknown) => {
    const quando = lerDataDoBanco(data);
    if (typeof id === "number" && quando) ultimo.set(id, Math.max(ultimo.get(id) ?? 0, quando.getTime()));
  };
  const temDatas = criadas.ok && registros.ok;
  if (temDatas) {
    for (const linha of criadas.valor) marcar(linha.id, linha.created_at);
    for (const linha of registros.valor) marcar(linha.sala_id, linha.created_at);
  }
  const salas = lista.salas.map((sala) => {
    const desde = temDatas ? ultimo.get(sala.id) : undefined;
    const diasParado = desde === undefined ? null : Math.max(0, Math.floor((agora.getTime() - desde) / DIA));
    return { ...sala, diasParado, sinal: sinalDosDias(diasParado) };
  });
  return { ok: true, salas, lidoEmHora: lista.lidoEmHora };
}
