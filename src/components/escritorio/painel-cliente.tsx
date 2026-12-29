"use client";

import { useState, useTransition, type ClipboardEvent } from "react";
import { IconX } from "@tabler/icons-react";
import type { ClienteNaSala } from "@/lib/escritorio";
import { formatarDinheiro } from "@/lib/formato";
import { salvarLogoDoCliente } from "@/server/escritorio-acoes";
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

/** O painel de um cliente da sala Clientes: dados da tabela clientes (só leitura) e o que o Cérebro registrou sobre ele. */
export function PainelDoCliente({ cliente, aoFechar }: { cliente: ClienteNaSala; aoFechar: () => void }) {
  return (
    <div className="painel-boneco painel-cliente" data-painel-cliente={cliente.id}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Clientes · cadeira {cliente.posicao}</p>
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
      <Registros titulo="Últimos registros do Cérebro" lista={cliente.ultimos} vazio="Nenhum registro sobre este cliente ainda." />
      <CampoDoLogo key={cliente.id} id={cliente.id} />
    </div>
  );
}
