"use client";

import { useState, useTransition, type ReactNode } from "react";
import { IconExternalLink, IconLink, IconX } from "@tabler/icons-react";
import { FRASE_DO_TERMOMETRO, ordenarBonecos, SALAS_DO_ESCRITORIO, type BlocoDoEscritorio, type ContagemDePropostas, type DesempenhoDePropostas, type DesempenhoLinkedIn, type ContagemLinkedIn, type DesempenhoInstagram, type ContagemInstagram, type MetaDoDia, type Boneco as BonecoDoVigia, type DesempenhoGoogle, type ContagemGoogle, SITES_DO_AB, type NumerosDaPlataforma, type Termometro, META_DE_VOLUME, MINIMO_PARA_TAXA, type Boneco, type Desempenho, type OrdemDoPainel, type Quadro2027, type RegistroCurto } from "@/lib/escritorio";
import { NOME_TIPO_REGISTRO } from "@/lib/sala-texto";
import type { Etapa } from "@/lib/tipos";
import { criarBoneco, darDono, salvarCadastro, salvarLinkDoChat, tirarBoneco, type CadastroDoBoneco } from "@/server/escritorio-acoes";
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

export function Registros({ titulo, lista, vazio }: { titulo: string; lista: RegistroCurto[]; vazio: string }) {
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
/** Sem link do chat: um ícone que abre um campo só; colar o endereço já guarda. */
function LinkDoChat({ id, atual = null }: { id: number; atual?: string | null }) {
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(atual ?? "");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [gravando, iniciar] = useTransition();
  const guardar = (endereco: string) => {
    const t = endereco.trim();
    if (!/^https?:\/\/\S+$/i.test(t)) return setAviso(t ? { ok: false, texto: "Cole um endereço que comece com https://" } : null);
    iniciar(async () => {
      const r = await salvarLinkDoChat(id, t);
      setAviso(r.ok ? { ok: true, texto: "Link guardado." } : { ok: false, texto: r.erro });
    });
  };
  if (!aberto)
    return (
      <button type="button" className="pb-link-icone" onClick={() => setAberto(true)} aria-label={atual ? "Trocar o link do chat" : "Colar o link do chat"} title={atual ? "Trocar o link do chat" : "Colar o link do chat"} data-editar-link>
        <IconLink size={16} aria-hidden="true" />
      </button>
    );
  return (
    <div className="pb-link-campo">
      <input
        type="url"
        inputMode="url"
        autoFocus
        aria-label="Link do chat"
        placeholder="Cole o endereço do chat"
        value={valor}
        disabled={gravando}
        onChange={(e) => setValor(e.target.value)}
        onPaste={(e) => {
          const colado = e.clipboardData.getData("text");
          if (colado) {
            e.preventDefault();
            setValor(colado.trim());
            guardar(colado);
          }
        }}
        onBlur={() => valor.trim() && guardar(valor)}
        onKeyDown={(e) => e.key === "Enter" && guardar(valor)}
      />
      {aviso && (
        <span role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
          {aviso.texto}
        </span>
      )}
    </div>
  );
}

const taxa = (c: ContagemDePropostas) => (c.enviadas ? `${Math.round((c.respondidas / c.enviadas) * 100)}%` : "—");
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** O termômetro de performance de um boneco da Aquisição: 7 e 30 dias, e a frase pela cor. */
function TabelaDoTermometro({ t }: { t: Termometro }) {
  const linhas: [string, (c: ContagemDePropostas) => string][] = [
    ["Enviadas", (c) => String(c.enviadas)],
    ["Respondidas", (c) => String(c.respondidas)],
    ["Calls", (c) => String(c.calls)],
    ["Fechadas", (c) => String(c.fechadas)],
    ["R$ fechado por mês", (c) => reais(c.reais)],
    ["Taxa de resposta", taxa],
  ];
  return (
    <section className="pb-termometro" data-termometro-painel={t.estado}>
      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Indicador" />
            <th scope="col">7 dias</th>
            <th scope="col">30 dias</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(([nome, f]) => (
            <tr key={nome}>
              <th scope="row">{nome}</th>
              <td>{f(t.d7)}</td>
              <td>{f(t.d30)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pb-termometro-frase" data-frase={t.estado}>
        <i className="termometro" data-termometro={t.estado} aria-hidden="true" /> {FRASE_DO_TERMOMETRO[t.estado]}
      </p>
    </section>
  );
}

const NOME_DA_COR: Record<string, string> = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho", aprendendo: "aprendendo" };

/** O painel de desempenho do Agente de Propostas: Workana | 99Freelas | Total. */
function PainelDeDesempenho({ d }: { d: DesempenhoDePropostas }) {
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const linhas: { nome: string; f: (p: NumerosDaPlataforma) => ReactNode; cor?: (p: NumerosDaPlataforma) => string | undefined; dado: string }[] = [
    { nome: "Enviadas hoje", f: (p) => p.hoje.enviadas, dado: "enviadas-hoje" },
    { nome: "Enviadas 7 dias", f: (p) => p.d7.enviadas, dado: "enviadas-7" },
    { nome: "Enviadas 30 dias", f: (p) => p.d30.enviadas, dado: "enviadas-30" },
    {
      nome: "Com PDF",
      f: (p) => (
        <>
          {p.d30.comPdf} <small>({pct(p.d30.comPdf, p.d30.enviadas)})</small>
        </>
      ),
      cor: (p) => p.pdf ?? undefined,
      dado: "com-pdf",
    },
    { nome: "Respondidas", f: (p) => p.d30.respondidas, dado: "respondidas" },
    { nome: "Calls", f: (p) => p.d30.calls, dado: "calls" },
    { nome: "Fechadas", f: (p) => p.d30.fechadas, dado: "fechadas" },
    { nome: "R$ fechado/mês", f: (p) => reais(p.d30.reais), dado: "reais" },
    { nome: "Em aberto", f: (p) => p.emAberto, dado: "em-aberto" },
    { nome: "Caixas verificadas 30 dias", f: (p) => p.caixas.d30, dado: "caixas" },
    {
      nome: "Taxa de resposta",
      f: (p) => (
        <>
          <i className="termometro" data-termometro={p.estadoDaTaxa} aria-hidden="true" /> {p.taxa === null ? "—" : `${Math.round(p.taxa * 100)}%`}
        </>
      ),
      cor: (p) => p.estadoDaTaxa,
      dado: "taxa",
    },
  ];
  const maior = Math.max(1, ...d.porDia.map((p) => p.enviadas));
  return (
    <section className="pb-desempenho" data-desempenho>
      <div className="pd-rodadas">
        {d.rodadas.map((r) => (
          <div key={r.plataforma} className="pd-rodada" data-rodada={r.ultima ? (r.ultima.problema ? "problema" : "ok") : "nenhuma"} data-rodada-de={r.plataforma}>
            <p className="pd-titulo">Última rodada · {r.plataforma}</p>
            {r.ultima ? (
              <p>
                <strong>{r.ultima.quando}</strong> · {r.ultima.texto}
              </p>
            ) : (
              <p>Nenhuma “Rodada automática:” ainda.</p>
            )}
            <p className="pd-caixa" data-caixa-de={r.plataforma}>
              <span>Última checagem de caixa:</span> {r.ultimaCaixa ? <><strong>{r.ultimaCaixa.quando}</strong> · {r.ultimaCaixa.texto}</> : "nenhuma “Caixa verificada:” ainda."}
            </p>
          </div>
        ))}
      </div>

      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Indicador" />
            {d.plataformas.map((p) => (
              <th key={p.nome} scope="col">
                {p.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.dado} data-linha={l.dado}>
              <th scope="row">{l.nome}</th>
              {d.plataformas.map((p) => (
                <td key={p.nome} data-cor={l.cor?.(p)}>
                  {l.f(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pd-nota">
        Da linha “Com PDF” para baixo: últimos 30 dias. Com PDF: meta de 100% na 99Freelas. Taxa de resposta: meta de 10%; cinza com menos de {MINIMO_PARA_TAXA} enviadas (aprendendo). A plataforma vem do texto do registro.
      </p>

      <dl className="pd-metas">
        <div data-volume={d.estadoDoVolume}>
          <dt>Volume na semana (total) · meta {META_DE_VOLUME}+</dt>
          <dd>
            <span className="pd-bolinha" data-cor={d.estadoDoVolume} aria-hidden="true" /> {d.daSemana} {d.daSemana === 1 ? "proposta" : "propostas"}
            <small> {NOME_DA_COR[d.estadoDoVolume]}</small>
          </dd>
        </div>
      </dl>

      <figure className="pd-grafico" data-grafico>
        <figcaption>Enviadas por dia, últimos 14 dias</figcaption>
        <div className="pd-barras" role="img" aria-label={d.porDia.map((p) => `${p.dia}: ${p.enviadas}`).join(", ")}>
          {d.porDia.map((p, i) => (
            <div key={p.dia} className="pd-barra" data-hoje={i === d.porDia.length - 1 || undefined} title={`${p.dia}: ${p.enviadas}`}>
              <span className="pd-valor">{p.enviadas || ""}</span>
              <span className="pd-coluna" style={{ height: `${(p.enviadas / maior) * 100}%` }} />
              <span className="pd-dia">{i % 2 === 1 || i === d.porDia.length - 1 ? p.dia.slice(0, 2) : ""}</span>
            </div>
          ))}
        </div>
      </figure>
    </section>
  );
}

/** O painel do Agente Google Ads: a última rodada com os números dela, Hoje | 7 dias | 30 dias | Total e o placar do A/B. */
function PainelDoGoogle({ d }: { d: DesempenhoGoogle }) {
  const colunas: { nome: string; c: ContagemGoogle }[] = [
    { nome: "Hoje", c: d.hoje },
    { nome: "7 dias", c: d.d7 },
    { nome: "30 dias", c: d.d30 },
    { nome: "Total", c: d.total },
  ];
  const inteiros = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const centavos = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
  const num = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR"));
  const linhas: { nome: string; dado: string; f: (c: ContagemGoogle) => ReactNode }[] = [
    { nome: "Leads", dado: "leads", f: (c) => c.leads },
    { nome: "Qualificados", dado: "qualificados", f: (c) => c.qualificados },
    { nome: "Calls", dado: "calls", f: (c) => c.calls },
    { nome: "Fechadas", dado: "fechadas", f: (c) => c.fechadas },
    { nome: "R$ fechado/mês", dado: "reais", f: (c) => inteiros(c.reais) },
  ];
  const r = d.ultima;
  const n = d.numeros;
  const placar = (c: ContagemGoogle) => {
    const [e, g] = [c.porSite.Evoluze, c.porSite.Gustavo];
    if (!e.leads && !g.leads) return "sem leads ainda";
    if (e.qualificados !== g.qualificados) return `${e.qualificados > g.qualificados ? "Evoluze" : "Gustavo"} na frente em qualificados`;
    if (e.leads !== g.leads) return `${e.leads > g.leads ? "Evoluze" : "Gustavo"} na frente em leads`;
    return "empate";
  };
  return (
    <section className="pb-desempenho pd-linkedin" data-desempenho data-google>
      <p className="pd-campanha" data-campanha={d.campanha?.estado ?? "sem-status"}>
        <span className="pd-selo-campanha">{d.campanha ? (d.campanha.estado === "ativa" ? "Campanha ativa" : "Campanha pausada") : "Status da campanha: sem registro"}</span>
        {d.campanha && <small> desde o registro de {d.campanha.quando}</small>}
      </p>
      <p className="pd-leitura" data-ultima-leitura>
        Última leitura: {d.ultimaLeitura ? <><strong>{d.ultimaLeitura.quando}</strong> · {d.ultimaLeitura.texto}</> : "nenhum registro ainda."}
      </p>
      <div className="pd-rodadas">
        <div className="pd-rodada" data-rodada={r ? (r.problema ? "problema" : "ok") : "nenhuma"} data-rodada-de="Google Ads">
          <p className="pd-titulo">Última rodada · Google Ads</p>
          {r ? (
            <p>
              <strong>{r.quando}</strong> · {r.texto}
            </p>
          ) : (
            <p>Nenhuma “Rodada automática: Google Ads” ainda.</p>
          )}
        </div>
      </div>

      <dl className="pd-numeros-google" data-numeros-google>
        {[
          ["Gasto", centavos(n?.gasto ?? null)],
          ["Cliques", num(n?.cliques ?? null)],
          ["CPC", centavos(n?.cpc ?? null)],
          ["Leads", num(n?.leads ?? null)],
          ["Qualificados", num(n?.qualificados ?? null)],
          ["CPL", centavos(n?.cpl ?? null)],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} data-numero={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      <p className="pd-nota">Números da última rodada, como vieram no texto (— quando a rodada não traz).</p>

      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Indicador" />
            {colunas.map((c) => (
              <th key={c.nome} scope="col">
                {c.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.dado} data-linha={l.dado}>
              <th scope="row">{l.nome}</th>
              {colunas.map((c) => (
                <td key={c.nome}>{l.f(c.c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <section className="pd-ab" data-placar-ab aria-label="Placar do A/B">
        <p className="pd-titulo">Placar do A/B · Evoluze x Gustavo</p>
        <table>
          <thead>
            <tr>
              <th scope="col">Site</th>
              <th scope="col">Leads 7d</th>
              <th scope="col">Qualif. 7d</th>
              <th scope="col">Leads</th>
              <th scope="col">Qualif.</th>
            </tr>
          </thead>
          <tbody>
            {SITES_DO_AB.map((site) => (
              <tr key={site} data-site={site}>
                <th scope="row">{site}</th>
                <td>{d.d7.porSite[site].leads}</td>
                <td>{d.d7.porSite[site].qualificados}</td>
                <td>{d.total.porSite[site].leads}</td>
                <td>{d.total.porSite[site].qualificados}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="pd-nota" data-placar-resumo>
          No total: {placar(d.total)}. O site vem do texto de “Lead recebido:” e “Lead qualificado:” (Evoluze ou Gustavo).
        </p>
      </section>
    </section>
  );
}

const COR_DO_VIGIA = { vermelho: "Estourando teto", amarelo: "Saldo baixo", cinza: "Sem teto definido", verde: "Dentro" } as const;
const reaisDoVigia = (v: number | null) => (v === null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

/** Vigia de Gasto: quantas contas em cada cor, a última sincronização e a lista por cliente. Só mostra. */
function PainelDoVigia({ v }: { v: NonNullable<BonecoDoVigia["vigia"]> }) {
  if ("erro" in v)
    return (
      <p className="pd-aviso" role="alert" data-vigia-erro>
        {v.erro}
      </p>
    );
  return (
    <section className="pd-vigia" data-vigia-painel aria-label="Vigia de Gasto">
      <ul className="pd-vigia-cores">
        {(["vermelho", "amarelo", "cinza", "verde"] as const).map((c) => (
          <li key={c} data-cor={c} data-vigia-cor={c}>
            <strong>{v.porCor[c]}</strong> {COR_DO_VIGIA[c]}
          </li>
        ))}
      </ul>
      <p className="pd-motivo" data-vigia-sync>
        Última sincronização do painel: {v.ultimaSincronizacao ?? "nunca"}
        {v.dadosAte && <> · gasto até {v.dadosAte}</>}
      </p>
      {v.desatualizado && (
        <p className="pd-aviso" role="alert" data-vigia-desatualizado>
          Dados desatualizados: mais de 24 h sem sincronizar.
        </p>
      )}
      <p className="pd-motivo">
        Teto: o cadastro do painel de tráfego, por plataforma e o total geral de cada cliente. Projeção = gasto do mês + ritmo dos últimos 7 dias até o fim do mês (nos 3 primeiros dias, sem gasto no mês ainda, aguarda os dados do mês). O gasto do Google ainda não chega ao banco: o teto dele aparece, mas não dá para comparar, e o total soma só a Meta. Saldo: o status que o painel grava em cada sincronização (sem saldo ou saldo baixo para o orçamento diário), com a recarga sugerida.
      </p>
      {v.avisoDoSaldo && (
        <p className="pd-motivo" data-vigia-aviso-saldo>
          {v.avisoDoSaldo}
        </p>
      )}
      {!v.avisoDoSaldo && v.saldoVerificadoEm && (
        <p className="pd-motivo" data-vigia-saldo-verificado>
          Saldo: status da sincronização do painel, verificado em {v.saldoVerificadoEm}.
        </p>
      )}
      {v.avisoDosTetos && (
        <p className="pd-aviso" role="alert" data-vigia-aviso-tetos>
          {v.avisoDosTetos}
        </p>
      )}
      <ol className="pd-vigia-contas">
        {v.contas.map((c) => (
          <li key={c.conta} data-vigia-conta={c.conta} data-cor={c.cor}>
            <p className="pd-vigia-topo">
              <span className="pd-selo-vigia" data-vigia-selo>{c.saldoStatus === "esgotado" && c.cor === "vermelho" ? "Sem saldo" : COR_DO_VIGIA[c.cor]}</span> <strong>{c.nome}</strong>
            </p>
            <table className="pd-vigia-tabela" data-vigia-plataformas>
              <thead>
                <tr>
                  <th scope="col"></th>
                  <th scope="col">Gasto do mês</th>
                  <th scope="col">Projeção</th>
                  <th scope="col">Teto</th>
                </tr>
              </thead>
              <tbody>
                {c.plataformas.map((p) => (
                  <tr key={p.plataforma} data-vigia-plataforma={p.plataforma} data-estourou={p.estourou || undefined}>
                    <th scope="row">{p.plataforma}</th>
                    <td>{p.gastoMes === null ? "não sincronizado" : reaisDoVigia(p.gastoMes)}</td>
                    <td>{c.aguardandoMes && p.plataforma === "Meta" ? <span data-vigia-aguardando>aguardando dados do mês</span> : reaisDoVigia(p.projecao)}</td>
                    <td>{reaisDoVigia(p.teto)}</td>
                  </tr>
                ))}
                <tr data-vigia-plataforma="total" data-estourou={(!c.aguardandoMes && c.teto !== null && c.projecao > c.teto) || undefined}>
                  <th scope="row">Total</th>
                  <td>{reaisDoVigia(c.gastoMes)}</td>
                  <td>{c.aguardandoMes ? <span data-vigia-aguardando>aguardando dados do mês</span> : reaisDoVigia(c.projecao)}</td>
                  <td>{reaisDoVigia(c.teto)}</td>
                </tr>
              </tbody>
            </table>
            <dl>
              <div><dt>Saldo</dt><dd>{c.saldo === null ? "cartão" : reaisDoVigia(c.saldo)}</dd></div>
              <div><dt>Recarregar</dt><dd data-vigia-recarga>{c.recarga === null ? "—" : reaisDoVigia(c.recarga)}</dd></div>
            </dl>
            {c.motivos.length > 0 && <p className="pd-motivo">{c.motivos.join(" · ")}</p>}
          </li>
        ))}
      </ol>
      {v.semGastoSincronizado.length > 0 && (
        <p className="pd-motivo" data-vigia-sem-gasto>
          Com teto e sem conta Meta (gasto do Google ainda não sincronizado): {v.semGastoSincronizado.join(", ")}.
        </p>
      )}
    </section>
  );
}

const NOME_DO_ESTADO_DO_DIA = { aguardando: "Aguardando roda", andamento: "Em andamento", batida: "Meta batida", parcial: "Parcial", nao: "Não bateu" } as const;

/** A meta do dia do agente: selo, feito/meta, motivo, resposta sem retorno, as ações de hoje e os 7 dias. */
function MetaDoDiaNoPainel({ m }: { m: MetaDoDia }) {
  return (
    <section className="pd-meta-dia" data-meta-dia-painel data-estado={m.estado} aria-label="Meta do dia">
      <p className="pd-meta-dia-topo">
        <span className="pd-selo-dia" data-estado={m.estado}>
          {NOME_DO_ESTADO_DO_DIA[m.estado]}
        </span>
        <strong data-feito-meta>
          {m.feito}/{m.meta}
        </strong>{" "}
        <span>{m.unidade} {m.estado === "andamento" ? "até agora" : "hoje"}</span>
      </p>
      {(m.estado === "parcial" || m.estado === "nao") && (
        <p className="pd-motivo" data-motivo>
          Motivo: {m.motivo ?? "motivo não informado pelo agente"}
        </p>
      )}
      {m.respostasSemRetorno.length > 0 && (
        <p className="pd-aviso" role="alert" data-resposta-sem-retorno>
          Resposta sem retorno: {m.respostasSemRetorno.join(", ")}
        </p>
      )}
      <ol className="pd-semana" aria-label="Últimos 7 dias">
        {m.semana.map((d) => (
          <li key={d.dia} data-dia={d.dia} data-estado={d.estado} title={`${d.dia}: ${NOME_DO_ESTADO_DO_DIA[d.estado]} · ${d.feito}/${m.meta}`}>
            <i aria-hidden="true" />
            <small>{d.dia.slice(0, 2)}</small>
            <span className="sr-only">
              {d.dia}: {NOME_DO_ESTADO_DO_DIA[d.estado]}, {d.feito} de {m.meta}
            </span>
          </li>
        ))}
      </ol>
      <details className="pd-acoes" open={m.acoes.length > 0 && m.acoes.length <= 12}>
        <summary>Ações de hoje ({m.acoes.length})</summary>
        {m.acoes.length ? (
          <ol data-acoes-hoje>
            {m.acoes.map((a, i) => (
              <li key={i}>
                <time>{a.hora}</time> {a.texto}
              </li>
            ))}
          </ol>
        ) : (
          <p className="pb-vazio">Nada registrado hoje ainda.</p>
        )}
      </details>
    </section>
  );
}

/** O painel do Agente LinkedIn Parceiros: Hoje | 7 dias | 30 dias | Total, as taxas e a última rodada. */
function PainelDoLinkedIn({ d }: { d: DesempenhoLinkedIn }) {
  const colunas: { nome: string; c: ContagemLinkedIn }[] = [
    { nome: "Hoje", c: d.hoje },
    { nome: "7 dias", c: d.d7 },
    { nome: "30 dias", c: d.d30 },
    { nome: "Total", c: d.total },
  ];
  const reaisInteiros = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  // os toques só aparecem quando algum registro diz o toque
  const comToques = d.total.toques.some(Boolean);
  const linhas: { nome: string; dado: string; f: (c: ContagemLinkedIn) => ReactNode }[] = [
    { nome: "Convites", dado: "convites", f: (c) => c.convites },
    { nome: "Aceites", dado: "aceites", f: (c) => c.aceites },
    { nome: "Mensagens", dado: "mensagens", f: (c) => c.mensagens },
    ...(comToques ? ([0, 1, 2] as const).map((k) => ({ nome: `· toque ${k + 1}`, dado: `toque-${k + 1}`, f: (c: ContagemLinkedIn) => c.toques[k] })) : []),
    { nome: "PDFs", dado: "pdfs", f: (c) => c.pdfs },
    { nome: "Respostas", dado: "respostas", f: (c) => c.respostas },
    { nome: "Calls", dado: "calls", f: (c) => c.calls },
    { nome: "Fechadas", dado: "fechadas", f: (c) => c.fechadas },
    { nome: "R$ fechado/mês", dado: "reais", f: (c) => reaisInteiros(c.reais) },
  ];
  const pct = (t: number | null) => (t === null ? "—" : `${Math.round(t * 100)}%`);
  const r = d.ultima;
  return (
    <section className="pb-desempenho pd-linkedin" data-desempenho data-linkedin>
      <div className="pd-rodadas">
        <div className="pd-rodada" data-rodada={r ? (r.problema ? "problema" : "ok") : "nenhuma"} data-rodada-de="LinkedIn">
          <p className="pd-titulo">Última rodada · LinkedIn</p>
          {r ? (
            <p>
              <strong>{r.quando}</strong> · {r.texto}
            </p>
          ) : (
            <p>Nenhuma “Rodada automática: LinkedIn” ainda.</p>
          )}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Indicador" />
            {colunas.map((c) => (
              <th key={c.nome} scope="col">
                {c.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.dado} data-linha={l.dado}>
              <th scope="row">{l.nome}</th>
              {colunas.map((c) => (
                <td key={c.nome}>{l.f(c.c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="pd-metas pd-taxas">
        <div data-taxa="aceite">
          <dt>Taxa de aceite · aceites ÷ convites · meta 15%</dt>
          <dd>
            <i className="termometro" data-termometro={d.estadoDoAceite} aria-hidden="true" /> {pct(d.taxaDeAceite)} <small>{NOME_DA_COR[d.estadoDoAceite]}</small>
          </dd>
        </div>
        <div data-taxa="resposta">
          <dt>Taxa de resposta · respostas ÷ aceites · meta 15%</dt>
          <dd>
            <i className="termometro" data-termometro={d.estadoDaResposta} aria-hidden="true" /> {pct(d.taxaDeResposta)} <small>{NOME_DA_COR[d.estadoDaResposta]}</small>
          </dd>
        </div>
        <div data-taxa="call">
          <dt>Call · calls ÷ respostas</dt>
          <dd>{pct(d.taxaDeCall)}</dd>
        </div>
      </dl>
      <p className="pd-nota">Taxas sobre o total. Cinza: menos de {MINIMO_PARA_TAXA} na base (aprendendo). Perdidas no total: {d.total.perdidas}.</p>
    </section>
  );
}

/** O painel do Agente Muse Instagram: Hoje | 7 dias | 30 dias | Total, Odonto × Outras, as taxas e a última rodada. */
function PainelDoInstagram({ d }: { d: DesempenhoInstagram }) {
  const colunas: { nome: string; c: ContagemInstagram }[] = [
    { nome: "Hoje", c: d.hoje },
    { nome: "7 dias", c: d.d7 },
    { nome: "30 dias", c: d.d30 },
    { nome: "Total", c: d.total },
  ];
  const reaisInteiros = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const linhas: { nome: string; dado: string; f: (c: ContagemInstagram) => ReactNode }[] = [
    { nome: "Abordagens", dado: "abordagens", f: (c) => c.abordagens },
    { nome: "· Odonto", dado: "abordagens-odonto", f: (c) => c.porSegmento.odonto },
    { nome: "· Outras", dado: "abordagens-outras", f: (c) => c.porSegmento.outras },
    { nome: "Respostas", dado: "respostas", f: (c) => c.respostas },
    { nome: "· Odonto", dado: "respostas-odonto", f: (c) => c.respostasPorSegmento.odonto },
    { nome: "· Outras", dado: "respostas-outras", f: (c) => c.respostasPorSegmento.outras },
    { nome: "Diagnósticos", dado: "diagnosticos", f: (c) => c.diagnosticos },
    { nome: "Fechadas", dado: "fechadas", f: (c) => c.fechadas },
    { nome: "Sem interesse", dado: "sem-interesse", f: (c) => c.semInteresse },
    { nome: "R$ fechado/mês", dado: "reais", f: (c) => reaisInteiros(c.reais) },
  ];
  const pct = (t: number | null) => (t === null ? "—" : `${Math.round(t * 100)}%`);
  const t = d.total;
  const porSegmento = (seg: "odonto" | "outras") => (t.porSegmento[seg] ? t.respostasPorSegmento[seg] / t.porSegmento[seg] : null);
  const r = d.ultima;
  return (
    <section className="pb-desempenho pd-linkedin" data-desempenho data-instagram>
      <div className="pd-rodadas">
        <div className="pd-rodada" data-rodada={r ? (r.problema ? "problema" : "ok") : "nenhuma"} data-rodada-de="Instagram">
          <p className="pd-titulo">Última rodada · Instagram</p>
          {r ? (
            <p>
              <strong>{r.quando}</strong> · {r.texto}
            </p>
          ) : (
            <p>Nenhuma “Rodada automática: Instagram” ainda.</p>
          )}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Indicador" />
            {colunas.map((c) => (
              <th key={c.nome} scope="col">
                {c.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.dado} data-linha={l.dado}>
              <th scope="row">{l.nome}</th>
              {colunas.map((c) => (
                <td key={c.nome}>{l.f(c.c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="pd-metas pd-taxas">
        <div data-taxa="resposta">
          <dt>Taxa de resposta · respostas ÷ abordagens · meta 10%</dt>
          <dd>
            <i className="termometro" data-termometro={d.estadoDaResposta} aria-hidden="true" /> {pct(d.taxaDeResposta)} <small>{NOME_DA_COR[d.estadoDaResposta]}</small>
          </dd>
        </div>
        <div data-taxa="resposta-odonto">
          <dt>· Odonto</dt>
          <dd>{pct(porSegmento("odonto"))}</dd>
        </div>
        <div data-taxa="resposta-outras">
          <dt>· Outras especialidades</dt>
          <dd>{pct(porSegmento("outras"))}</dd>
        </div>
        <div data-taxa="diagnostico">
          <dt>Diagnóstico · diagnósticos ÷ respostas</dt>
          <dd>{pct(d.taxaDeDiagnostico)}</dd>
        </div>
      </dl>
      <p className="pd-nota">
        Taxas sobre o total. Cinza: menos de {MINIMO_PARA_TAXA} abordagens (aprendendo). Odonto: abordagem com dentista, implante, ortodontia ou odontologia no texto; Outras: as demais especialidades; a resposta segue o segmento da abordagem da mesma pessoa.
      </p>
    </section>
  );
}

const haDias = (d: number | null) => (d === null ? "" : d === 0 ? "hoje" : d === 1 ? "há 1 dia" : `há ${d} dias`);

/** O painel do boneco: só leitura. Etapa e desempenho vêm do James; aqui só se cola o link do chat. */
export function PainelDoBoneco({ boneco, blocos, aoFechar, aoVoltar, voltarPara = "Painel geral" }: { boneco: Boneco; blocos: BlocoDoEscritorio[]; aoFechar: () => void; aoVoltar?: () => void; voltarPara?: string }) {
  const agora = boneco.ultimos[0];
  return (
    <div className="painel-boneco" data-painel-boneco={boneco.id}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">
            {boneco.sala}
            {boneco.mesa ? ` · mesa ${boneco.mesa}` : ""}
            {boneco.bloco && boneco.bloco !== boneco.sala ? ` · ${boneco.bloco}` : ""}
          </p>
          <h2>
            <span className="luz" data-sinal={boneco.sinal ?? undefined} aria-hidden="true" /> {boneco.nome}
          </h2>
          <p className="pb-sinal" data-sinal={boneco.sinal ?? undefined}>
            {textoDoSinal(boneco)}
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

      {boneco.rodadaDeHoje !== undefined && (
        <p className={boneco.rodadaDeHoje ? "pd-rodando" : "pd-aguardando"} role="status" data-rodada-hoje={boneco.rodadaDeHoje ?? "aguardando"}>
          {boneco.rodadaDeHoje ? `Última rodada: hoje ${boneco.rodadaDeHoje}` : "Aguardando roda"}
        </p>
      )}
      {boneco.metaDoDia && <MetaDoDiaNoPainel m={boneco.metaDoDia} />}
      {boneco.vigia && <PainelDoVigia v={boneco.vigia} />}
      {boneco.termometro?.google ? <PainelDoGoogle d={boneco.termometro.google} /> : boneco.termometro?.instagram ? <PainelDoInstagram d={boneco.termometro.instagram} /> : boneco.termometro?.linkedin ? <PainelDoLinkedIn d={boneco.termometro.linkedin} /> : boneco.termometro?.desempenho ? <PainelDeDesempenho d={boneco.termometro.desempenho} /> : boneco.termometro && <TabelaDoTermometro t={boneco.termometro} />}

      {boneco.emEspera ? (
        <>
          <div className="pb-selos" data-selos>
            <span className="pb-selo pb-em-espera" data-em-espera>
              em espera
            </span>
          </div>
          <p className="pb-agora" data-ultima-ideia>
            <span>Última ideia:</span> {agora ? agora.texto : "nenhuma ideia registrada ainda."}
            {agora && <small> {agora.quando}</small>}
          </p>
        </>
      ) : (
        <>
      <p className="pb-agora" data-fazendo-agora>
        <span>Fazendo agora:</span> {agora ? agora.texto : "nenhum registro ainda."}
        {agora && <small> {haDias(boneco.diasParado)}</small>}
      </p>

      <div className="pb-selos" data-selos>
        {boneco.etapa ? (
          <span className="pb-selo" data-etapa={boneco.etapa}>
            {NOME_STATUS[boneco.etapa]}
          </span>
        ) : (
          <span className="pb-selo pb-aguardando" data-selo-etapa-vazio>
            etapa: aguardando o James
          </span>
        )}
        {boneco.desempenho ? (
          <span className="pb-selo" data-desempenho={boneco.desempenho} title={boneco.motivo ?? undefined}>
            {NOME_DESEMPENHO[boneco.desempenho]}
          </span>
        ) : (
          <span className="pb-selo pb-aguardando" data-selo-desempenho-vazio>
            desempenho: aguardando o James
          </span>
        )}
      </div>
      {boneco.desempenho && boneco.motivo && <p className="pb-motivo">{boneco.motivo}</p>}

      <Registros titulo="Pendências abertas" lista={boneco.pendencias} vazio="Nenhuma pendência." />
      <Registros titulo="Últimos registros" lista={boneco.ultimos.slice(0, 5)} vazio="Nenhum registro ainda." />

        </>
      )}

      {boneco.link ? (
        <div className="pb-abrir-linha">
          <a className="pb-abrir" href={boneco.link} target="_blank" rel="noopener noreferrer">
            Abrir chat <IconExternalLink size={16} aria-hidden="true" />
          </a>
          <LinkDoChat id={boneco.id} atual={boneco.link} />
        </div>
      ) : (
        <LinkDoChat id={boneco.id} />
      )}

      {boneco.quadro && <QuadroDoBoneco quadro={boneco.quadro} />}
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
