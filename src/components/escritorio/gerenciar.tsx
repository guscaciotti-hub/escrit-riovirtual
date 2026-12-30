"use client";

import { useState, useTransition } from "react";
import { IconX } from "@tabler/icons-react";
import { SALAS_DO_ESCRITORIO, type BlocoDoEscritorio, type Boneco, type PlacaDaSala } from "@/lib/escritorio";
import { normalizarOrigem } from "@/lib/origem";
import { ETAPAS } from "@/lib/salas";
import type { Etapa } from "@/lib/tipos";
import type { MetaMedida } from "@/lib/metas";
import { arquivarBoneco, convidarParaSala, criarBoneco, moverParaSala, salvarMeta, tirarDaSala, type Resultado } from "@/server/escritorio-acoes";
import { textoDoSinal } from "./mapa";
import { NOME_STATUS } from "./paineis";

type Aviso = { ok: boolean; texto: string } | null;

/** Roda uma ação e devolve o aviso dela. */
function useAcao() {
  const [aviso, setAviso] = useState<Aviso>(null);
  const [gravando, iniciar] = useTransition();
  const rodar = (acao: () => Promise<Resultado>, feito: string) =>
    iniciar(async () => {
      const r = await acao();
      setAviso(r.ok ? { ok: true, texto: feito } : { ok: false, texto: r.erro });
    });
  return { aviso, gravando, rodar };
}

function AvisoDaAcao({ aviso }: { aviso: Aviso }) {
  return aviso ? (
    <p role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
      {aviso.texto}
    </p>
  ) : null;
}

/** Um chat que já mora nesta sala: mudar de sala ou arquivar. */
function Principal({ b, sala, aoAbrir, rodar, gravando }: { b: Boneco; sala: string; aoAbrir: (b: Boneco) => void; rodar: ReturnType<typeof useAcao>["rodar"]; gravando: boolean }) {
  const [destino, setDestino] = useState("");
  return (
    <li data-gs-principal={b.id}>
      <button type="button" className="gs-nome" onClick={() => aoAbrir(b)}>
        <span className="bolinha" data-saude={b.saude} aria-hidden="true" />
        <strong>{b.nome}</strong>
        <small>
          {b.status ? NOME_STATUS[b.status] : "sem status"} · {textoDoSinal(b)}
        </small>
      </button>
      <div className="gs-acoes">
        <select aria-label={`Mover ${b.nome} para`} value={destino} onChange={(e) => setDestino(e.target.value)}>
          <option value="">Mover para…</option>
          {SALAS_DO_ESCRITORIO.filter((s) => s !== sala).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button type="button" disabled={!destino || gravando} onClick={() => rodar(() => moverParaSala(b.id, destino), `${b.nome} foi para ${destino}.`)}>
          Mover
        </button>
        <button type="button" className="gs-discreto" disabled={gravando} onClick={() => rodar(() => arquivarBoneco(b.id, true), `${b.nome} foi arquivado. Restaure em Arquivados.`)}>
          Arquivar
        </button>
      </div>
    </li>
  );
}

/** "Adicionar chat": cria um boneco nesta sala; se o nome já existe, oferece sentá-lo aqui como convidado. */
function AdicionarChat({ sala, todos, blocos, rodar, gravando }: { sala: string; todos: Boneco[]; blocos: BlocoDoEscritorio[]; rodar: ReturnType<typeof useAcao>["rodar"]; gravando: boolean }) {
  const vazio = { nome: "", link: "", origem: "", blocoId: null as number | null, status: "em_teste" as Etapa };
  const [c, setC] = useState(vazio);
  const nome = c.nome.trim();
  const existente = nome ? todos.find((b) => normalizarOrigem(b.nome) === normalizarOrigem(nome)) : undefined;
  const jaAqui = existente && (existente.sala === sala || existente.convidadoEm.includes(sala));
  return (
    <form
      className="pb-form gs-adicionar"
      aria-label="Adicionar chat"
      onSubmit={(e) => {
        e.preventDefault();
        if (!nome || existente || gravando) return;
        rodar(async () => {
          const r = await criarBoneco({ nome, sala, mesa: "", blocoId: c.blocoId, origem: c.origem, link: c.link, status: c.status });
          if (r.ok) setC(vazio);
          return r;
        }, `${nome} entrou na sala ${sala}.`);
      }}
    >
      <label>
        Nome do chat
        <input value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} maxLength={120} placeholder="Como o chat se chama" required />
      </label>
      {existente ? (
        <div className="gs-existe" data-gs-existe={existente.id}>
          <p>
            Já existe <strong>{existente.nome}</strong> na sala {existente.sala}
            {existente.convidadoEm.length ? ` (convidado em ${existente.convidadoEm.join(", ")})` : ""}.
          </p>
          {jaAqui ? (
            <p className="pb-vazio">Ele já senta nesta sala.</p>
          ) : (
            <button type="button" disabled={gravando} onClick={() => rodar(async () => {
              const r = await convidarParaSala(existente.id, sala);
              if (r.ok) setC(vazio);
              return r;
            }, `${existente.nome} agora senta aqui como convidado.`)}>
              Adicionar como convidado nesta sala
            </button>
          )}
        </div>
      ) : (
        <>
          <label>
            Link do chat
            <input value={c.link} onChange={(e) => setC({ ...c, link: e.target.value })} maxLength={2000} placeholder="https://claude.ai/chat/…" inputMode="url" />
          </label>
          <label>
            Outros nomes de origem
            <input value={c.origem} onChange={(e) => setC({ ...c, origem: e.target.value })} maxLength={600} placeholder="Separados por vírgula (opcional)" />
          </label>
          <div className="pb-dupla">
            <label>
              Bloco no Reator
              <select value={c.blocoId ?? ""} onChange={(e) => setC({ ...c, blocoId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Sem bloco</option>
                {blocos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={c.status} onChange={(e) => setC({ ...c, status: e.target.value as Etapa })}>
                {ETAPAS.map((s) => (
                  <option key={s} value={s}>
                    {NOME_STATUS[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pb-salvar">
            <button type="submit" disabled={!nome || gravando}>
              Adicionar chat
            </button>
          </div>
        </>
      )}
    </form>
  );
}

/**
 * Gerenciar sala (abre ao tocar no nome da sala no mapa): quem mora nela,
 * quem senta como convidado, adicionar chat, convidar, mover, arquivar e os
 * arquivados para restaurar.
 */
const NOME_DA_COR = { verde: "verde", amarelo: "amarela", vermelho: "vermelha" } as const;

/** O detalhe da sala que antes ficava na placa da porta: números, metas, por que a cor e (Retenção) as últimas saídas. */
function DetalheDaSala({ placa }: { placa: PlacaDaSala }) {
  return (
    <section className="pb-secao detalhe-sala" data-detalhe-sala={placa.sala} data-saude={placa.saude} aria-label="Números da sala">
      <h3>
        <span className="bolinha" data-saude={placa.saude} aria-hidden="true" /> Sala {NOME_DA_COR[placa.saude]}
      </h3>
      {placa.numeros.length > 0 && (
        <dl className="ds-numeros">
          {placa.numeros.map((n) => (
            <div key={n.rotulo} data-numero={n.rotulo} data-dentro={n.dentro === undefined ? undefined : String(n.dentro)}>
              <dt>{n.rotulo}</dt>
              <dd>
                <b>{n.valor}</b>
                {n.meta && <span className="placa-meta"> / {n.meta}</span>}
                {n.dentro !== undefined && (
                  <i className="placa-sinal" aria-label={n.dentro ? "dentro da meta" : "fora da meta"}>
                    {n.dentro ? " ✓" : " ✗"}
                  </i>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {placa.linhas && placa.linhas.length > 0 && (
        <div className="ds-linhas" data-placa-linhas={placa.sala}>
          <h4>Últimas saídas</h4>
          <ul>
            {placa.linhas.map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ul>
        </div>
      )}
      {placa.motivos.length > 0 && (
        <ul className="ds-motivos">
          {placa.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      <details className="ds-regra">
        <summary>Como a cor é decidida</summary>
        {placa.regra.map((r) => (
          <p key={r}>{r}</p>
        ))}
      </details>
    </section>
  );
}

export function PainelDaSala({ sala, placa, bonecos, arquivados, blocos, aoFechar, aoAbrir }: { sala: string; placa?: PlacaDaSala; bonecos: Boneco[]; arquivados: Boneco[]; blocos: BlocoDoEscritorio[]; aoFechar: () => void; aoAbrir: (b: Boneco) => void }) {
  const { aviso, gravando, rodar } = useAcao();
  const [convidar, setConvidar] = useState("");
  const principais = bonecos.filter((b) => b.sala === sala);
  const convidados = bonecos.filter((b) => b.convidadoEm.includes(sala));
  const deFora = bonecos.filter((b) => b.sala !== sala && !b.convidadoEm.includes(sala) && b.sala !== "CEO");
  const arquivadosDaqui = arquivados.filter((b) => b.sala === sala);
  return (
    <div className="painel-sala" data-painel-sala={sala}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Gerenciar sala</p>
          <h2>{sala}</h2>
          <p className="pb-sinal">
            {principais.length} {principais.length === 1 ? "chat" : "chats"} · {convidados.length} {convidados.length === 1 ? "convidado" : "convidados"}
          </p>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <AvisoDaAcao aviso={aviso} />
      {placa && <DetalheDaSala placa={placa} />}
      {sala === "Clientes" ? (
        <p className="pb-vazio">Nesta sala cada boneco é um cliente ativo: toque nele para ver, arraste para trocar de cadeira.</p>
      ) : (
      <>
      <section className="pb-secao" aria-label="Chats desta sala">
        <h3>Chats desta sala</h3>
        {principais.length ? (
          <ul className="gs-lista">
            {principais.map((b) => (
              <Principal key={b.id} b={b} sala={sala} aoAbrir={aoAbrir} rodar={rodar} gravando={gravando} />
            ))}
          </ul>
        ) : (
          <p className="pb-vazio">Nenhum chat mora nesta sala ainda.</p>
        )}
      </section>
      <section className="pb-secao" aria-label="Convidados">
        <h3>Convidados</h3>
        <p className="pb-vazio">Sentam aqui também, meio transparentes. Os registros deles contam só na sala principal.</p>
        {convidados.length > 0 && (
          <ul className="gs-lista">
            {convidados.map((b) => (
              <li key={b.id} data-gs-convidado={b.id}>
                <button type="button" className="gs-nome" onClick={() => aoAbrir(b)}>
                  <span className="bolinha" data-saude={b.saude} aria-hidden="true" />
                  <strong>{b.nome}</strong>
                  <small>da sala {b.sala}</small>
                </button>
                <div className="gs-acoes">
                  <button type="button" className="gs-discreto" disabled={gravando} onClick={() => rodar(() => tirarDaSala(b.id, sala), `${b.nome} saiu desta sala.`)}>
                    Tirar desta sala
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="pg-dono">
          <select aria-label="Convidar um chat de outra sala" value={convidar} onChange={(e) => setConvidar(e.target.value)}>
            <option value="">Convidar chat de outra sala…</option>
            {deFora.map((b) => (
              <option key={b.id} value={b.id}>
                {b.sala} · {b.nome}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!convidar || gravando}
            onClick={() => {
              const b = bonecos.find((x) => x.id === Number(convidar));
              setConvidar("");
              rodar(() => convidarParaSala(Number(convidar), sala), `${b?.nome ?? "O chat"} agora senta aqui como convidado.`);
            }}
          >
            Convidar
          </button>
        </div>
      </section>
      <details className="pb-secao pb-detalhes">
        <summary>Adicionar chat</summary>
        <AdicionarChat sala={sala} todos={[...bonecos, ...arquivados]} blocos={blocos} rodar={rodar} gravando={gravando} />
      </details>
      <section className="pb-secao" aria-label="Arquivados">
        <h3>Arquivados</h3>
        {arquivadosDaqui.length ? (
          <ul className="gs-lista">
            {arquivadosDaqui.map((b) => (
              <li key={b.id} data-gs-arquivado={b.id}>
                <span className="gs-nome">
                  <strong>{b.nome}</strong>
                  <small>{b.totalRegistros} {b.totalRegistros === 1 ? "registro" : "registros"} guardados</small>
                </span>
                <div className="gs-acoes">
                  <button type="button" disabled={gravando} onClick={() => rodar(() => arquivarBoneco(b.id, false), `${b.nome} voltou para a sala.`)}>
                    Restaurar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pb-vazio">Nenhum chat arquivado desta sala.</p>
        )}
      </section>
      </>
      )}
    </div>
  );
}

type Coluna = "nome" | "sala" | "convidado" | "bloco" | "status" | "link" | "ultimo";
const COLUNAS: { chave: Coluna; nome: string }[] = [
  { chave: "nome", nome: "Nome" },
  { chave: "sala", nome: "Sala" },
  { chave: "convidado", nome: "Convidado em" },
  { chave: "bloco", nome: "Bloco" },
  { chave: "status", nome: "Status" },
  { chave: "link", nome: "Link" },
  { chave: "ultimo", nome: "Último registro" },
];

function valorDa(b: Boneco, c: Coluna): string | number {
  if (c === "nome") return b.nome;
  if (c === "sala") return SALAS_DO_ESCRITORIO.indexOf(b.sala as never);
  if (c === "convidado") return b.convidadoEm.join(", ");
  if (c === "bloco") return b.bloco ?? "";
  if (c === "status") return b.status ? ETAPAS.indexOf(b.status) : 99;
  if (c === "link") return b.link ? 0 : 1;
  return b.diasParado ?? Number.MAX_SAFE_INTEGER;
}

/** Aba "Chats" da minha mesa: todos os chats numa tabela com busca e ordem por coluna. */
export function TabelaDeChats({ bonecos, aoAbrir }: { bonecos: Boneco[]; aoAbrir: (b: Boneco) => void }) {
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<{ coluna: Coluna; desce: boolean }>({ coluna: "sala", desce: false });
  const termo = normalizarOrigem(busca);
  const lista = bonecos
    .filter((b) => !termo || [b.nome, b.sala, b.bloco ?? "", ...b.convidadoEm, ...b.origens].some((t) => normalizarOrigem(t).includes(termo)))
    .sort((a, b) => {
      const va = valorDa(a, ordem.coluna);
      const vb = valorDa(b, ordem.coluna);
      const r = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR");
      return (ordem.desce ? -r : r) || a.nome.localeCompare(b.nome, "pt-BR");
    });
  return (
    <section className="gs-chats" aria-label="Chats">
      <label className="pg-ordem">
        Buscar
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, sala, bloco ou origem" className="gs-busca" />
      </label>
      <div className="gs-tabela-rolagem">
        <table className="gs-tabela">
          <thead>
            <tr>
              {COLUNAS.map((c) => (
                <th key={c.chave} aria-sort={ordem.coluna === c.chave ? (ordem.desce ? "descending" : "ascending") : undefined}>
                  <button type="button" data-coluna={c.chave} onClick={() => setOrdem({ coluna: c.chave, desce: ordem.coluna === c.chave ? !ordem.desce : false })}>
                    {c.nome}
                    {ordem.coluna === c.chave ? (ordem.desce ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
              <th>
                <span className="sr-only">Editar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.map((b) => (
              <tr key={b.id} data-linha-chat={b.id}>
                <td>
                  <span className="bolinha" data-saude={b.saude} aria-hidden="true" /> {b.nome}
                </td>
                <td>{b.sala}</td>
                <td>{b.convidadoEm.join(", ") || "—"}</td>
                <td>{b.bloco ?? "—"}</td>
                <td>{b.status ? NOME_STATUS[b.status] : "—"}</td>
                <td>{b.link ? "sim" : "não"}</td>
                <td>{b.ultimos[0]?.quando ?? "nunca"}</td>
                <td>
                  <button type="button" className="gs-editar" onClick={() => aoAbrir(b)} aria-label={`Editar ${b.nome}`}>
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!lista.length && <p className="pb-vazio">Nenhum chat com “{busca}”.</p>}
    </section>
  );
}

const numeroDoCampo = (t: string): number | null => {
  const limpo = t.replace(/\s|R\$/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : NaN;
};

/** Uma meta na aba Metas: o real de hoje contra ela, o valor, a subida e o teto (se houver) e ligar/desligar. */
function LinhaDaMeta({ m }: { m: MetaMedida }) {
  const { meta } = m;
  const inicial = { valor: String(meta.valorMeta), subida: meta.subidaMensal === null ? "" : String(meta.subidaMensal), teto: meta.teto === null ? "" : String(meta.teto), ativa: meta.ativa };
  const [c, setC] = useState(inicial);
  const { aviso, gravando, rodar } = useAcao();
  const mudou = JSON.stringify(c) !== JSON.stringify(inicial);
  const comSubida = meta.indicador === "mensalidade_ativa" || meta.subidaMensal !== null;
  const doRecebido = meta.indicador === "recebido_mes";
  return (
    <li data-meta={meta.id} data-ativa={meta.ativa || undefined}>
      <form
        className="gs-meta"
        aria-label={`Meta ${m.nome} (${meta.sala})`}
        onSubmit={(e) => {
          e.preventDefault();
          const valor = numeroDoCampo(c.valor);
          const subida = numeroDoCampo(c.subida);
          const teto = numeroDoCampo(c.teto);
          rodar(() => salvarMeta(meta.id, { valorMeta: valor ?? NaN, ativa: c.ativa, subidaMensal: comSubida ? subida : meta.subidaMensal, teto: comSubida ? teto : meta.teto }), "Meta salva.");
        }}
      >
        <p className="gs-meta-topo">
          <strong>{m.nome}</strong> <span>{meta.sentido === "minimo" ? "mínimo" : "máximo"} · {meta.periodo === "dia" ? "dia" : meta.periodo === "semana" ? "semana" : "mês"}</span>
        </p>
        <p className="gs-meta-agora" data-dentro={m.fora === null ? undefined : String(m.fora === 0)}>
          Hoje: <b>{m.textoReal}</b> / {m.textoAlvo} {m.fora === null ? "" : m.fora === 0 ? "✓ dentro" : `✗ ${Math.round(m.fora * 100)}% fora`}
        </p>
        <div className="pb-dupla">
          <label>
            {doRecebido ? "Valor (0 = a mensalidade ativa)" : comSubida ? "Valor no início" : "Valor"}
            <input value={c.valor} onChange={(e) => setC({ ...c, valor: e.target.value })} inputMode="decimal" />
          </label>
          <label className="gs-ativa">
            <input type="checkbox" checked={c.ativa} onChange={(e) => setC({ ...c, ativa: e.target.checked })} /> Ativa
          </label>
        </div>
        {comSubida && (
          <div className="pb-dupla">
            <label>
              Sobe por mês
              <input value={c.subida} onChange={(e) => setC({ ...c, subida: e.target.value })} inputMode="decimal" placeholder="Sem subida" />
            </label>
            <label>
              Até (teto)
              <input value={c.teto} onChange={(e) => setC({ ...c, teto: e.target.value })} inputMode="decimal" placeholder="Sem teto" />
            </label>
          </div>
        )}
        <div className="pb-salvar">
          <button type="submit" disabled={!mudou || gravando}>
            Salvar meta
          </button>
          <AvisoDaAcao aviso={aviso} />
        </div>
      </form>
    </li>
  );
}

/** Aba "Metas" da minha mesa: as metas de cada sala, para mudar sem código. */
export function AbaDeMetas({ metas }: { metas: MetaMedida[] }) {
  if (!metas.length) return <p className="pb-vazio">Nenhuma meta no banco ainda: a tabela das metas está vazia ou não foi criada.</p>;
  const salas = [...new Set(metas.map((m) => m.meta.sala))];
  return (
    <section className="gs-metas" aria-label="Metas">
      <p className="pb-vazio">A cor de cada sala vem destas metas: verde com todas dentro, amarela com alguma fora por até 20%, vermelha com alguma fora por mais de 20% ou chat parado há 14 dias. As metas do dia (Aquisição) não mudam a cor da sala: viram o selo de cada agente.</p>
      {salas.map((s) => (
        <div key={s} className="pb-secao">
          <h3>{s}</h3>
          <ul className="gs-lista">
            {metas
              .filter((m) => m.meta.sala === s)
              .map((m) => (
                <LinhaDaMeta key={m.meta.id} m={m} />
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
