/**
 * Grupos de clientes na sala Clientes e Retenção: vários clientes da mesma conversa viram um boneco
 * só, SÓ na visualização (o painel e o banco não mudam).
 *
 * Para pôr outro cliente num grupo, acrescente em `membros` o id dele (clientes.id) ou o nome exato
 * como está no painel (maiúsculas e acentos não importam). O repositório é público: prefira o id.
 */
import { faixaDoValor, type ClienteNaSala } from "./escritorio.ts";
import type { CorDaSaude, SaudeDoCliente } from "./saude-clientes.ts";

export interface GrupoDeClientes {
  nome: string;
  /** clientes.id (ou o nome, como no painel) de cada cliente do grupo */
  membros: readonly string[];
}

export const GRUPOS_DE_CLIENTES: readonly GrupoDeClientes[] = [
  {
    nome: "Alt Digital",
    membros: [
      "874176cb-2377-47b2-9719-e2887db5356e",
      "40f377ac-a467-49ce-ad5a-2dfc1543e721",
      "ecc34aa9-c0cb-4e00-b4b1-8ecb0503947a",
    ],
  },
];

const chave = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export interface MembroDoGrupo {
  id: string;
  nome: string;
  mensalidade: number | null;
  /** A fatura do mês aberto no painel; null se não há. */
  fatura: { valor: number; vencimento: string | null; estado: "recebida" | "enviada" | "a enviar"; vencida: boolean } | null;
  /** O status do cliente no painel (só os ativos entram na sala). */
  status: string;
  saude?: SaudeDoCliente;
}

/**
 * Junta os membros de cada grupo (com 2 ou mais na sala) num cliente só: o MRR é a soma, a faixa
 * segue a soma e o lugar é o do membro de maior valor. Devolve a lista da sala e, para cada membro,
 * o cliente do grupo.
 */
export function agruparClientes(clientes: readonly ClienteNaSala[], grupos: readonly GrupoDeClientes[] = GRUPOS_DE_CLIENTES): { sala: ClienteNaSala[]; grupoDe: Map<string, ClienteNaSala> } {
  const grupoDe = new Map<string, ClienteNaSala>();
  const fora = new Set<string>();
  const novos: ClienteNaSala[] = [];
  for (const g of grupos) {
    const membros = clientes.filter((c) => g.membros.some((m) => m === c.id || chave(m) === chave(c.nome)));
    if (membros.length < 2) continue;
    const principal = [...membros].sort((a, b) => (b.mensalidade ?? 0) - (a.mensalidade ?? 0))[0]!;
    const soma = membros.some((m) => m.mensalidade !== null) ? membros.reduce((s, m) => s + (m.mensalidade ?? 0), 0) : null;
    const maisAntigo = membros.filter((m) => m.desde).sort((a, b) => a.desde!.split("/").reverse().join("").localeCompare(b.desde!.split("/").reverse().join("")))[0];
    const grupo: ClienteNaSala = {
      ...principal,
      nome: g.nome,
      iniciais: g.nome
        .split(/\s+/)
        .map((p) => p[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      mensalidade: soma,
      desde: maisAntigo?.desde ?? null,
      tempo: maisAntigo?.tempo ?? null,
      origem: null,
      logo: null,
      ...faixaDoValor(soma),
      ultimos: [],
      totalRegistros: 0,
      grupo: { membros: membros.map((m) => ({ id: m.id, nome: m.nome, mensalidade: m.mensalidade, fatura: null, status: "ativo" })) },
    };
    for (const m of membros) (grupoDe.set(m.id, grupo), fora.add(m.id));
    novos.push(grupo);
  }
  return { sala: [...clientes.filter((c) => !fora.has(c.id)), ...novos], grupoDe };
}

const PESO: Record<CorDaSaude, number> = { vermelho: 0, amarelo: 1, verde: 2 };
/** A saúde do grupo: a do membro em pior situação, com o nome dele no motivo. */
export function saudeDoGrupo(membros: readonly MembroDoGrupo[]): SaudeDoCliente | undefined {
  const comSaude = membros.filter((m): m is MembroDoGrupo & { saude: SaudeDoCliente } => !!m.saude);
  if (!comSaude.length) return undefined;
  const pior = [...comSaude].sort((a, b) => PESO[a.saude.cor] - PESO[b.saude.cor])[0]!;
  return { ...pior.saude, motivo: pior.saude.cor === "verde" ? pior.saude.motivo : `${pior.nome}: ${pior.saude.motivo}` };
}
