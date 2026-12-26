import "server-only";
import { lerAmbiente } from "./ambiente";

/** O que a tela de entrada precisa saber. Só nomes de variáveis e explicações: nunca um valor. */
export type EstadoDaEntrada =
  | { tipo: "pronto" }
  | { tipo: "definir-senha"; motivo: "ausente" | "invalida"; outrasPendencias: { nome: string; motivo: string }[] }
  | { tipo: "faltam-variaveis"; pendencias: { nome: string; motivo: string }[] };

export function estadoDaEntrada(): EstadoDaEntrada {
  const amb = lerAmbiente();
  if (amb.ok) return { tipo: "pronto" };
  const senha = amb.problemas.find((p) => p.nome === "ESCRITORIO_SENHA_HASH");
  const outras = amb.problemas.filter((p) => p.nome !== "ESCRITORIO_SENHA_HASH").map((p) => ({ nome: p.nome, motivo: p.motivo }));
  if (senha) return { tipo: "definir-senha", motivo: senha.tipo, outrasPendencias: outras };
  return { tipo: "faltam-variaveis", pendencias: outras };
}
