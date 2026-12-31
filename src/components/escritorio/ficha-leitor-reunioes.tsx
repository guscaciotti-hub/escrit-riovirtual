"use client";

import { IconX } from "@tabler/icons-react";
import { LEITOR_DE_REUNIOES, type LeitorDeReunioes } from "@/lib/leitor-reunioes";

const NOME_DO_ESTADO = { verde: "rodou hoje", aguardando: "aguardando", vermelho: "Tactiq sem acesso" } as const;
const NOME_DA_COR = { verde: "Verde", amarelo: "Amarelo", vermelho: "Vermelho" } as const;

/** A ficha do Leitor de Reuniões: as reuniões lidas, as pendências abertas e as não identificadas. */
export function FichaDoLeitorDeReunioes({ l, aoFechar }: { l?: LeitorDeReunioes; aoFechar: () => void }) {
  const estado = l?.estado ?? "aguardando";
  return (
    <div className="painel-boneco" data-painel-reservado={LEITOR_DE_REUNIOES} data-ficha-reunioes>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Clientes e Retenção · zona dos líderes</p>
          <h2>{LEITOR_DE_REUNIOES}</h2>
          <p className="pb-sinal">{l?.rodadaEm ? `Última roda: ${l.rodadaEm}` : "Ainda não rodou."}</p>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <p>
        <span className={`pb-selo${estado === "verde" ? "" : " pb-em-espera"}`} data-estado-ficha-reunioes={estado}>
          {NOME_DO_ESTADO[estado]}
        </span>{" "}
        Função: ler as reuniões com os clientes (Tactiq) e anotar humor e pendências.
      </p>
      {estado === "vermelho" && (
        <p className="pd-aviso" role="alert">
          A última roda diz &quot;Tactiq sem acesso&quot;: o Leitor não conseguiu ler as reuniões.
        </p>
      )}
      {l?.rodadaResumo && <p className="pd-motivo" data-resumo-reunioes>{l.rodadaResumo}</p>}

      <h3 className="pd-titulo">Reuniões lidas ({l?.reunioes.length ?? 0})</h3>
      {l?.reunioes.length ? (
        <ul className="pf-lista" data-reunioes-lidas>
          {l.reunioes.map((r, i) => (
            <li key={`r-${i}`}>
              <span>
                <i className="pv-bolinha" data-cor={r.cor} aria-hidden="true" /> {r.cliente}
              </span>
              <strong>{NOME_DA_COR[r.cor]}</strong>
              <small>
                {r.quando}
                {r.motivo ? ` · ${r.motivo}` : ""}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-motivo">Nenhuma reunião lida nos últimos 30 dias.</p>
      )}

      <h3 className="pd-titulo">Pendências abertas ({l?.pendencias.length ?? 0})</h3>
      {l?.pendencias.length ? (
        <ul className="pf-lista" data-pendencias-reuniao>
          {l.pendencias.map((p, i) => (
            <li key={`p-${i}`}>
              <span>{p.tarefa}</span>
              <small>
                {p.cliente} · {p.prazo ? `prazo ${p.prazo}` : "sem prazo"}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-motivo">Nenhuma pendência de reunião.</p>
      )}

      <h3 className="pd-titulo">Não identificadas ({l?.naoIdentificadas.length ?? 0})</h3>
      {l?.naoIdentificadas.length ? (
        <ul className="pf-lista" data-nao-identificadas>
          {l.naoIdentificadas.map((n, i) => (
            <li key={`n-${i}`}>
              <span>{n.texto}</span>
              <small>{n.quando}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pd-motivo">Nenhuma reunião sem cliente identificado.</p>
      )}
    </div>
  );
}
