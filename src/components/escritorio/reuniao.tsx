"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { IconArrowLeft, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import type { Boneco } from "@/lib/escritorio";
import { dolar, falantes, TETO_USD, type Acao, type Reuniao } from "@/lib/reuniao";
import { abrirSalaDeReuniao, decidirReuniao, estimarReuniao, falarProximo, iniciarReuniao, seguirReuniao, type ResultadoDaReuniao, type SalaDeReuniao } from "@/server/reuniao-acoes";

const NOME_DA_ETAPA: Record<Reuniao["status"], string> = {
  rodada: "em andamento",
  pausa: "pausa",
  fechamento: "fechando",
  parecer: "esperando seu parecer",
  aprovada: "aprovada",
  descartada: "descartada",
};

const quando = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};

/** As falas, rodada por rodada, com as suas considerações entre elas. */
function Transcricao({ r }: { r: Reuniao }) {
  const t = r.transcricao;
  const rodadas = Math.max(t.rodada, ...t.falas.map((f) => f.rodada), 1);
  return (
    <div className="rn-transcricao">
      {Array.from({ length: rodadas }, (_, i) => i + 1).map((n) => {
        const falas = t.falas.filter((f) => f.rodada === n);
        const cons = t.consideracoes.filter((c) => c.depoisDaRodada === n);
        if (!falas.length && !cons.length && !(t.etapa === "rodada" && t.rodada === n)) return null;
        return (
          <section key={n} className="rn-rodada" data-rodada={n}>
            <h3>{n === 1 ? "Rodada 1 · pareceres" : `Rodada ${n} · réplica`}</h3>
            {falas.map((f) => (
              <article key={`${f.rodada}-${f.quem}`} className="rn-fala" data-fala={f.quem}>
                <strong>{f.nome}</strong>
                <p>{f.texto}</p>
              </article>
            ))}
            {cons.map((c, k) => (
              <article key={k} className="rn-fala rn-voce">
                <strong>Você</strong>
                <p>{c.texto}</p>
              </article>
            ))}
          </section>
        );
      })}
      {t.fechamento && (
        <section className="rn-rodada rn-fechamento">
          <h3>Fechamento · Direção</h3>
          <p>{t.fechamento.resumo}</p>
          <p>
            <strong>Conclusão proposta:</strong> {r.conclusao ?? t.fechamento.conclusao}
          </p>
          {t.fechamento.acoes.length > 0 && (
            <ul>
              {t.fechamento.acoes.map((a, k) => (
                <li key={k}>
                  <strong>{a.responsavel}</strong>: {a.texto}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {t.parecer && (
        <section className="rn-rodada">
          <h3>Seu parecer final</h3>
          <p>{t.parecer}</p>
        </section>
      )}
    </div>
  );
}

function Convocar({ bonecos, sala, aoIniciar }: { bonecos: Boneco[]; sala: SalaDeReuniao; aoIniciar: (r: Reuniao) => void }) {
  const direcao = bonecos.find((b) => b.sala === "Direção");
  const opcoes = bonecos.filter((b) => b.sala !== "CEO" && b.id !== direcao?.id);
  const [escolhidos, setEscolhidos] = useState<number[]>([]);
  const [pauta, setPauta] = useState("");
  const [estimativa, setEstimativa] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const pode = sala.temChave && sala.tabelaPronta && escolhidos.length > 0 && pauta.trim().length > 0;
  return (
    <form
      className="rn-convocar"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pode) return;
        iniciar(async () => {
          setErro(null);
          if (estimativa === null) {
            const est = await estimarReuniao(escolhidos, pauta);
            if (est.ok) setEstimativa(est.custo);
            else setErro(est.erro);
            return;
          }
          const r = await iniciarReuniao(escolhidos, pauta);
          if (r.ok) aoIniciar(r.reuniao);
          else setErro(r.erro);
        });
      }}
    >
      <h3>Convocar reunião</h3>
      <fieldset>
        <legend>Quem participa</legend>
        {direcao && (
          <label className="rn-fixo">
            <input type="checkbox" checked disabled /> {direcao.nome} <small>moderadora, sempre participa</small>
          </label>
        )}
        <div className="rn-opcoes">
          {opcoes.map((b) => (
            <label key={b.id}>
              <input type="checkbox" checked={escolhidos.includes(b.id)} onChange={(e) => (setEstimativa(null), setEscolhidos(e.target.checked ? [...escolhidos, b.id] : escolhidos.filter((i) => i !== b.id)))} />
              {b.nome} <small>{b.sala}</small>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="rn-campo">
        Pauta
        <textarea value={pauta} onChange={(e) => (setEstimativa(null), setPauta(e.target.value))} rows={3} maxLength={2000} placeholder="O que a reunião precisa decidir?" />
      </label>
      {estimativa !== null && (
        <p className="rn-custo" role="status" data-estimativa>
          Custo estimado: <strong>{dolar(estimativa)}</strong> para 2 rodadas e o fechamento ({escolhidos.length + 1} participantes). Teto por reunião: {dolar(TETO_USD)}.
        </p>
      )}
      {erro && (
        <p className="rn-erro" role="alert">
          {erro}
        </p>
      )}
      <button type="submit" className="botao" disabled={!pode || ocupado}>
        {ocupado ? "Um momento…" : estimativa === null ? "Ver custo estimado" : "Iniciar reunião"}
      </button>
    </form>
  );
}

function ParecerFinal({ r, aoDecidir }: { r: Reuniao; aoDecidir: (d: { acao: "aprovar" | "descartar"; conclusao: string; acoes: Acao[]; parecer: string }) => void }) {
  const f = r.transcricao.fechamento!;
  const [conclusao, setConclusao] = useState(f.conclusao);
  const [acoes, setAcoes] = useState<Acao[]>(f.acoes);
  const [parecer, setParecer] = useState("");
  const nomes = [...falantes(r.participantes).map((p) => p.nome), ...r.participantes.filter((p) => p.moderadora).map((p) => p.nome)];
  return (
    <div className="rn-parecer">
      <h3>Seu parecer final</h3>
      <label className="rn-campo">
        Conclusão (pode editar)
        <textarea value={conclusao} onChange={(e) => setConclusao(e.target.value)} rows={3} />
      </label>
      <fieldset>
        <legend>Próximas ações: cada uma vira pendência no boneco do responsável</legend>
        {acoes.map((a, k) => (
          <div key={k} className="rn-acao">
            <select aria-label="Responsável" value={nomes.includes(a.responsavel) ? a.responsavel : (nomes[0] ?? "")} onChange={(e) => setAcoes(acoes.map((x, i) => (i === k ? { ...x, responsavel: e.target.value } : x)))}>
              {nomes.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <input aria-label="Ação" value={a.texto} onChange={(e) => setAcoes(acoes.map((x, i) => (i === k ? { ...x, texto: e.target.value } : x)))} />
            <button type="button" aria-label="Tirar esta ação" onClick={() => setAcoes(acoes.filter((_, i) => i !== k))}>
              <IconTrash size={15} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button type="button" className="rn-mais" onClick={() => setAcoes([...acoes, { responsavel: nomes[0] ?? "", texto: "" }])}>
          <IconPlus size={14} aria-hidden="true" /> Ação
        </button>
      </fieldset>
      <label className="rn-campo">
        Seu parecer
        <textarea value={parecer} onChange={(e) => setParecer(e.target.value)} rows={2} />
      </label>
      <div className="rn-botoes">
        <button type="button" className="botao" onClick={() => aoDecidir({ acao: "aprovar", conclusao, acoes: acoes.map((a) => ({ ...a, responsavel: nomes.includes(a.responsavel) ? a.responsavel : (nomes[0] ?? "") })), parecer })}>
          Aprovar
        </button>
        <button type="button" className="botao-secundario" onClick={() => aoDecidir({ acao: "descartar", conclusao, acoes, parecer })}>
          Descartar
        </button>
      </div>
    </div>
  );
}

/** Uma reunião aberta: a transcrição e o controle da etapa de agora. */
function EmReuniao({ inicial, aoMudar, aoVoltar }: { inicial: Reuniao; aoMudar: (r: Reuniao) => void; aoVoltar: () => void }) {
  const [r, setR] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [teto, setTeto] = useState<{ gasto: number; proximo: number } | null>(null);
  const [consideracao, setConsideracao] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => void (vivo.current = false);
  }, []);
  const etapa = r.transcricao.etapa;

  const mostrar = (res: ResultadoDaReuniao): Reuniao | null => {
    if (!vivo.current) return null;
    if (res.ok) {
      setR(res.reuniao);
      aoMudar(res.reuniao);
      setErro(null);
      setTeto(null);
      return res.reuniao;
    }
    setErro(res.erro);
    if ("teto" in res) setTeto(res.teto);
    return null;
  };
  const falando = (e: Reuniao["status"]) => e === "rodada" || e === "fechamento";

  /** Dentro de uma rodada, cada um fala na sua vez, um de cada vez, até a pausa. Entre as etapas, nada anda sem você. */
  const conduzir = async (desde: Reuniao, aceitarTeto = false) => {
    setOcupado(true);
    setErro(null);
    try {
      let atual: Reuniao | null = desde;
      let aceitar = aceitarTeto;
      while (atual && vivo.current && falando(atual.transcricao.etapa)) {
        atual = mostrar(await falarProximo(atual.id, aceitar));
        aceitar = false;
      }
    } finally {
      if (vivo.current) setOcupado(false);
    }
  };
  const passo = async (acao: () => Promise<ResultadoDaReuniao>) => {
    setOcupado(true);
    let depois: Reuniao | null = null;
    try {
      depois = mostrar(await acao());
    } finally {
      if (vivo.current) setOcupado(false);
    }
    if (depois && falando(depois.transcricao.etapa)) await conduzir(depois);
  };

  // ao abrir uma reunião que estava no meio de uma rodada, ela continua de onde parou
  useEffect(() => {
    if (!falando(inicial.transcricao.etapa)) return;
    const t = setTimeout(() => void conduzir(inicial), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const proximo = etapa === "rodada" ? falantes(r.participantes).find((p) => !r.transcricao.falas.some((f) => f.rodada === r.transcricao.rodada && f.quem === p.id)) : null;
  const terminada = etapa === "aprovada" || etapa === "descartada";

  return (
    <div className="rn-reuniao" data-reuniao={r.id} data-etapa={etapa}>
      <button type="button" className="pb-voltar" onClick={aoVoltar}>
        <IconArrowLeft size={16} aria-hidden="true" /> Sala de Reunião
      </button>
      <h2>{r.pauta}</h2>
      <p className="rn-quem">{r.participantes.map((p) => (p.moderadora ? `${p.nome} (moderadora)` : p.nome)).join(" · ")}</p>
      <p className="rn-custo" data-custo>
        {terminada ? "Custo real da reunião" : "Custo até agora"}: <strong>{dolar(r.custo)}</strong>
        {!terminada && <> · teto {dolar(TETO_USD)}</>}
      </p>
      <Transcricao r={r} />

      {ocupado && (
        <p className="rn-falando" role="status">
          {etapa === "fechamento" ? "A Direção está fechando a reunião…" : proximo ? `${proximo.nome} está falando…` : "Um momento…"}
        </p>
      )}
      {erro && (
        <div className="rn-erro" role="alert">
          <p>{erro}</p>
          {teto ? (
            <>
              <p>
                Gasto até agora {dolar(teto.gasto)}; a próxima etapa deve custar cerca de {dolar(teto.proximo)}.
              </p>
              <button type="button" className="botao" onClick={() => void conduzir(r, true)}>
                Passar do teto e continuar
              </button>
            </>
          ) : (
            <button type="button" className="botao-secundario" onClick={() => void (falando(etapa) ? conduzir(r) : setErro(null))}>
              Tentar de novo
            </button>
          )}
        </div>
      )}

      {etapa === "pausa" && !ocupado && (
        <div className="rn-pausa">
          <h3>Pausa: suas considerações</h3>
          <textarea aria-label="Suas considerações" value={consideracao} onChange={(e) => setConsideracao(e.target.value)} rows={3} placeholder="O que os participantes precisam levar em conta na próxima rodada?" />
          <div className="rn-botoes">
            {r.transcricao.rodada < 2 ? (
              <button type="button" className="botao" onClick={() => void (setConsideracao(""), passo(() => seguirReuniao(r.id, consideracao, "rodada")))}>
                Seguir
              </button>
            ) : (
              <>
                <button type="button" className="botao-secundario" onClick={() => void (setConsideracao(""), passo(() => seguirReuniao(r.id, consideracao, "rodada")))}>
                  Mais uma rodada
                </button>
                <button type="button" className="botao" onClick={() => void (setConsideracao(""), passo(() => seguirReuniao(r.id, consideracao, "fechar")))}>
                  Fechar
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {etapa === "parecer" && !ocupado && r.transcricao.fechamento && <ParecerFinal r={r} aoDecidir={(d) => void passo(() => decidirReuniao(r.id, d))} />}
      {terminada && (
        <p className="rn-fim" role="status">
          {etapa === "aprovada" ? "Reunião aprovada: a decisão e as pendências foram gravadas no cérebro." : "Reunião descartada: nada foi gravado no cérebro."}
        </p>
      )}
    </div>
  );
}

/** O painel da sala de Reunião: convocar, conduzir e reabrir reuniões passadas. */
export function PainelDaReuniao({ bonecos, aoFechar, aoSentar }: { bonecos: Boneco[]; aoFechar: () => void; aoSentar: (ids: number[]) => void }) {
  const [sala, setSala] = useState<SalaDeReuniao | { erro: string } | null>(null);
  const [aberta, setAberta] = useState<Reuniao | null>(null);
  const carregar = () => abrirSalaDeReuniao().then(setSala);
  useEffect(() => {
    void carregar();
  }, []);
  const sentar = (r: Reuniao | null) => aoSentar(r && r.status !== "aprovada" && r.status !== "descartada" ? r.participantes.map((p) => p.id) : []);

  return (
    <div className="painel-reuniao" data-painel-reuniao>
      <header className="pb-topo">
        <div>
          <p className="pb-sala">Sala de Reunião</p>
          <h2>Reunião</h2>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </header>
      {sala === null && <p className="rn-falando">Abrindo a sala…</p>}
      {sala && "erro" in sala && <p className="rn-erro">{sala.erro}</p>}
      {sala && !("erro" in sala) && (
        <>
          {!sala.temChave && (
            <p className="rn-aviso" role="note" data-sem-chave>
              A reunião precisa da chave do Claude. Crie a variável <strong>ANTHROPIC_API_KEY</strong> na Vercel (Settings → Environment Variables) e publique de novo. O resto do escritório funciona sem ela.
            </p>
          )}
          {!sala.tabelaPronta && (
            <p className="rn-aviso" role="note">
              A tabela das reuniões ainda não foi criada no banco.
            </p>
          )}
          {aberta ? (
            <EmReuniao
              key={aberta.id}
              inicial={aberta}
              aoMudar={(r) => sentar(r)}
              aoVoltar={() => {
                setAberta(null);
                sentar(null);
                void carregar();
              }}
            />
          ) : (
            <>
              <Convocar
                bonecos={bonecos}
                sala={sala}
                aoIniciar={(r) => {
                  setAberta(r);
                  sentar(r);
                }}
              />
              <section className="rn-passadas" aria-label="Reuniões passadas">
                <h3>Reuniões passadas</h3>
                {sala.reunioes.length === 0 ? (
                  <p className="rn-vazio">Nenhuma reunião ainda.</p>
                ) : (
                  <ul>
                    {sala.reunioes.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setAberta(r);
                            sentar(r);
                          }}
                        >
                          <span>{r.pauta}</span>
                          <small>
                            {quando(r.criadaEm)} · {NOME_DA_ETAPA[r.status]} · {dolar(r.custo)}
                          </small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
