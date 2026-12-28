"use client";

import Link from "next/link";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import {
  IconArrowLeft,
  IconChartBar,
  IconCheck,
  IconClipboardCheck,
  IconClipboardText,
  IconExternalLink,
  IconLink,
  IconMessageCircle,
  IconMessages,
  IconPencil,
  IconPlus,
  IconTable,
  IconTrash,
  IconWorld,
  IconX,
} from "@tabler/icons-react";
import { Moldura } from "@/components/moldura/moldura";
import { cx, plural } from "@/components/comum/classes";
import { linhaDeResumo, NOME_TIPO_REGISTRO, pendencias, resumoParaDirecao } from "@/lib/sala-texto";
import type { ItemSala, LinkSala, SalaCompleta, TipoItem, TipoLink } from "@/lib/tipos";
import {
  adicionarItem,
  adicionarLink,
  apagarItem,
  apagarLink,
  decidirItem,
  editarItem,
  marcarResolvido,
  mudarEstado,
  mudarEtapa,
  type Resultado,
} from "@/server/salas-acoes";

/** Roda uma ação de gravar e guarda o erro, se houver. */
function useAcao() {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  function rodar(acao: () => Promise<Resultado>, depois?: () => void) {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (r.ok) depois?.();
        else setErro(r.erro);
      } catch (e) {
        // O redirecionamento para a entrada (sessão vencida) segue adiante.
        if (typeof e === "object" && e !== null && "digest" in e) throw e;
        setErro("Não foi possível gravar. Confira a internet e tente de novo.");
      }
    });
  }
  return { pendente, erro, rodar };
}

function Erro({ texto }: { texto: string | null }) {
  return texto ? (
    <p role="alert" className="sl-erro">
      {texto}
    </p>
  ) : null;
}

const ESTADOS = ["aberta", "parcial", "fechada"] as const;
const ETAPAS = [
  ["ideia", "ideia"],
  ["em_teste", "em teste"],
  ["validado", "validado"],
  ["pausado", "pausado"],
  ["abandonado", "abandonado"],
] as const;

/**
 * Uma sala: resumo no topo, os quatro blocos (o que existe, o que foi
 * decidido, o que falta decidir e a linha do tempo) e os links. Tudo se edita
 * na própria tela; cada mudança grava no banco e a sala é lida de novo.
 */
export function Sala({ sala, hora, atualizando, aoAtualizar }: { sala: SalaCompleta; hora: string; atualizando: boolean; aoAtualizar: () => void }) {
  const existe = sala.itens.filter((i) => i.tipo === "dentro");
  const decidido = sala.itens.filter((i) => i.tipo === "definido");
  const falta = sala.itens.filter((i) => i.tipo === "falta");
  const participantes = sala.itens.filter((i) => i.tipo === "participante");
  const abertas = pendencias(sala.itens).length;

  return (
    <Moldura secao="salas" leitura={{ hora, esperando: atualizando, aoAtualizar }}>
      <main className="pagina sl" data-sala-aberta={sala.id}>
        <Link href="/salas" className="sl-voltar">
          <IconArrowLeft className="ico" aria-hidden="true" />
          Salas
        </Link>
        <p className="sobre">Sala</p>
        <h1 className="pagina-titulo">{sala.nome}</h1>
        {sala.canal && <p className="sala-canal">{sala.canal}</p>}
        <p className="sl-resumo" data-resumo>
          {linhaDeResumo(sala)}
        </p>
        <div className="sl-topo">
          <span className={cx("selo", abertas > 0 && "selo-pendencia")} data-pendencias={abertas}>
            {abertas === 0 ? "nenhuma pendência" : plural(abertas, "pendência", "pendências")}
          </span>
          <Estado salaId={sala.id} estado={sala.estado} />
        </div>
        <EtapaDaSala salaId={sala.id} etapa={sala.etapa} />
        <LevarParaDirecao sala={sala} />

        <Participantes salaId={sala.id} itens={participantes} />
        <Links salaId={sala.id} links={sala.links} />

        <Bloco titulo="O que existe" tipo="dentro" salaId={sala.id} itens={existe} vazio="Nada anotado ainda." />
        <Bloco titulo="O que foi decidido" tipo="definido" salaId={sala.id} itens={decidido} vazio="Nenhuma decisão ainda." />
        <Bloco titulo="O que falta decidir" tipo="falta" salaId={sala.id} itens={falta} vazio="Nada pendente." />
        <LinhaDoTempo sala={sala} />
      </main>
    </Moldura>
  );
}

function Estado({ salaId, estado }: { salaId: number; estado: SalaCompleta["estado"] }) {
  const { pendente, erro, rodar } = useAcao();
  return (
    <div className="sl-estado">
      <div role="group" aria-label="Estado da sala" className="sl-segmentos">
        {ESTADOS.map((e) => (
          <button key={e} type="button" aria-pressed={e === estado} disabled={pendente} onClick={() => e !== estado && rodar(() => mudarEstado(salaId, e))}>
            {e}
          </button>
        ))}
      </div>
      <Erro texto={erro} />
    </div>
  );
}

/** Etapa da frente de trabalho: aparece no balão do boneco, no Escritório. */
function EtapaDaSala({ salaId, etapa }: { salaId: number; etapa: SalaCompleta["etapa"] }) {
  const { pendente, erro, rodar } = useAcao();
  return (
    <div className="sl-estado sl-etapa">
      <span className="sl-etapa-rotulo">Etapa</span>
      <div role="group" aria-label="Etapa da sala" className="sl-segmentos">
        {ETAPAS.map(([valor, nome]) => (
          <button key={valor} type="button" data-etapa={valor} aria-pressed={valor === etapa} disabled={pendente} onClick={() => valor !== etapa && rodar(() => mudarEtapa(salaId, valor))}>
            {nome}
          </button>
        ))}
      </div>
      <Erro texto={erro} />
    </div>
  );
}

/** Copia para a área de transferência um resumo da sala, para colar no chat de Direção. */
function LevarParaDirecao({ sala }: { sala: SalaCompleta }) {
  const [copiado, setCopiado] = useState<"sim" | "falhou" | null>(null);
  async function copiar() {
    const texto = resumoParaDirecao(sala, window.location.href);
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("sim");
    } catch {
      // Navegador sem acesso à área de transferência: copia pelo caminho antigo.
      const campo = document.createElement("textarea");
      campo.value = texto;
      campo.setAttribute("readonly", "");
      campo.style.position = "fixed";
      campo.style.opacity = "0";
      document.body.append(campo);
      campo.select();
      const deu = document.execCommand("copy");
      campo.remove();
      setCopiado(deu ? "sim" : "falhou");
    }
    setTimeout(() => setCopiado(null), 4000);
  }
  return (
    <div className="sl-direcao">
      <button type="button" className="botao-principal" onClick={copiar}>
        {copiado === "sim" ? <IconClipboardCheck className="ico" aria-hidden="true" /> : <IconClipboardText className="ico" aria-hidden="true" />}
        Levar para a Direção
      </button>
      <span role="status" className="sl-copiado">
        {copiado === "sim" ? "Resumo copiado. Cole no chat de Direção." : copiado === "falhou" ? "Não deu para copiar neste navegador." : ""}
      </span>
    </div>
  );
}

function Participantes({ salaId, itens }: { salaId: number; itens: ItemSala[] }) {
  const [editando, setEditando] = useState(false);
  return (
    <section className="sl-participantes" aria-label="Participantes">
      <span className="sl-rotulo">Participantes</span>
      <ul>
        {itens.map((i) => (
          <li key={i.id} className="selo">
            {i.texto}
            {editando && <BotaoApagarItem item={i} />}
          </li>
        ))}
        {itens.length === 0 && !editando && <li className="sl-vazio">ninguém anotado</li>}
      </ul>
      <button type="button" className="sl-icone" aria-label={editando ? "Parar de editar participantes" : "Editar participantes"} aria-pressed={editando} onClick={() => setEditando(!editando)}>
        {editando ? <IconCheck className="ico" aria-hidden="true" /> : <IconPencil className="ico" aria-hidden="true" />}
      </button>
      {editando && <NovoItem salaId={salaId} tipo="participante" rotulo="Nome do participante" />}
    </section>
  );
}

const ICONE_LINK: Record<TipoLink, ReactNode> = {
  site: <IconWorld className="ico" aria-hidden="true" />,
  chat: <IconMessages className="ico" aria-hidden="true" />,
  campanha: <IconChartBar className="ico" aria-hidden="true" />,
  planilha: <IconTable className="ico" aria-hidden="true" />,
  outro: <IconLink className="ico" aria-hidden="true" />,
};
const NOME_TIPO_LINK: Record<TipoLink, string> = { site: "Site", chat: "Chat do Claude", campanha: "Campanha", planilha: "Planilha", outro: "Outro" };

function Links({ salaId, links }: { salaId: number; links: LinkSala[] }) {
  const [editando, setEditando] = useState(false);
  return (
    <section className="sl-bloco sl-links" aria-labelledby={`links-${salaId}`}>
      <div className="sl-bloco-cabeca">
        <h2 id={`links-${salaId}`}>Links</h2>
        <button type="button" className="sl-icone" aria-label={editando ? "Parar de editar links" : "Editar links"} aria-pressed={editando} onClick={() => setEditando(!editando)}>
          {editando ? <IconCheck className="ico" aria-hidden="true" /> : <IconPencil className="ico" aria-hidden="true" />}
        </button>
      </div>
      {links.length === 0 && !editando && <p className="sl-vazio">Nenhum link ainda. Toque no lápis para adicionar.</p>}
      <ul className="sl-botoes-link">
        {links.map((l) => (
          <li key={l.id} data-link={l.id}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={`botao sl-link sl-link-${l.tipo}`}>
              {ICONE_LINK[l.tipo]}
              <span>{l.titulo}</span>
              <IconExternalLink className="ico sl-sai" aria-hidden="true" />
            </a>
            {editando && <BotaoApagarLink link={l} />}
          </li>
        ))}
      </ul>
      {editando && <NovoLink salaId={salaId} />}
    </section>
  );
}

function BotaoApagarLink({ link }: { link: LinkSala }) {
  const { pendente, erro, rodar } = useAcao();
  return (
    <>
      <button
        type="button"
        className="sl-icone sl-perigo"
        aria-label={`Remover o link ${link.titulo}`}
        disabled={pendente}
        onClick={() => window.confirm(`Remover o link "${link.titulo}"?`) && rodar(() => apagarLink(link.id))}
      >
        <IconTrash className="ico" aria-hidden="true" />
      </button>
      <Erro texto={erro} />
    </>
  );
}

function NovoLink({ salaId }: { salaId: number }) {
  const { pendente, erro, rodar } = useAcao();
  const [titulo, setTitulo] = useState("");
  const [url, setUrl] = useState("");
  const [tipo, setTipo] = useState<TipoLink>("site");
  const base = useId();
  function enviar(e: FormEvent) {
    e.preventDefault();
    rodar(
      () => adicionarLink(salaId, titulo, url, tipo),
      () => {
        setTitulo("");
        setUrl("");
      },
    );
  }
  return (
    <form className="sl-form sl-form-link" onSubmit={enviar}>
      <label htmlFor={`${base}-t`}>Nome do link</label>
      <input id={`${base}-t`} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} required placeholder="Ex.: Site da clínica" />
      <label htmlFor={`${base}-u`}>Endereço</label>
      <input id={`${base}-u`} value={url} onChange={(e) => setUrl(e.target.value)} type="url" inputMode="url" required placeholder="https://" autoCapitalize="none" spellCheck={false} />
      <label htmlFor={`${base}-k`}>Tipo</label>
      <select id={`${base}-k`} value={tipo} onChange={(e) => setTipo(e.target.value as TipoLink)}>
        {(Object.keys(NOME_TIPO_LINK) as TipoLink[]).map((t) => (
          <option key={t} value={t}>
            {NOME_TIPO_LINK[t]}
          </option>
        ))}
      </select>
      <button type="submit" className="botao" disabled={pendente}>
        <IconPlus className="ico" aria-hidden="true" />
        {pendente ? "Adicionando…" : "Adicionar link"}
      </button>
      <Erro texto={erro} />
    </form>
  );
}

function Bloco({ titulo, tipo, salaId, itens, vazio }: { titulo: string; tipo: TipoItem; salaId: number; itens: ItemSala[]; vazio: string }) {
  const id = `bloco-${tipo}-${salaId}`;
  return (
    <section className="sl-bloco" aria-labelledby={id} data-bloco={tipo}>
      <div className="sl-bloco-cabeca">
        <h2 id={id}>{titulo}</h2>
        <span className="sl-conta">{itens.length}</span>
      </div>
      {itens.length === 0 ? (
        <p className="sl-vazio">{vazio}</p>
      ) : (
        <ul className="sl-itens">
          {itens.map((i) => (
            <Item key={i.id} item={i} salaId={salaId} />
          ))}
        </ul>
      )}
      <NovoItem salaId={salaId} tipo={tipo} rotulo={tipo === "falta" ? "Nova questão para decidir" : tipo === "definido" ? "Nova decisão" : "Novo item"} />
    </section>
  );
}

function Item({ item, salaId }: { item: ItemSala; salaId: number }) {
  const [modo, setModo] = useState<"ver" | "editar" | "decidir">("ver");
  const { pendente, erro, rodar } = useAcao();
  const falta = item.tipo === "falta";

  return (
    <li className={cx("sl-item", falta && item.resolvido && "resolvido")} data-item={item.id}>
      {modo === "editar" ? (
        <EditarTexto inicial={item.texto} rotulo="Editar item" aoSalvar={(t, depois) => rodar(() => editarItem(item.id, t), depois)} aoCancelar={() => setModo("ver")} pendente={pendente} />
      ) : (
        <>
          {falta && (
            <button
              type="button"
              className="sl-marca"
              role="checkbox"
              aria-checked={item.resolvido}
              aria-label={item.resolvido ? "Desmarcar resolvido" : "Marcar como resolvido"}
              disabled={pendente}
              onClick={() => rodar(() => marcarResolvido(item.id, !item.resolvido))}
            >
              {item.resolvido && <IconCheck className="ico" aria-hidden="true" />}
            </button>
          )}
          <p className="sl-texto">{item.texto}</p>
          <div className="sl-acoes">
            {falta && !item.resolvido && (
              <button type="button" className="sl-decidir" onClick={() => setModo(modo === "decidir" ? "ver" : "decidir")} aria-expanded={modo === "decidir"}>
                Decidir
              </button>
            )}
            <button type="button" className="sl-icone" aria-label="Editar item" onClick={() => setModo("editar")}>
              <IconPencil className="ico" aria-hidden="true" />
            </button>
            <BotaoApagarItem item={item} />
          </div>
        </>
      )}
      {modo === "decidir" && (
        <EditarTexto
          inicial=""
          rotulo="Qual foi a decisão?"
          longo
          botao="Registrar decisão"
          aoSalvar={(t, depois) => rodar(() => decidirItem(salaId, item.id, item.texto, t), depois)}
          aoCancelar={() => setModo("ver")}
          pendente={pendente}
        />
      )}
      <Erro texto={erro} />
    </li>
  );
}

function BotaoApagarItem({ item }: { item: ItemSala }) {
  const { pendente, erro, rodar } = useAcao();
  return (
    <>
      <button
        type="button"
        className="sl-icone sl-perigo"
        aria-label={`Apagar: ${item.texto}`}
        disabled={pendente}
        onClick={() => window.confirm(`Apagar "${item.texto}"?`) && rodar(() => apagarItem(item.id))}
      >
        {item.tipo === "participante" ? <IconX className="ico" aria-hidden="true" /> : <IconTrash className="ico" aria-hidden="true" />}
      </button>
      <Erro texto={erro} />
    </>
  );
}

function EditarTexto({
  inicial,
  rotulo,
  aoSalvar,
  aoCancelar,
  pendente,
  longo = false,
  botao = "Salvar",
}: {
  inicial: string;
  rotulo: string;
  aoSalvar: (texto: string, depois: () => void) => void;
  aoCancelar: () => void;
  pendente: boolean;
  longo?: boolean;
  botao?: string;
}) {
  const [texto, setTexto] = useState(inicial);
  const id = useId();
  function enviar(e: FormEvent) {
    e.preventDefault();
    aoSalvar(texto, aoCancelar);
  }
  return (
    <form className="sl-form" onSubmit={enviar}>
      <label htmlFor={id} className="so-leitor">
        {rotulo}
      </label>
      <textarea id={id} value={texto} onChange={(e) => setTexto(e.target.value)} rows={longo ? 3 : 2} maxLength={2000} required autoFocus placeholder={rotulo} />
      <div className="sl-form-botoes">
        <button type="submit" className="botao" disabled={pendente}>
          <IconCheck className="ico" aria-hidden="true" />
          {pendente ? "Gravando…" : botao}
        </button>
        <button type="button" className="sl-cancelar" onClick={aoCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function NovoItem({ salaId, tipo, rotulo }: { salaId: number; tipo: TipoItem; rotulo: string }) {
  const { pendente, erro, rodar } = useAcao();
  const [texto, setTexto] = useState("");
  const id = useId();
  function enviar(e: FormEvent) {
    e.preventDefault();
    rodar(() => adicionarItem(salaId, tipo, texto), () => setTexto(""));
  }
  return (
    <form className="sl-novo" onSubmit={enviar}>
      <label htmlFor={id} className="so-leitor">
        {rotulo}
      </label>
      <input id={id} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} required placeholder={rotulo} />
      <button type="submit" className="sl-icone sl-mais" aria-label={`Adicionar: ${rotulo}`} disabled={pendente}>
        <IconPlus className="ico" aria-hidden="true" />
      </button>
      <Erro texto={erro} />
    </form>
  );
}

function LinhaDoTempo({ sala }: { sala: SalaCompleta }) {
  const id = `tempo-${sala.id}`;
  return (
    <section className="sl-bloco" aria-labelledby={id} data-bloco="registros">
      <div className="sl-bloco-cabeca">
        <h2 id={id}>Linha do tempo</h2>
        <span className="sl-conta">{sala.registros.length}</span>
      </div>
      {sala.registros.length === 0 ? (
        <p className="sl-vazio">Nenhum registro ainda. As decisões tomadas aqui e o que os chats gravarem aparecem nesta linha.</p>
      ) : (
        <ol className="sl-tempo">
          {sala.registros.map((r) => (
            <li key={r.id} className={`sl-registro r-${r.tipo}`} data-registro={r.id}>
              <div className="sl-registro-cabeca">
                <span className="selo">
                  <IconMessageCircle className="ico" aria-hidden="true" />
                  {NOME_TIPO_REGISTRO[r.tipo]}
                </span>
                <span className="sl-quando">{r.quando}</span>
              </div>
              <p className="sl-texto">{r.texto}</p>
              {r.origem && <p className="sl-origem">{r.origem}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
