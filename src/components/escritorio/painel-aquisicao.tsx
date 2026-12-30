"use client";

import { useState } from "react";
import { IconArrowDownRight, IconArrowUpRight, IconMinus, IconX } from "@tabler/icons-react";
import { META_DE_RESPOSTA_DA_SALA, PERIODOS_DA_SALA, type NumerosDaSala, type PainelDaAquisicao, type PeriodoDaSala } from "@/lib/escritorio";

const inteiro = (v: number) => v.toLocaleString("pt-BR");
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const taxa = (parte: number, base: number) => (base ? parte / base : null);
const pct = (t: number | null) => (t === null ? "—" : `${Math.round(t * 100)}%`);

/** Seta de comparação com o período anterior: sobe, desce ou fica igual. */
function Variacao({ agora, antes, rotulo }: { agora: number | null; antes: number | null; rotulo: string }) {
  if (agora === null || antes === null) return <small className="pa-variacao" data-variacao="sem">sem base vs {rotulo}</small>;
  const lado = agora > antes ? "subiu" : agora < antes ? "caiu" : "igual";
  const Icone = lado === "subiu" ? IconArrowUpRight : lado === "caiu" ? IconArrowDownRight : IconMinus;
  return (
    <small className="pa-variacao" data-variacao={lado}>
      <Icone size={14} aria-hidden="true" />
      <span>
        {lado === "subiu" ? "subiu" : lado === "caiu" ? "caiu" : "igual"} vs {rotulo}
      </span>
    </small>
  );
}

/**
 * O painel da sala Aquisição: o núcleo inteiro (todos os bonecos da sala),
 * por período, com a comparação com o período anterior, o funil, a meta de
 * resposta e uma linha por agente (tocar abre o painel dele).
 */
export function PainelDaAquisicao({ painel, lidoEmHora, aoFechar, aoAbrir, aoGerenciar, metasDoDia = null }: { painel: PainelDaAquisicao | null; lidoEmHora: string; aoFechar: () => void; aoAbrir: (id: number) => void; aoGerenciar: () => void; metasDoDia?: { batidas: number; total: number } | null }) {
  const [periodo, setPeriodo] = useState<PeriodoDaSala>("hoje");
  const info = PERIODOS_DA_SALA.find((p) => p.id === periodo)!;
  const cabecalho = (
    <div className="pb-topo">
      <div>
        <p className="pb-rotulo">Sala Aquisição</p>
        <h2>Painel da sala</h2>
        <p className="pb-sinal">Núcleo de aquisição · lido às {lidoEmHora} · atualiza a cada minuto</p>
        {metasDoDia && (
          <p className="pa-metas-dia" data-metas-dia-painel>
            Hoje: {metasDoDia.batidas} de {metasDoDia.total} agentes bateram a meta
          </p>
        )}
      </div>
      <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
        <IconX size={18} aria-hidden="true" />
      </button>
    </div>
  );
  if (!painel)
    return (
      <div className="painel-aquisicao" data-painel-aquisicao>
        {cabecalho}
        <p className="pb-vazio">Os registros não puderam ser lidos agora. Toque em Atualizar no topo.</p>
      </div>
    );
  const { atual, anterior } = painel.periodos[periodo];
  const taxaAgora = taxa(atual.respostas, atual.envios);
  const taxaAntes = taxa(anterior.respostas, anterior.envios);
  const cartoes: { id: string; nome: string; valor: string; agora: number | null; antes: number | null }[] = [
    { id: "envios", nome: "Envios", valor: inteiro(atual.envios), agora: atual.envios, antes: anterior.envios },
    { id: "respostas", nome: "Respostas", valor: inteiro(atual.respostas), agora: atual.respostas, antes: anterior.respostas },
    { id: "taxa", nome: "Taxa de resposta", valor: pct(taxaAgora), agora: taxaAgora, antes: taxaAntes },
    { id: "calls", nome: "Calls", valor: inteiro(atual.calls), agora: atual.calls, antes: anterior.calls },
    { id: "fechadas", nome: "Fechadas", valor: inteiro(atual.fechadas), agora: atual.fechadas, antes: anterior.fechadas },
    { id: "reais", nome: "R$ fechado/mês", valor: reais(atual.reais), agora: atual.reais, antes: anterior.reais },
  ];
  // "Qualificadas" (leads qualificados do Google Ads) só entra no funil quando houver alguma no período
  const comQualificadas = atual.qualificadas > 0;
  const etapas: { nome: string; valor: number; de?: number }[] = [
    { nome: "Envios", valor: atual.envios },
    { nome: "Respostas", valor: atual.respostas, de: atual.envios },
    ...(comQualificadas ? [{ nome: "Qualificadas", valor: atual.qualificadas, de: atual.respostas }] : []),
    { nome: "Calls", valor: atual.calls, de: comQualificadas ? atual.qualificadas : atual.respostas },
    { nome: "Fechadas", valor: atual.fechadas, de: atual.calls },
  ];
  const topo = Math.max(1, atual.envios, atual.respostas, atual.qualificadas, atual.calls, atual.fechadas);
  const naMeta = taxaAgora !== null && taxaAgora >= META_DE_RESPOSTA_DA_SALA;
  // a barra vai até 2× a meta, para a marca dos 10% ficar no meio
  const escala = META_DE_RESPOSTA_DA_SALA * 2;
  const linhas = painel.agentes.map((a) => ({ a, n: a.periodos[periodo] as NumerosDaSala }));

  return (
    <div className="painel-aquisicao" data-painel-aquisicao>
      {cabecalho}

      <div className="pa-abas" role="tablist" aria-label="Período">
        {PERIODOS_DA_SALA.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={periodo === p.id} data-periodo={p.id} onClick={() => setPeriodo(p.id)}>
            {p.nome}
          </button>
        ))}
      </div>

      <div className="pa-cartoes" role="tabpanel" aria-label={info.nome}>
        {cartoes.map((c) => (
          <div key={c.id} className="pa-cartao" data-cartao={c.id}>
            <span className="pa-cartao-nome">{c.nome}</span>
            <strong className="pa-cartao-valor">{c.valor}</strong>
            <Variacao agora={c.agora} antes={c.antes} rotulo={info.anterior} />
          </div>
        ))}
      </div>

      <section className="pa-meta" data-meta-resposta={naMeta ? "batida" : "abaixo"} aria-label="Meta de resposta">
        <p>
          <span>Meta de resposta · 10%</span>
          <strong>{pct(taxaAgora)}</strong>
        </p>
        <div className="pa-meta-barra" role="meter" aria-valuemin={0} aria-valuemax={escala * 100} aria-valuenow={Math.round((taxaAgora ?? 0) * 100)} aria-label="Taxa de resposta do período">
          <span className="pa-meta-taxa" style={{ width: `${Math.min(100, ((taxaAgora ?? 0) / escala) * 100)}%` }} />
          <i className="pa-meta-marca" style={{ left: "50%" }} aria-hidden="true" />
        </div>
        <small>{taxaAgora === null ? "Sem envios no período." : naMeta ? "Acima da meta." : `Faltam ${Math.max(0, Math.ceil(atual.envios * META_DE_RESPOSTA_DA_SALA) - atual.respostas)} respostas para os 10%.`}</small>
      </section>

      <section className="pa-funil" aria-label="Funil do período">
        <h3>Funil</h3>
        <ol>
          {etapas.map((e) => (
            <li key={e.nome} data-etapa={e.nome}>
              <span className="pa-funil-nome">{e.nome}</span>
              <span className="pa-funil-barra">
                <span style={{ width: `${(e.valor / topo) * 100}%` }} />
              </span>
              <strong>{inteiro(e.valor)}</strong>
              <small data-conversao={e.de === undefined ? undefined : pct(taxa(e.valor, e.de))}>{e.de === undefined ? "" : pct(taxa(e.valor, e.de))}</small>
            </li>
          ))}
        </ol>
        <p className="pa-nota">A porcentagem é a conversão da etapa anterior para esta. Respostas incluem os leads do Google Ads. Seguimento (mensagens e PDFs): {inteiro(atual.seguimento)} · PDFs: {inteiro(atual.pdfs)} · Perdidas: {inteiro(atual.perdidas)}.</p>
      </section>

      <section className="pa-agentes" aria-label="Por agente">
        <h3>Por agente</h3>
        <div className="pa-tabela">
          <table>
            <thead>
              <tr>
                <th scope="col">Agente</th>
                <th scope="col" title="Envios">Env.</th>
                <th scope="col" title="PDFs enviados">PDFs</th>
                <th scope="col" title="Respostas">Resp.</th>
                <th scope="col">Taxa</th>
                <th scope="col">Calls</th>
                <th scope="col" title="Fechadas">Fech.</th>
                <th scope="col">R$/mês</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ a, n }) => (
                <tr key={a.chave} data-agente={a.chave} onClick={() => aoAbrir(a.id)}>
                  <th scope="row">
                    <button type="button" onClick={(e) => (e.stopPropagation(), aoAbrir(a.id))} title={a.ultimoHoje ? `Registrou hoje, último às ${a.ultimoHoje}. Abrir o painel` : "Sem registro hoje. Abrir o painel"}>
                      <i className="pa-status" data-status={a.ultimoHoje ? "hoje" : "sem"} aria-label={a.ultimoHoje ? "registrou hoje" : "sem registro hoje"} />
                      <span>
                        {a.nome}
                        {a.plataforma !== undefined && (
                          <small className="pa-caixa" data-caixa-agente={a.chave}>
                            Caixa: {a.ultimaCaixa ?? "sem checagem"}
                          </small>
                        )}
                      </span>
                    </button>
                  </th>
                  <td>{inteiro(n.envios)}</td>
                  <td>{inteiro(n.pdfs)}</td>
                  <td>{inteiro(n.respostas)}</td>
                  <td>{pct(taxa(n.respostas, n.envios))}</td>
                  <td>{inteiro(n.calls)}</td>
                  <td>{inteiro(n.fechadas)}</td>
                  <td>{reais(n.reais)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="pa-nota">
          <i className="pa-status" data-status="hoje" aria-hidden="true" /> registrou hoje <i className="pa-status" data-status="sem" aria-hidden="true" /> sem registro hoje. Toque numa linha para abrir o painel do agente.
        </p>
      </section>

      <button type="button" className="pb-voltar" onClick={aoGerenciar}>
        Gerenciar a sala (quem senta nela)
      </button>
    </div>
  );
}
