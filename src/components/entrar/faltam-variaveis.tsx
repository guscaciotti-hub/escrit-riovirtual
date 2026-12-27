/** Aviso de que falta configurar o servidor. Mostra só nomes de variáveis e explicações, nunca valores. */
export function FaltamVariaveis({ pendencias }: { pendencias: { nome: string; motivo: string }[] }) {
  return (
    <>
      <h1 className="entrada-titulo">Falta ligar o banco</h1>
      <p className="entrada-apoio">
        A senha já está guardada, mas o escritório ainda não consegue ler o banco. Na Vercel, abra o projeto, entre em <b>Settings → Environment Variables</b> e confira:
      </p>
      <section className="passos">
        <ul className="pendencias">
          {pendencias.map((p) => (
            <li key={p.nome}>
              <code>{p.nome}</code>
              <span>{p.motivo}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="entrada-apoio">Depois de salvar, publique de novo (em Deployments, Redeploy) e recarregue esta página.</p>
    </>
  );
}
