"use client";

import { IconX } from "@tabler/icons-react";
import type { VisaoDaDirecao } from "@/lib/visao-direcao";

const NOME_DA_COR = { verde: "Verde", amarelo: "Amarelo", vermelho: "Vermelho" } as const;

/** O detalhe da Visão da Direção: a frase do humor, cada área com o motivo, o Insight, o Alerta e a data. */
export function PainelDaVisao({ v, aoFechar }: { v: VisaoDaDirecao; aoFechar: () => void }) {
  return (
    <div className="painel-boneco painel-visao" data-painel-visao>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Sala Direção</p>
          <h2>Visão da Direção</h2>
          <p className="pb-sinal" data-visao-data>
            Visão de {v.data}
            {v.desatualizada && <span className="pv-desatualizada" data-visao-desatualizada> · visão desatualizada</span>}
          </p>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="pv-humor" data-visao-humor={v.humor ?? "sem"}>
        <i className="pv-bolinha" data-cor={v.humor ?? "sem"} aria-hidden="true" />
        <strong>Humor {v.humor ? NOME_DA_COR[v.humor].toLowerCase() : "sem cor"}</strong>
        {v.frase ? <span> — {v.frase}</span> : null}
      </p>
      <ul className="pv-areas" data-visao-areas>
        {v.areas.map((a) => (
          <li key={a.area} data-area={a.area} data-cor={a.cor ?? "sem"}>
            <i className="pv-bolinha" data-cor={a.cor ?? "sem"} aria-hidden="true" />
            <div>
              <strong>{a.area}</strong> <small>{a.cor ? NOME_DA_COR[a.cor] : "sem cor"}</small>
              <p>{a.motivo || "sem motivo na visão"}</p>
            </div>
          </li>
        ))}
      </ul>
      <h3 className="pd-titulo">Insight</h3>
      <p data-visao-insight>{v.insight ?? "—"}</p>
      <h3 className="pd-titulo">Alerta</h3>
      <p className={v.alerta ? "pv-alerta" : undefined} data-visao-alerta>
        {v.alerta ?? "—"}
      </p>
    </div>
  );
}
