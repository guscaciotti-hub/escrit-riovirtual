"use client";

import { IconX } from "@tabler/icons-react";
import type { FinanceiroDoMes } from "@/lib/financeiro";
import { formatarDinheiro } from "@/lib/formato";

const NOME_DA_COR = { verde: "Verde", amarelo: "Amarela", vermelho: "Vermelha" } as const;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "2026-12-20" → "20/12" */
const diaMes = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

/** O detalhe da placa de saúde financeira: faturas a receber, vencidas, despesas do mês e o resultado previsto. */
export function PainelFinanceiro({ f, lidoEmHora, aoFechar }: { f: FinanceiroDoMes & { mrr: number | null }; lidoEmHora: string; aoFechar: () => void }) {
  const nomeDoMes = MESES[Number(f.mes.slice(5, 7)) - 1] ?? f.mes;
  return (
    <div className="painel-boneco painel-financeiro" data-painel-financeiro>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Sala Financeiro</p>
          <h2>Saúde financeira de {nomeDoMes}</h2>
          <p className="pb-sinal">Mês aberto no painel (mês de referência) · lido às {lidoEmHora}</p>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="pf-saude" data-saude-financeira={f.cor}>
        <i className="bolinha-financeira" data-cor={f.cor} aria-hidden="true" /> {NOME_DA_COR[f.cor]}: {f.motivo}.
      </p>
      {f.avisos.map((a) => (
        <p key={a} className="pd-aviso" role="alert">
          {a}
        </p>
      ))}
      <dl className="pd-leitor-numeros pf-numeros">
        <div><dt>MRR ativo</dt><dd>{f.mrr === null ? "—" : formatarDinheiro(f.mrr)}</dd></div>
        <div><dt>Recebido no mês</dt><dd>{formatarDinheiro(f.recebido)}</dd></div>
        <div><dt>Enviadas a receber</dt><dd>{formatarDinheiro(f.aReceber)}</dd></div>
        <div><dt>A enviar</dt><dd>{formatarDinheiro(f.aEnviar)}</dd></div>
        <div><dt>Total do mês</dt><dd>{formatarDinheiro(f.total)}</dd></div>
        <div><dt>Despesas pagas / previstas</dt><dd>{formatarDinheiro(f.despesasPagas)} de {formatarDinheiro(f.despesasPrevistas)}</dd></div>
      </dl>
      <p className="pf-resultado" data-resultado-previsto data-negativo={f.resultado < 0 || undefined}>
        Resultado previsto do mês: <strong>{formatarDinheiro(f.resultado)}</strong>
        <small> = recebido + enviadas + a enviar − despesas previstas de {nomeDoMes}</small>
      </p>
      {f.fechadoAnterior && (
        <p className="pd-motivo" data-fechado-anterior>
          {MESES[Number(f.fechadoAnterior.mes.slice(5, 7)) - 1]?.replace(/^./, (c) => c.toUpperCase())} fechado: {formatarDinheiro(f.fechadoAnterior.total)}
        </p>
      )}

      {f.vencidas.length > 0 && (
        <>
          <h3 className="pd-titulo pf-vencidas-titulo">Vencidas ({f.vencidas.length})</h3>
          <ul className="pf-lista pf-vencidas" data-faturas-vencidas>
            {f.vencidas.map((v, i) => (
              <li key={`v-${i}`}>
                <span>{v.cliente}</span>
                <strong>{formatarDinheiro(v.valor)}</strong>
                <small>venceu {diaMes(v.vencimento)}{v.enviadaEm ? ` · enviada ${diaMes(v.enviadaEm)}` : " · não enviada"}</small>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="pd-titulo">Faturas a receber ({f.faturasAReceber.length})</h3>
      {f.faturasAReceber.length ? (
        <ul className="pf-lista" data-faturas-a-receber>
          {f.faturasAReceber.map((v, i) => (
            <li key={`r-${i}`} data-vencida={v.vencida || undefined}>
              <span>{v.cliente}</span>
              <strong>{formatarDinheiro(v.valor)}</strong>
              <small>vence {diaMes(v.vencimento)} · enviada {diaMes(v.enviadaEm)}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-motivo">Nenhuma fatura enviada a receber.</p>
      )}

      <h3 className="pd-titulo">A enviar ({f.faturasAEnviar.length})</h3>
      {f.faturasAEnviar.length ? (
        <ul className="pf-lista" data-faturas-a-enviar>
          {f.faturasAEnviar.map((v, i) => (
            <li key={`e-${i}`} data-vencida={v.vencida || undefined}>
              <span>{v.cliente}</span>
              <strong>{formatarDinheiro(v.valor)}</strong>
              <small>vence {diaMes(v.vencimento)} · ainda não enviada</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-motivo">Nenhuma fatura a enviar.</p>
      )}

      <h3 className="pd-titulo">Despesas do mês ({f.despesas.length})</h3>
      {f.despesas.length ? (
        <ul className="pf-lista" data-despesas-do-mes>
          {f.despesas.map((d, i) => (
            <li key={`d-${i}`} data-paga={d.paga || undefined}>
              <span>{d.nome}</span>
              <strong>{formatarDinheiro(d.valor)}</strong>
              <small>{d.paga ? "paga" : "a pagar"} · vence {diaMes(d.vencimento)}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-motivo">Nenhuma despesa prevista no mês.</p>
      )}
    </div>
  );
}
