"use client";

import { use, useCallback, useState } from "react";
import { codigoDoErro } from "./codigo-do-erro";
import { useReleitura } from "./use-releitura";

/** A promessa derivada de cada leitura. `use` precisa receber sempre a mesma, a cada desenho. */
const derivadas = new WeakMap<Promise<unknown>, Promise<unknown>>();

/** A leitura, ou null quando a conexão caiu antes de ela chegar inteira. Erro do servidor continua sendo erro. */
function inteiraOuNada<T>(enviada: Promise<T>): Promise<T | null> {
  let derivada = derivadas.get(enviada) as Promise<T | null> | undefined;
  if (!derivada) {
    derivada = new Promise((resolver, rejeitar) => {
      enviada.then(resolver, (erro) => (codigoDoErro(erro) ? rejeitar(erro) : resolver(null)));
    });
    derivadas.set(enviada, derivada);
  }
  return derivada;
}

/**
 * A leitura do banco que está na tela.
 *
 * O servidor manda a página na hora e a leitura depois, quando o banco
 * responde. Se a conexão cai nesse meio-tempo, a última leitura fica na tela e
 * outra é pedida (ver use-releitura.ts), em vez de a página inteira virar erro.
 *
 * @param enviada a leitura como o servidor manda: uma promessa que a página passa sem esperar
 * @returns `leitura` é null só quando a conexão caiu antes de a primeira chegar
 */
export function useLeitura<T extends object>(enviada: Promise<T>) {
  const chegou = use(inteiraOuNada(enviada));
  const [ultima, setUltima] = useState(chegou);
  if (chegou !== null && chegou !== ultima) setUltima(chegou);
  const leitura = chegou ?? ultima;

  // Uma parte da leitura pode vir mais tarde ainda (a data das tabelas grandes) e ser cortada sozinha.
  const [semOFim, setSemOFim] = useState<T | null>(null);
  const aoCortar = useCallback(() => setSemOFim(leitura), [leitura]);

  const cortada = chegou === null ? enviada : semOFim === leitura ? leitura : null;
  const { atualizando, atualizar } = useReleitura(leitura, cortada);
  return { leitura, atualizando, atualizar, aoCortar };
}
