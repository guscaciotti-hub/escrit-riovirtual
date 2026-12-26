/** PROVISÓRIO: aviso de que falta configurar o servidor. Só nomes de variáveis, nunca valores. */
export function FaltamVariaveis({ pendencias }: { pendencias: { nome: string; motivo: string }[] }) {
  return (
    <div>
      <h1 className="font-display text-xl font-semibold">Falta configurar o escritório</h1>
      <ul className="mt-3 space-y-2 text-tinta-suave">
        {pendencias.map((p) => (
          <li key={p.nome}>
            <strong className="text-tinta">{p.nome}</strong>: {p.motivo}
          </li>
        ))}
      </ul>
    </div>
  );
}
