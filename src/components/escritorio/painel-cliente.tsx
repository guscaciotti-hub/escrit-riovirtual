"use client";

import { useState, useTransition, type ClipboardEvent } from "react";
import { IconX } from "@tabler/icons-react";
import type { ClienteNaSala } from "@/lib/escritorio";
import type { MembroDoGrupo } from "@/lib/grupos-clientes";
import { formatarDinheiro } from "@/lib/formato";
import type { CorDaSaude, SaudeDoCliente } from "@/lib/saude-clientes";
import { marcarSaudeDoCliente, salvarLogoDoCliente } from "@/server/escritorio-acoes";
import { Registros } from "./paineis";

/** Lado maior do logo guardado: a cabeça do boneco mostra 16 px, 64 dá folga para telas densas. */
const LADO = 64;

/** Reduz uma imagem colada para LADO px e devolve em base64 (webp, ou png se o navegador não fizer webp). */
async function reduzir(arquivo: Blob): Promise<string> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO / Math.max(bitmap.width, bitmap.height));
  const tela = document.createElement("canvas");
  tela.width = Math.max(1, Math.round(bitmap.width * escala));
  tela.height = Math.max(1, Math.round(bitmap.height * escala));
  tela.getContext("2d")?.drawImage(bitmap, 0, 0, tela.width, tela.height);
  bitmap.close();
  const webp = tela.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp") ? webp : tela.toDataURL("image/png");
}

/** Um campo só: colar um link (https) ou uma imagem. Guarda sozinho. */
function CampoDoLogo({ id }: { id: string }) {
  const [valor, setValor] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [gravando, iniciar] = useTransition();
  const guardar = (logo: string) =>
    iniciar(async () => {
      const r = await salvarLogoDoCliente(id, logo);
      setAviso(r.ok ? { ok: true, texto: "Logo guardado." } : { ok: false, texto: r.erro });
      if (r.ok) setValor("");
    });
  const guardarTexto = (t: string) => {
    const limpo = t.trim();
    if (!limpo) return;
    if (!/^https:\/\/\S+$/i.test(limpo)) return setAviso({ ok: false, texto: "Cole um link que comece com https:// ou uma imagem." });
    guardar(limpo);
  };
  const aoColar = (e: ClipboardEvent<HTMLInputElement>) => {
    const imagem = [...e.clipboardData.items].find((i) => i.kind === "file" && i.type.startsWith("image/"))?.getAsFile();
    if (imagem) {
      e.preventDefault();
      setAviso({ ok: true, texto: "Reduzindo a imagem…" });
      reduzir(imagem).then(guardar, () => setAviso({ ok: false, texto: "Não deu para ler essa imagem." }));
      return;
    }
    const texto = e.clipboardData.getData("text");
    if (texto) {
      e.preventDefault();
      setValor(texto.trim());
      guardarTexto(texto);
    }
  };
  return (
    <div className="pb-link-campo pc-logo-campo">
      <label>
        <span>Colar logo (link ou imagem)</span>
        <input
          type="text"
          inputMode="url"
          placeholder="https://… ou cole a imagem"
          value={valor}
          disabled={gravando}
          onChange={(e) => setValor(e.target.value)}
          onPaste={aoColar}
          onBlur={() => guardarTexto(valor)}
          onKeyDown={(e) => e.key === "Enter" && guardarTexto(valor)}
        />
      </label>
      {aviso && (
        <span role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
          {aviso.texto}
        </span>
      )}
    </div>
  );
}

const CORES: CorDaSaude[] = ["verde", "amarelo", "vermelho"];

/** O semáforo de saúde do cliente (sala Retenção): todos os sinais e a marcação manual, que vale acima do automático até ser tirada. */
function SaudeDoClienteNoPainel({ id, saude }: { id: string; saude: SaudeDoCliente }) {
  const [cor, setCor] = useState<CorDaSaude>(saude.marcacao?.cor ?? "vermelho");
  const [motivo, setMotivo] = useState(saude.marcacao?.motivo ?? "");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [gravando, iniciar] = useTransition();
  const gravar = (c: CorDaSaude | null) =>
    iniciar(async () => {
      const r = await marcarSaudeDoCliente(id, c, c ? motivo : "");
      setAviso(r.ok ? { ok: true, texto: c ? "Marcação guardada." : "Marcação tirada: vale o automático." } : { ok: false, texto: r.erro });
    });
  return (
    <section className="pc-saude" data-saude-cliente={id} data-cor={saude.cor}>
      <h3>Saúde</h3>
      <p className="pc-saude-cor">
        <span className="saude-selo" data-cor={saude.cor} data-manual={saude.marcacao ? true : undefined}>
          {saude.cor}
        </span>{" "}
        <span data-saude-motivo>{saude.cor === "verde" && !saude.marcacao ? "Tudo certo" : saude.motivo}</span>
        {saude.marcacao && saude.automatica !== saude.cor && <small> · automático: {saude.automatica}</small>}
      </p>
      <h4>Sinais automáticos</h4>
      {saude.sinais.length ? (
        <ul className="pc-sinais" data-sinais>
          {saude.sinais.map((x, i) => (
            <li key={i} data-cor={x.cor}>
              {x.texto}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pc-sem-sinais">Nenhum sinal: verde.</p>
      )}
      {saude.avisos.length > 0 && (
        <ul className="pc-avisos" data-avisos-saude>
          {saude.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      <h4>Marcação manual</h4>
      {saude.marcacao ? (
        <p data-marcacao>
          {saude.marcacao.cor}
          {saude.marcacao.motivo ? ` · ${saude.marcacao.motivo}` : ""}
          {saude.marcacao.quando ? ` (desde ${saude.marcacao.quando})` : ""}: vale acima do automático até você tirar.
        </p>
      ) : (
        <p className="pc-sem-sinais">Sem marcação: vale o automático.</p>
      )}
      <div className="pc-marcar" role="group" aria-label="Cor da marcação manual">
        {CORES.map((c) => (
          <button key={c} type="button" data-marcar={c} data-cor={c} aria-pressed={cor === c} disabled={gravando} onClick={() => setCor(c)}>
            {c}
          </button>
        ))}
      </div>
      <label className="pb-link-campo">
        <span>Motivo</span>
        <input type="text" maxLength={200} placeholder="ex.: insatisfeito" value={motivo} disabled={gravando} onChange={(e) => setMotivo(e.target.value)} />
      </label>
      <div className="pc-marcar-acoes">
        <button type="button" className="botao-principal" data-salvar-marcacao disabled={gravando} onClick={() => gravar(cor)}>
          Guardar marcação
        </button>
        {saude.marcacao && (
          <button type="button" className="botao" data-tirar-marcacao disabled={gravando} onClick={() => gravar(null)}>
            Tirar marcação
          </button>
        )}
      </div>
      {aviso && (
        <span role="status" className={aviso.ok ? "pb-ok" : "pb-erro"}>
          {aviso.texto}
        </span>
      )}
    </section>
  );
}

const NOME_DA_COR_DA_SAUDE = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho" } as const;
/** "2027-01-10" → "10/01" */
const diaMesCurto = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

/** Um grupo de clientes (uma conversa só): cada cliente com o MRR, a fatura do mês aberto e o status, como no painel. */
function MembrosDoGrupo({ membros }: { membros: MembroDoGrupo[] }) {
  return (
    <section className="pc-grupo" data-membros-do-grupo aria-label="Clientes do grupo">
      <h3 className="pd-titulo">Clientes do grupo ({membros.length})</h3>
      <ul className="pf-lista">
        {membros.map((m) => (
          <li key={m.id} data-membro={m.id} data-vencida={m.fatura?.vencida || undefined}>
            <span>
              {m.saude && <i className="bolinha-saude" data-cor={m.saude.cor} title={`saúde ${NOME_DA_COR_DA_SAUDE[m.saude.cor]}: ${m.saude.motivo}`} aria-hidden="true" />} {m.nome}
            </span>
            <strong>{m.mensalidade === null ? "—" : formatarDinheiro(m.mensalidade)}</strong>
            <small>
              {m.fatura ? `fatura ${formatarDinheiro(m.fatura.valor)} · vence ${diaMesCurto(m.fatura.vencimento)} · ${m.fatura.estado}${m.fatura.vencida ? " · vencida" : ""}` : "sem fatura no mês aberto"} · {m.status}
            </small>
          </li>
        ))}
      </ul>
      <p className="pd-motivo">O humor do grupo é a leitura mais recente de qualquer um deles (uma conversa só). A saúde do boneco é a do cliente em pior situação.</p>
    </section>
  );
}

/** O painel de um cliente da sala Clientes: dados da tabela clientes (só leitura) e o que o Cérebro registrou sobre ele. */
export function PainelDoCliente({ cliente, aoFechar }: { cliente: ClienteNaSala; aoFechar: () => void }) {
  return (
    <div className="painel-boneco painel-cliente" data-painel-cliente={cliente.id}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Clientes e Retenção · cadeira {cliente.posicao}</p>
          <h2>
            <span className="logo-cliente pc-logo" data-logo={cliente.logo ? "imagem" : "iniciais"} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {cliente.logo ? <img src={cliente.logo} alt="" referrerPolicy="no-referrer" /> : cliente.iniciais}
            </span>{" "}
            {cliente.nome}
          </h2>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <dl className="pc-dados">
        <div>
          <dt>Mensalidade</dt>
          <dd data-mensalidade>{cliente.mensalidade === null ? "—" : formatarDinheiro(cliente.mensalidade)}</dd>
        </div>
        <div>
          <dt>Faixa</dt>
          <dd data-faixa-cliente={cliente.faixa}>
            {cliente.faixa}
            {cliente.prePago && <small className="pc-pre-pago"> · pré-pago</small>}
          </dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd data-tempo>{cliente.tempo ? `${cliente.tempo} (desde ${cliente.desde})` : "sem data de entrada"}</dd>
        </div>
        <div>
          <dt>Origem</dt>
          <dd data-origem>{cliente.origem ?? "—"}</dd>
        </div>
      </dl>
      {cliente.grupo && <MembrosDoGrupo membros={cliente.grupo.membros} />}
      {cliente.saude && !cliente.grupo && <SaudeDoClienteNoPainel key={`${cliente.saude.marcacao?.cor ?? ""}|${cliente.saude.marcacao?.motivo ?? ""}`} id={cliente.id} saude={cliente.saude} />}
      <Registros titulo="Últimos registros do Cérebro" lista={cliente.ultimos} vazio="Nenhum registro sobre este cliente ainda." />
      {!cliente.grupo && <CampoDoLogo key={cliente.id} id={cliente.id} />}
    </div>
  );
}
