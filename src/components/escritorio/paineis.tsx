"use client";

import { useState, useTransition } from "react";
import { IconExternalLink, IconX } from "@tabler/icons-react";
import { DESEMPENHOS, ordenarBonecos, SALAS_DO_ESCRITORIO, type BlocoDoEscritorio, type Boneco, type Desempenho, type OrdemDoPainel, type Quadro2027, type RegistroCurto } from "@/lib/escritorio";
import { NOME_TIPO_REGISTRO } from "@/lib/sala-texto";
import { ETAPAS } from "@/lib/salas";
import type { Etapa } from "@/lib/tipos";
import { criarBoneco, darDono, salvarBoneco, salvarCadastro, tirarBoneco, type CadastroDoBoneco } from "@/server/escritorio-acoes";
import { normalizarOrigem } from "@/lib/origem";
import type { MetaMedida } from "@/lib/metas";
import { AbaDeMetas, TabelaDeChats } from "./gerenciar";
import { textoDoSinal } from "./mapa";

export const NOME_STATUS: Record<Etapa, string> = { ideia: "ideia", em_teste: "em teste", validado: "validado", pausado: "pausado", abandonado: "abandonado" };
export const NOME_DESEMPENHO: Record<Desempenho, string> = { bom: "bom", atencao: "atenção", ruim: "ruim" };

/** O conteúdo das salas antigas ligadas a este boneco: itens, decisões e links. */
function QuadroDoBoneco({ quadro }: { quadro: Quadro2027 }) {
  const lista = (titulo: string, itens: string[], tipo: string) =>
    itens.length > 0 && (
      <div className="pq-grupo" data-quadro={tipo}>
        <h4>{titulo}</h4>
        <ul>
          {itens.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </div>
    );
  const vazio = !quadro.dentro.length && !quadro.definido.length && !quadro.falta.length && !quadro.decisoes.length && !quadro.links.length;
  return (
    <section className="pb-secao pb-quadro" aria-label="Quadro 2027">
      <h3>Quadro 2027</h3>
      <p className="pq-de">Da sala {quadro.salas.join(" e ")}</p>
      {vazio && <p className="pb-vazio">Nada nesta sala ainda.</p>}
      {lista("Dentro", quadro.dentro, "dentro")}
      {lista("Definido", quadro.definido, "definido")}
      {quadro.falta.length > 0 && (
        <div className="pq-grupo" data-quadro="falta">
          <h4>Falta</h4>
          <ul>
            {quadro.falta.map((f, i) => (
              <li key={i} data-resolvido={f.resolvido || undefined}>
                {f.texto}
                {f.resolvido && <small> (resolvido)</small>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {quadro.decisoes.length > 0 && (
        <div className="pq-grupo" data-quadro="decisoes">
          <h4>Decisões</h4>
          <ul>
            {quadro.decisoes.map((d) => (
              <li key={d.id}>
                {d.texto} <small>{d.quando}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {quadro.links.length > 0 && (
        <div className="pq-grupo" data-quadro="links">
          <h4>Links</h4>
          <ul>
            {quadro.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.titulo}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Registros({ titulo, lista, vazio }: { titulo: string; lista: RegistroCurto[]; vazio: string }) {
  return (
    <section className="pb-secao">
      <h3>{titulo}</h3>
      {lista.length ? (
        <ul className="pb-registros">
          {lista.map((r) => (
            <li key={r.id} data-registro={r.id}>
              <span className="pb-tipo" data-tipo={r.tipo}>
                {NOME_TIPO_REGISTRO[r.tipo]}
              </span>
              <span className="pb-quando">{r.quando}</span>
              <p>{r.texto}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pb-vazio">{vazio}</p>
      )}
    </section>
  );
}

/**
 * Nome, sala, mesa, bloco e origens de um boneco. Serve para criar um boneco
 * novo (sem `boneco`) e para mudar um que já existe.
 */
function Cadastro({ boneco, blocos, aoTerminar }: { boneco?: Boneco; blocos: BlocoDoEscritorio[]; aoTerminar?: () => void }) {
  const inicial: CadastroDoBoneco = {
    nome: boneco?.nome ?? "",
    sala: boneco?.sala ?? "Incubadora",
    mesa: boneco?.mesa ?? "",
    blocoId: boneco?.blocoId ?? null,
    origem: boneco ? boneco.origens.filter((o) => o !== boneco.nome).join(", ") : "",
  };
  const [c, setC] = useState<CadastroDoBoneco>(inicial);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [gravando, iniciar] = useTransition();
  const mudou = JSON.stringify(c) !== JSON.stringify(inicial);
  const prefixo = boneco ? `cad-${boneco.id}` : "cad-novo";
  return (
    <form
      className="pb-form pb-cadastro"
      aria-label={boneco ? "Cadastro do boneco" : "Novo boneco"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!mudou || gravando) return;
        iniciar(async () => {
          const r = boneco ? await salvarCadastro(boneco.id, c) : await criarBoneco(c);
          if (!r.ok) return setAviso({ ok: false, texto: r.erro });
          setAviso({ ok: true, texto: boneco ? "Salvo." : `${c.nome.trim()} entrou no escritório.` });
          if (!boneco) setC({ ...inicial, sala: c.sala, blocoId: c.blocoId });
          aoTerminar?.();
        });
      }}
    >
      <label>
        Nome
        <input value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} maxLength={120} placeholder="Como o chat se chama" required />
      </label>
      <div className="pb-dupla">
        <label htmlFor={`${prefixo}-sala`}>
          Sala
          <select id={`${prefixo}-sala`} value={c.sala} onChange={(e) => setC({ ...c, sala: e.target.value })}>
            {SALAS_DO_ESCRITORIO.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Mesa
          <input value={c.mesa} onChange={(e) => setC({ ...c, mesa: e.target.value })} maxLength={120} placeholder="Opcional" />
        </label>
      </div>
      <label htmlFor={`${prefixo}-bloco`}>
        Bloco no Reator
        <select id={`${prefixo}-bloco`} value={c.blocoId ?? ""} onChange={(e) => setC({ ...c, blocoId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Sem bloco</option>
          {blocos.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nome}
            </option>
          ))}
        </select>
      </label>
      <label>
        Outros nomes de origem
        <input value={c.origem} onChange={(e) => setC({ ...c, origem: e.target.value })} placeholder="Separados por vírgula (o próprio nome já vale)" />
      </label>
      <div className="pb-salvar">
        <button type="submit" disabled={!mudou || gravando || !c.nome.trim()}>
          {gravando ? "Salvando…" : boneco ? "Salvar cadastro" : "Pôr no escritório"}
        </button>
        {aviso && (
          <span role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
            {aviso.texto}
          </span>
        )}
      </div>
      {boneco &&
        (confirmar ? (
          <div className="pb-tirar" role="group" aria-label="Confirmar">
            <span>Tirar {boneco.nome} do escritório? Os registros continuam no banco.</span>
            <button
              type="button"
              className="pb-perigo"
              disabled={gravando}
              onClick={() =>
                iniciar(async () => {
                  const r = await tirarBoneco(boneco.id);
                  if (!r.ok) return setAviso({ ok: false, texto: r.erro });
                  aoTerminar?.();
                })
              }
            >
              Sim, tirar
            </button>
            <button type="button" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" className="pb-link-perigo" onClick={() => setConfirmar(true)}>
            Tirar do escritório
          </button>
        ))}
    </form>
  );
}

/** Painel lateral de um boneco: o que ele é, o que registrou e o que dá para mudar nele. */
export function PainelDoBoneco({ boneco, blocos, aoFechar, aoVoltar, voltarPara = "Painel geral" }: { boneco: Boneco; blocos: BlocoDoEscritorio[]; aoFechar: () => void; aoVoltar?: () => void; voltarPara?: string }) {
  const [etapa, setEtapa] = useState(boneco.etapa ?? "");
  const [status, setStatus] = useState<Etapa>(boneco.status ?? "ideia");
  const [desempenho, setDesempenho] = useState<Desempenho | null>(boneco.desempenho);
  const [motivo, setMotivo] = useState(boneco.motivo ?? "");
  const [link, setLink] = useState(boneco.link ?? "");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [gravando, iniciar] = useTransition();
  const mudou =
    etapa.trim() !== (boneco.etapa ?? "") ||
    status !== (boneco.status ?? "ideia") ||
    desempenho !== boneco.desempenho ||
    motivo.trim() !== (boneco.motivo ?? "") ||
    link.trim() !== (boneco.link ?? "");

  const salvar = () =>
    iniciar(async () => {
      const r = await salvarBoneco(boneco.id, { etapa, status, desempenho, motivo, link });
      setAviso(r.ok ? { ok: true, texto: "Salvo." } : { ok: false, texto: r.erro });
    });

  return (
    <div className="painel-boneco" data-painel-boneco={boneco.id}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">
            {boneco.sala}
            {boneco.mesa ? ` · mesa ${boneco.mesa}` : ""}
            {boneco.bloco && boneco.bloco !== boneco.sala ? ` · ${boneco.bloco}` : ""}
          </p>
          <h2>{boneco.nome}</h2>
          <p className="pb-sinal" data-sinal={boneco.sinal ?? undefined}>
            <span className="luz" data-sinal={boneco.sinal ?? undefined} aria-hidden="true" /> {textoDoSinal(boneco)} · {boneco.totalRegistros}{" "}
            {boneco.totalRegistros === 1 ? "registro" : "registros"} · {boneco.totalPendencias} {boneco.totalPendencias === 1 ? "pendência" : "pendências"}
          </p>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      {aoVoltar && (
        <button type="button" className="pb-voltar" onClick={aoVoltar}>
          ← {voltarPara}
        </button>
      )}

      {boneco.link ? (
        <a className="pb-abrir" href={boneco.link} target="_blank" rel="noopener noreferrer">
          Abrir chat <IconExternalLink size={16} aria-hidden="true" />
        </a>
      ) : (
        <p className="pb-vazio">Sem link do chat ainda: cole abaixo.</p>
      )}

      <form
        className="pb-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (mudou && !gravando) salvar();
        }}
      >
        <label>
          Etapa
          <input value={etapa} onChange={(e) => setEtapa(e.target.value)} maxLength={200} placeholder="Em que ponto está (ex.: página no ar)" />
        </label>
        <fieldset>
          <legend>Status</legend>
          <div className="pb-opcoes" role="group" aria-label="Status">
            {ETAPAS.map((s) => (
              <button key={s} type="button" aria-pressed={status === s} data-etapa={s} onClick={() => setStatus(s)}>
                {NOME_STATUS[s]}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Desempenho</legend>
          <div className="pb-opcoes" role="group" aria-label="Desempenho">
            {DESEMPENHOS.map((d) => (
              <button key={d} type="button" aria-pressed={desempenho === d} data-desempenho={d} onClick={() => setDesempenho(desempenho === d ? null : d)}>
                {NOME_DESEMPENHO[d]}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Por quê
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} placeholder="O motivo do desempenho" />
        </label>
        <label>
          Link do chat
          <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Cole aqui o link do chat (https://…)" />
        </label>
        <div className="pb-salvar">
          <button type="submit" disabled={!mudou || gravando}>
            {gravando ? "Salvando…" : "Salvar"}
          </button>
          {aviso && (
            <span role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
              {aviso.texto}
            </span>
          )}
        </div>
      </form>

      {boneco.quadro && <QuadroDoBoneco quadro={boneco.quadro} />}
      <Registros titulo="Pendências" lista={boneco.pendencias} vazio="Nenhuma pendência." />
      <Registros titulo="Últimos registros" lista={boneco.ultimos} vazio="Nenhum registro ainda." />
      <p className="pb-origens">
        Recebe os registros com origem: <strong>{boneco.origens.length ? boneco.origens.join(", ") : "nenhuma ainda"}</strong>
      </p>
      <details className="pb-secao pb-detalhes">
        <summary>Nome, sala e mesa</summary>
        <Cadastro boneco={boneco} blocos={blocos} />
      </details>
    </div>
  );
}

const ORDENS: { valor: OrdemDoPainel; nome: string }[] = [
  { valor: "situacao", nome: "Parados e ruins primeiro" },
  { valor: "parado", nome: "Mais dias parado" },
  { valor: "pendencias", nome: "Mais pendências" },
  { valor: "registros", nome: "Mais registros" },
  { valor: "sala", nome: "Por sala" },
  { valor: "nome", nome: "Por nome" },
];

/** Um chat que gravou com uma origem que ninguém tem: vira boneco novo ou junta com um que já existe. */
function NovoChat({ origem, ultimo, quantos, bonecos, setAviso }: { origem: string; ultimo: RegistroCurto; quantos: number; bonecos: Boneco[]; setAviso: (a: { ok: boolean; texto: string }) => void }) {
  const [modo, setModo] = useState<"criar" | "juntar" | null>(null);
  const [sala, setSala] = useState("Incubadora");
  const [mesmo, setMesmo] = useState("");
  const [gravando, iniciar] = useTransition();
  const opcoes = ordenarBonecos(bonecos, "sala");
  return (
    <li data-sem-dono={ultimo.id} data-novo-chat={origem}>
      <p className="pg-novo">
        Novo chat apareceu: <strong>{origem}</strong>
      </p>
      <p className="pg-origem">
        {quantos} {quantos === 1 ? "registro" : "registros"} · último {ultimo.quando} · {NOME_TIPO_REGISTRO[ultimo.tipo]}
      </p>
      <p>{ultimo.texto}</p>
      <div className="pb-opcoes">
        <button type="button" aria-pressed={modo === "criar"} onClick={() => setModo(modo === "criar" ? null : "criar")}>
          Criar boneco
        </button>
        <button type="button" aria-pressed={modo === "juntar"} onClick={() => setModo(modo === "juntar" ? null : "juntar")}>
          É o mesmo que…
        </button>
      </div>
      {modo === "criar" && (
        <div className="pg-dono">
          <select aria-label={`Sala do boneco ${origem}`} value={sala} onChange={(e) => setSala(e.target.value)}>
            {SALAS_DO_ESCRITORIO.filter((s) => s !== "CEO").map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={gravando}
            onClick={() =>
              iniciar(async () => {
                const r = await criarBoneco({ nome: origem, sala, mesa: "", blocoId: null, origem: "" });
                setAviso(r.ok ? { ok: true, texto: `${origem} entrou na sala ${sala}.` } : { ok: false, texto: r.erro });
              })
            }
          >
            Pôr na sala
          </button>
        </div>
      )}
      {modo === "juntar" && (
        <div className="pg-dono">
          <select aria-label={`Participante para a origem ${origem}`} value={mesmo} onChange={(e) => setMesmo(e.target.value)}>
            <option value="">Escolher participante…</option>
            {opcoes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.sala} · {b.nome}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!mesmo || gravando}
            onClick={() =>
              iniciar(async () => {
                const r = await darDono(Number(mesmo), origem);
                setAviso(r.ok ? { ok: true, texto: `“${origem}” agora cai no participante escolhido.` } : { ok: false, texto: r.erro });
              })
            }
          >
            Juntar
          </button>
        </div>
      )}
    </li>
  );
}

function SemDono({ registros, bonecos }: { registros: RegistroCurto[]; bonecos: Boneco[] }) {
  // o aviso fica na bandeja: quando o chat ganha dono, o item some da lista
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  // um item por origem (o registro mais novo primeiro); sem origem não dá para dar dono
  const porOrigem = new Map<string, { origem: string; registros: RegistroCurto[] }>();
  const semOrigem: RegistroCurto[] = [];
  for (const r of registros) {
    if (!r.origem) {
      semOrigem.push(r);
      continue;
    }
    const chave = normalizarOrigem(r.origem);
    const grupo = porOrigem.get(chave) ?? { origem: r.origem, registros: [] };
    grupo.registros.push(r);
    porOrigem.set(chave, grupo);
  }
  return (
    <section className="pg-sem-dono" aria-labelledby="pg-sem-dono-titulo">
      <h3 id="pg-sem-dono-titulo">
        Sem dono <span>{registros.length}</span>
      </h3>
      <p className="pb-vazio">Registros cuja origem não bate com nenhum participante e que não dizem o bloco. Crie o boneco desse chat ou diga com quem ele é o mesmo: os próximos caem sozinhos.</p>
      {registros.length ? (
        <ul>
          {[...porOrigem.values()].map((g) => (
            <NovoChat key={g.origem} origem={g.origem} ultimo={g.registros[0]!} quantos={g.registros.length} bonecos={bonecos} setAviso={setAviso} />
          ))}
          {semOrigem.map((r) => (
            <li key={r.id} data-sem-dono={r.id}>
              <p className="pg-origem">
                <strong>sem origem</strong> · {NOME_TIPO_REGISTRO[r.tipo]} · {r.quando}
              </p>
              <p>{r.texto}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pb-vazio">Nada sem dono.</p>
      )}
      {aviso && (
        <p role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
          {aviso.texto}
        </p>
      )}
    </section>
  );
}

/** Minha mesa: todos os bonecos numa lista ordenável, com parados e ruins no topo, e a bandeja "Sem dono". */
export function PainelGeral({ bonecos, blocos, semDono, metas = [], aoFechar, aoAbrir }: { bonecos: Boneco[]; blocos: BlocoDoEscritorio[]; semDono: RegistroCurto[]; metas?: MetaMedida[]; aoFechar: () => void; aoAbrir: (b: Boneco) => void }) {
  const [ordem, setOrdem] = useState<OrdemDoPainel>("situacao");
  const [aba, setAba] = useState<"painel" | "chats" | "metas">("painel");
  const lista = ordenarBonecos(bonecos, ordem);
  return (
    <div className="painel-geral" data-aba={aba}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Minha mesa</p>
          <h2>Painel geral</h2>
          <p className="pb-sinal">
            {bonecos.length} bonecos · {bonecos.filter((b) => b.sinal === "parado" || b.sinal === "atencao").length} parados ·{" "}
            {bonecos.filter((b) => b.desempenho === "ruim").length} ruins
          </p>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="pg-abas" role="tablist" aria-label="Minha mesa">
        <button type="button" role="tab" aria-selected={aba === "painel"} onClick={() => setAba("painel")}>
          Painel
        </button>
        <button type="button" role="tab" aria-selected={aba === "chats"} onClick={() => setAba("chats")}>
          Chats <span>{bonecos.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={aba === "metas"} onClick={() => setAba("metas")}>
          Metas <span>{metas.filter((m) => m.meta.ativa).length}</span>
        </button>
      </div>
      {aba === "chats" ? (
        <TabelaDeChats bonecos={bonecos} aoAbrir={aoAbrir} />
      ) : aba === "metas" ? (
        <AbaDeMetas metas={metas} />
      ) : (
        <>
      <SemDono registros={semDono} bonecos={bonecos} />
      <details className="pb-secao pb-detalhes">
        <summary>Novo boneco</summary>
        <Cadastro blocos={blocos} />
      </details>
      <label className="pg-ordem">
        Ordenar
        <select value={ordem} onChange={(e) => setOrdem(e.target.value as OrdemDoPainel)}>
          {ORDENS.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.nome}
            </option>
          ))}
        </select>
      </label>
      <ol className="pg-lista">
        {lista.map((b) => (
          <li key={b.id}>
            <button type="button" data-linha-boneco={b.id} onClick={() => aoAbrir(b)} data-sinal={b.sinal ?? undefined}>
              <span className="luz" data-sinal={b.sinal ?? undefined} aria-hidden="true" />
              <span className="pg-nome">
                <strong>{b.nome}</strong>
                <small>
                  {b.sala}
                  {b.mesa ? ` · ${b.mesa}` : ""} · {textoDoSinal(b)}
                </small>
              </span>
              <span className="pg-num" title="registros">
                {b.totalRegistros}
              </span>
              <span className="pg-num pg-pend" title="pendências">
                {b.totalPendencias}
              </span>
              {b.desempenho ? (
                <span className="pg-desempenho" data-desempenho={b.desempenho}>
                  {NOME_DESEMPENHO[b.desempenho]}
                </span>
              ) : (
                <span className="pg-desempenho" />
              )}
            </button>
          </li>
        ))}
      </ol>
        </>
      )}
    </div>
  );
}
