"use client";

import { useState } from "react";
import { gerarHashSenha, problemaDaSenhaNova } from "@/lib/senha";

/**
 * PROVISÓRIO: tela de primeira configuração sem acabamento.
 *
 * A senha é transformada em código aqui, no aparelho. Os campos não têm
 * `name` e o formulário não tem destino: nada do que é digitado é enviado.
 */
export function PrimeiraConfiguracao({ outrasPendencias }: { outrasPendencias: { nome: string; motivo: string }[] }) {
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  async function gerar(evento: React.FormEvent) {
    evento.preventDefault();
    setCodigo(null);
    const problema = problemaDaSenhaNova(senha) ?? (senha !== confirmacao ? "As duas senhas não são iguais." : null);
    if (problema) return setErro(problema);
    setErro(null);
    setGerando(true);
    try {
      setCodigo(await gerarHashSenha(senha));
    } catch {
      setErro("Este navegador não conseguiu gerar o código. Abra o endereço com https.");
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="font-display text-xl font-semibold">Defina a senha do escritório</h1>
      <form onSubmit={gerar} className="flex flex-col gap-3">
        <label htmlFor="nova-senha">Senha nova</label>
        <input id="nova-senha" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} className="rounded-cartao border border-linha bg-fundo-suave p-3" />
        <label htmlFor="confirmar-senha">Repita a senha</label>
        <input id="confirmar-senha" type="password" autoComplete="new-password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} className="rounded-cartao border border-linha bg-fundo-suave p-3" />
        <p role="alert" className="min-h-6 text-alerta">{erro}</p>
        <button type="submit" disabled={gerando} className="rounded-full bg-petroleo px-4 py-3 font-semibold text-sobre-petroleo">
          {gerando ? "Gerando…" : "Gerar código"}
        </button>
      </form>
      {codigo && (
        <div>
          <p>Cole este código na Vercel, na variável ESCRITORIO_SENHA_HASH, e publique de novo:</p>
          <output data-codigo className="block break-all rounded-cartao bg-superficie-escura p-3 font-mono text-sm">{codigo}</output>
        </div>
      )}
      {outrasPendencias.length > 0 && (
        <ul className="text-tinta-suave">
          {outrasPendencias.map((p) => (
            <li key={p.nome}>
              {p.nome}: {p.motivo}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
