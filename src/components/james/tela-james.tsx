"use client";

import { useRef, useState, useTransition } from "react";
import { IconArrowDownRight, IconArrowUpRight, IconCopy, IconExternalLink, IconPlayerStopFilled, IconRefresh, IconVolume } from "@tabler/icons-react";
import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { useLeitura } from "@/components/comum/use-leitura";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { Moldura } from "@/components/moldura/moldura";
import { formatarDinheiro, formatarInteiro } from "@/lib/formato";
import { METRICAS, NOME_DA_PARTE, PARTES, type LeituraJames, type RetratoJames } from "@/lib/james";
import { salvarLinkDoJames } from "@/server/james-acoes";
import { paraFala } from "@/lib/fala";
import { useVozDoNavegador, vozesEmPortugues } from "./voz";

/** O que o James fala ao tocar em "Ouvir o James": como quem conversa, não como quem lê uma tabela. */
export function textoParaOuvir(r: RetratoJames, anterior?: RetratoJames | null): string {
  const partes: string[] = [];
  if (r.nota !== null) {
    const d = anterior?.nota != null ? r.nota - anterior.nota : null;
    const mudou = d === null || d === 0 ? (d === 0 ? " Igual ao último retrato." : "") : ` ${d > 0 ? "Subiu" : "Caiu"} ${Math.abs(d)} ${Math.abs(d) === 1 ? "ponto" : "pontos"} desde o último retrato.`;
    partes.push(`Gustavo, sua nota agora é ${r.nota} de 100.${mudou}`);
  }
  if (r.resumo) partes.push(r.resumo);
  if (r.previsao) partes.push(`Olhando para frente. ${r.previsao}`);
  if (r.pergunta) partes.push(`E a pergunta da semana. ${r.pergunta}`);
  return paraFala(partes.join(" "));
}

function Variacao({ agora, antes, unidade = "" }: { agora: number | null; antes: number | null | undefined; unidade?: string }) {
  if (agora === null || antes === null || antes === undefined) return null;
  const d = Math.round((agora - antes) * 10) / 10;
  if (d === 0) return <span className="jm-var" data-direcao="igual">= igual{unidade}</span>;
  const Seta = d > 0 ? IconArrowUpRight : IconArrowDownRight;
  return (
    <span className="jm-var" data-direcao={d > 0 ? "sobe" : "desce"}>
      <Seta size={16} aria-hidden="true" />
      {d > 0 ? "+" : "−"}
      {formatarInteiro(Math.abs(d))}
      {unidade}
    </span>
  );
}

/** A nota ao longo do tempo: uma linha safira, do retrato mais velho ao mais novo. */
function GraficoDaNota({ retratos, escolhido, aoEscolher }: { retratos: RetratoJames[]; escolhido: number; aoEscolher: (id: number) => void }) {
  const pontos = [...retratos].reverse().filter((r) => r.nota !== null);
  if (pontos.length < 2) return <p className="jm-vazio">O gráfico aparece a partir do segundo retrato.</p>;
  const L = 640;
  const A = 180;
  const m = { e: 34, d: 14, c: 14, b: 26 };
  const x = (i: number) => m.e + (i * (L - m.e - m.d)) / (pontos.length - 1);
  const y = (n: number) => m.c + ((100 - n) * (A - m.c - m.b)) / 100;
  const linha = pontos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.nota!).toFixed(1)}`).join(" ");
  return (
    <svg className="jm-grafico" viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Nota ao longo do tempo: ${pontos.map((p) => `${p.dia}, ${p.nota}`).join("; ")}`}>
      {[0, 50, 100].map((n) => (
        <g key={n}>
          <line x1={m.e} x2={L - m.d} y1={y(n)} y2={y(n)} className="jm-grade" />
          <text x={m.e - 8} y={y(n) + 4} textAnchor="end" className="jm-eixo">
            {n}
          </text>
        </g>
      ))}
      <path d={`${linha} L${x(pontos.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} className="jm-area" />
      <path d={linha} className="jm-linha" />
      {pontos.map((p, i) => (
        <g key={p.id} className="jm-ponto" data-escolhido={p.id === escolhido || undefined} onClick={() => aoEscolher(p.id)}>
          <circle cx={x(i)} cy={y(p.nota!)} r={p.id === escolhido ? 6 : 4} />
          <circle cx={x(i)} cy={y(p.nota!)} r={14} className="jm-alvo" />
          {(i === 0 || i === pontos.length - 1 || p.id === escolhido) && (
            <text x={x(i)} y={A - 8} textAnchor={i === 0 ? "start" : i === pontos.length - 1 ? "end" : "middle"} className="jm-eixo">
              {p.dia}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

type Voz = ReturnType<typeof useVozDoNavegador>;

/** Escolha da voz, guardada só neste aparelho: cada celular e computador tem as suas. */
function VozDoJames({ voz }: { voz: Voz }) {
  const [vozes, setVozes] = useState<{ uri: string; nome: string }[] | null>(null);
  const carregar = () => setVozes(vozesEmPortugues().map((v) => ({ uri: v.voiceURI, nome: `${v.name} (${v.lang})` })));
  return (
    <div className="jm-voz" onPointerEnter={carregar} onFocus={carregar}>
      <label>
        Voz do James neste aparelho
        <select value={voz.voz?.voiceURI ?? ""} onChange={(e) => voz.escolher(e.target.value)} onPointerDown={carregar}>
          {(vozes ?? (voz.voz ? [{ uri: voz.voz.voiceURI, nome: `${voz.voz.name} (${voz.voz.lang})` }] : [])).map((v) => (
            <option key={v.uri} value={v.uri}>
              {v.nome}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="jm-copiar" onClick={() => voz.falar("Olá, Gustavo. Eu sou o James. Esta é a minha voz.")}>
        <IconVolume size={16} aria-hidden="true" /> Testar voz
      </button>
      <p className="jm-dica">No iPhone, vozes melhores (as “aprimoradas”) se baixam em Ajustes → Acessibilidade → Conteúdo Falado → Vozes → Português (Brasil). Depois de baixar, recarregue esta página e escolha aqui.</p>
    </div>
  );
}

function ConfigurarJames({ instrucoes, link, voz }: { instrucoes: string; link: string | null; voz: Voz }) {
  const [copiado, setCopiado] = useState(false);
  const [valor, setValor] = useState(link ?? "");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [gravando, iniciar] = useTransition();
  return (
    <details className="jm-cartao jm-config">
      <summary>Configurar James</summary>
      <form
        className="jm-link-form"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await salvarLinkDoJames(valor);
            setAviso(r.ok ? { ok: true, texto: "Link guardado." } : { ok: false, texto: r.erro });
          });
        }}
      >
        <label>
          Link do projeto James no Claude
          <input type="url" inputMode="url" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="https://claude.ai/project/..." required />
        </label>
        <button type="submit" disabled={gravando || !valor.trim()}>
          {gravando ? "Guardando…" : "Guardar link"}
        </button>
        {aviso && (
          <span role="status" className={aviso.ok ? "jm-ok" : "jm-erro"}>
            {aviso.texto}
          </span>
        )}
      </form>
      <VozDoJames voz={voz} />
      <p className="jm-dica">Cole as instruções abaixo no projeto James no Claude (Instruções do projeto).</p>
      <button
        type="button"
        className="jm-copiar"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(instrucoes);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2500);
          } catch {
            setCopiado(false);
          }
        }}
      >
        <IconCopy size={16} aria-hidden="true" /> {copiado ? "Copiado" : "Copiar instruções"}
      </button>
      <pre className="jm-instrucoes" tabIndex={0}>
        {instrucoes}
      </pre>
    </details>
  );
}

/** O pedido que o botão "Nova leitura" copia, para colar na conversa do James no Claude. */
export const PEDIDO_DE_LEITURA =
  "James, faça uma nova leitura agora: leia o banco, dê a nota de 0 a 100 com as 5 partes, compare com o último retrato, atualize os bonecos e grave o retrato novo em cerebro_james_retratos.";

/**
 * "Nova leitura": o James roda no projeto dele no Claude (sem API paga), então
 * o site copia o pedido e abre a conversa; lá é só colar e enviar.
 */
function NovaLeitura({ link }: { link: string }) {
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <>
      <a
        className="jm-botao jm-nova-leitura"
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        data-nova-leitura
        onClick={() => {
          void navigator.clipboard
            ?.writeText(PEDIDO_DE_LEITURA)
            .then(() => setAviso("Pedido copiado. Na conversa do James que abriu, cole (Ctrl+V) e envie. Quando ele terminar, toque em Atualizar aqui."))
            .catch(() => setAviso(`Na conversa do James que abriu, envie: “${PEDIDO_DE_LEITURA}” Quando ele terminar, toque em Atualizar aqui.`));
        }}
      >
        <IconRefresh size={16} aria-hidden="true" /> Nova leitura
      </a>
      {aviso && (
        <p className="jm-aviso-leitura" role="status" data-aviso-leitura>
          {aviso}
        </p>
      )}
    </>
  );
}

/** Página James: a nota do negócio, a comparação com o retrato anterior, as promessas e a voz. */
export function TelaJames({ enviada }: { enviada: Promise<LeituraJames> }) {
  const { leitura, atualizando, atualizar } = useLeitura(enviada);
  const [escolhidoId, setEscolhidoId] = useState<number | null>(null);
  const [semVideo, setSemVideo] = useState(false);
  const brilho = useRef<HTMLDivElement>(null);
  const pulsar = () =>
    brilho.current?.animate(
      [
        { opacity: 1, transform: "scale(1.04)" },
        { opacity: 0.45, transform: "scale(1)" },
      ],
      { duration: 380, easing: "ease-out" },
    );
  const voz = useVozDoNavegador(pulsar);

  if (leitura === null) return <EsperaDaLeitura secao="james" />;
  if (!leitura.ok) return <TelaDeFalha secao="james" falha={leitura.falha} atualizando={atualizando} aoTentar={atualizar} />;

  const { retratos, promessas, link } = leitura;
  const i = Math.max(0, retratos.findIndex((r) => r.id === escolhidoId));
  const atual = retratos[i];
  const anterior = retratos[i + 1];
  const falarCom = link ? (
    <a className="jm-botao jm-falar" href={link} target="_blank" rel="noopener noreferrer">
      Falar com o James <IconExternalLink size={16} aria-hidden="true" />
    </a>
  ) : (
    <span className="jm-sem-link">Cole o link do projeto James em “Configurar James”, abaixo.</span>
  );

  return (
    <Moldura secao="james" leitura={{ hora: leitura.lidoEmHora, esperando: atualizando, aoAtualizar: atualizar }}>
      <main className="james">
        <section className="jm-palco" aria-label="James">
          {semVideo ? (
            <div className="jm-sem-video" data-sem-video aria-hidden="true">
              <span className="jm-monograma">J</span>
              <small>O vídeo do James ainda não está no bucket escritorio-arte (arquivo james.mp4).</small>
            </div>
          ) : (
            <video className="jm-video" src="/arte/james.mp4" autoPlay loop muted playsInline preload="auto" aria-hidden="true" onError={() => setSemVideo(true)} ref={(v) => void (v?.error && queueMicrotask(() => setSemVideo(true)))} />
          )}
          <div ref={brilho} className="jm-brilho" data-falando={voz.falando || undefined} aria-hidden="true" />
          <div className="jm-sobre">
            <p className="jm-rotulo">Inteligência geral</p>
            <h1>James</h1>
            {atual && atual.nota !== null ? (
              <div className="jm-nota" data-nota={atual.nota}>
                <strong>{formatarInteiro(atual.nota)}</strong>
                <span>/100</span>
                <Variacao agora={atual.nota} antes={anterior?.nota} />
              </div>
            ) : (
              <p className="jm-primeiro">O James ainda não fez o primeiro diagnóstico</p>
            )}
            {atual && <p className="jm-quando">Retrato de {atual.quando}</p>}
            <div className="jm-acoes">
              {link && <NovaLeitura link={link} />}
              {falarCom}
              {voz.disponivel && atual && textoParaOuvir(atual) && (
                <button type="button" className="jm-botao jm-ouvir" onClick={() => (voz.falando ? voz.parar() : voz.falar(textoParaOuvir(atual, anterior)))} aria-pressed={voz.falando}>
                  {voz.falando ? <IconPlayerStopFilled size={16} aria-hidden="true" /> : <IconVolume size={16} aria-hidden="true" />}
                  {voz.falando ? "Parar" : "Ouvir o James"}
                </button>
              )}
            </div>
            {voz.erro && (
              <p className="jm-erro-voz" role="alert">
                {voz.erro}
              </p>
            )}
          </div>
        </section>

        {!leitura.tabelasProntas && <p className="jm-aviso">As tabelas do James ainda não existem no banco. A tela fica vazia até elas serem criadas.</p>}

        {(atual || promessas.length > 0) && (
          <details className="jm-painel">
            <summary>Abrir painel</summary>
        {atual && (
          <div className="jm-grade-cartoes">
            <section className="jm-cartao jm-partes" aria-label="As 5 partes da nota">
              <h2>As 5 partes</h2>
              {anterior && (
                <p className="jm-legenda">
                  <i data-serie="atual" /> este retrato <i data-serie="anterior" /> retrato anterior ({anterior.dia})
                </p>
              )}
              <ul>
                {PARTES.map((p) => {
                  const v = atual.partes[p];
                  const a = anterior?.partes[p];
                  return (
                    <li key={p} data-parte={p}>
                      <span className="jm-parte-nome">{NOME_DA_PARTE[p]}</span>
                      <span className="jm-barras">
                        <span className="jm-barra" data-serie="atual" style={{ width: `${((v ?? 0) / 20) * 100}%` }} />
                        {a !== undefined && <span className="jm-barra" data-serie="anterior" style={{ width: `${((a ?? 0) / 20) * 100}%` }} />}
                      </span>
                      <span className="jm-parte-valor">
                        {v === null ? "—" : formatarInteiro(v)}
                        <small>/20</small>
                        <Variacao agora={v} antes={a} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="jm-cartao jm-evolucao" aria-label="Nota ao longo do tempo">
              <h2>Nota ao longo do tempo</h2>
              <GraficoDaNota retratos={retratos} escolhido={atual.id} aoEscolher={setEscolhidoId} />
            </section>

            <section className="jm-cartao jm-texto" aria-label="Diagnóstico">
              <h2>Resumo</h2>
              <p>{atual.resumo ?? "Sem resumo neste retrato."}</p>
              <h2>Previsão</h2>
              <p>{atual.previsao ?? "Sem previsão neste retrato."}</p>
              <h2>Pergunta da semana</h2>
              <p className="jm-pergunta">{atual.pergunta ?? "Sem pergunta neste retrato."}</p>
              {atual.pergunta && <p className="jm-resposta">{atual.resposta ? `Sua resposta: ${atual.resposta}` : "Ainda sem resposta."}</p>}
            </section>

            <section className="jm-cartao jm-promessas" aria-label="Promessas abertas">
              <h2>Promessas abertas</h2>
              {promessas.length === 0 ? (
                <p className="jm-vazio">Nenhuma promessa aberta.</p>
              ) : (
                <ul>
                  {promessas.map((p) => (
                    <li key={p.id} data-vencida={p.vencida || undefined}>
                      <span>{p.texto}</span>
                      <small>{p.prazo ? (p.vencida ? `venceu em ${p.prazo}` : `até ${p.prazo}`) : "sem prazo"}</small>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {Object.keys(atual.metricas).length > 0 && (
              <section className="jm-cartao jm-metricas" aria-label="Números do retrato">
                <h2>Números deste retrato</h2>
                <dl>
                  {METRICAS.filter(([k]) => atual.metricas[k] !== undefined).map(([k, nome, tipo]) => (
                    <div key={k}>
                      <dt>{nome}</dt>
                      <dd>
                        {tipo === "dinheiro" ? formatarDinheiro(atual.metricas[k]!) : formatarInteiro(atual.metricas[k]!)}
                        <Variacao agora={atual.metricas[k]!} antes={anterior?.metricas[k]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <section className="jm-cartao jm-historico" aria-label="Histórico de retratos">
              <h2>Histórico</h2>
              <ul>
                {retratos.map((r) => (
                  <li key={r.id}>
                    <button type="button" aria-pressed={r.id === atual.id} onClick={() => setEscolhidoId(r.id)}>
                      <span>{r.quando}</span>
                      <strong>{r.nota === null ? "—" : formatarInteiro(r.nota)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {!atual && promessas.length > 0 && (
          <section className="jm-cartao jm-promessas" aria-label="Promessas abertas">
            <h2>Promessas abertas</h2>
            <ul>
              {promessas.map((p) => (
                <li key={p.id} data-vencida={p.vencida || undefined}>
                  <span>{p.texto}</span>
                  <small>{p.prazo ? `até ${p.prazo}` : "sem prazo"}</small>
                </li>
              ))}
            </ul>
          </section>
        )}

          </details>
        )}

        <ConfigurarJames instrucoes={leitura.instrucoes} link={link} voz={voz} />
      </main>
    </Moldura>
  );
}
