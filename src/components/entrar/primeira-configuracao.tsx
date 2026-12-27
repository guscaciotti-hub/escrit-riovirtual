"use client";

import { useId, useState, type FormEvent } from "react";
import { IconAlertTriangle, IconCheck, IconCopy } from "@tabler/icons-react";
import { gerarHashSenha, problemaDaSenhaNova } from "@/lib/senha";

/**
 * Primeira configuração: o dono escolhe a senha e recebe o código que vai
 * guardar na Vercel.
 *
 * A senha é transformada em código aqui, no aparelho. Os campos não têm
 * `name` e o formulário não tem destino: nada do que é digitado é enviado.
 * O servidor só conhece o código, do qual não dá para voltar à senha.
 */
export function PrimeiraConfiguracao({ codigoInvalido, outrasPendencias }: { codigoInvalido: boolean; outrasPendencias: { nome: string; motivo: string }[] }) {
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const senhaId = useId();
  const confirmacaoId = useId();

  async function gerar(evento: FormEvent) {
    evento.preventDefault();
    setCodigo(null);
    setCopiado(false);
    const problema = problemaDaSenhaNova(senha) ?? (senha !== confirmacao ? "As duas senhas não são iguais." : null);
    if (problema) return setErro(problema);
    setErro(null);
    setGerando(true);
    try {
      setCodigo(await gerarHashSenha(senha));
      // Com o código pronto, a senha não precisa mais ficar na tela.
      setSenha("");
      setConfirmacao("");
    } catch {
      setErro("Este navegador não conseguiu gerar o código. Abra o endereço com https.");
    } finally {
      setGerando(false);
    }
  }

  async function copiar() {
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
    } catch {
      setCopiado(false); // sem permissão para copiar: o código pode ser selecionado com um toque
    }
  }

  return (
    <>
      <h1 className="entrada-titulo">Crie a senha do escritório</h1>
      <p className="entrada-apoio">
        {codigoInvalido ? "O código que está guardado na Vercel não está no formato certo. Gere outro aqui e troque o valor. " : "É a primeira vez que o escritório abre. "}
        A senha vira um código aqui mesmo, no seu aparelho, e não é enviada para lugar nenhum.
      </p>
      <form onSubmit={gerar} className="entrada-form" noValidate>
        <div className="campo">
          <label htmlFor={senhaId}>Senha nova</label>
          <input id={senhaId} type="password" autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={senha} onChange={(e) => setSenha(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor={confirmacaoId}>Repita a senha</label>
          <input id={confirmacaoId} type="password" autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />
        </div>
        <p role="alert" className="aviso-erro">
          {erro && (
            <>
              <IconAlertTriangle className="ico" aria-hidden="true" />
              <span>{erro}</span>
            </>
          )}
        </p>
        <button type="submit" className="botao-principal" disabled={gerando}>
          {gerando ? "Gerando…" : "Gerar código"}
        </button>
      </form>

      {codigo && (
        <section className="passos" aria-live="polite">
          <h2>Agora guarde o código na Vercel</h2>
          <ol>
            <li>
              Copie o código:
              <output data-codigo className="codigo">
                {codigo}
              </output>
              <button type="button" className="botao" onClick={copiar}>
                {copiado ? <IconCheck className="ico" aria-hidden="true" /> : <IconCopy className="ico" aria-hidden="true" />}
                {copiado ? "Copiado" : "Copiar"}
              </button>
            </li>
            <li>
              Na Vercel, abra o projeto do escritório e entre em <b>Settings → Environment Variables</b>.
            </li>
            <li>
              Crie uma variável com o nome <code>ESCRITORIO_SENHA_HASH</code>, cole o código no valor e salve.
            </li>
            <li>
              Em <b>Deployments</b>, abra o menu do mais recente e escolha <b>Redeploy</b>.
            </li>
            <li>Quando terminar, recarregue esta página e entre com a senha.</li>
          </ol>
        </section>
      )}

      {outrasPendencias.length > 0 && (
        <section className="passos">
          <h2>Também falta na Vercel</h2>
          <ul className="pendencias">
            {outrasPendencias.map((p) => (
              <li key={p.nome}>
                <code>{p.nome}</code>
                <span>{p.motivo}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
