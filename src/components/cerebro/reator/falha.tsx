import type { FalhaGeral } from "@/lib/tipos";

/** Quando o Reator não pôde ser lido: o aviso fica no lugar dos blocos, e a Rede neural continua a um toque. */
export function TelaDeFalhaCurta({ falha }: { falha: FalhaGeral }) {
  return (
    <div className="reator-falha" role="alert">
      <p className="rf-titulo">{falha.titulo}</p>
      {falha.detalhes.map((d) => (
        <p key={d}>{d}</p>
      ))}
      <p>Toque em Atualizar, no alto, para tentar de novo.</p>
    </div>
  );
}
