import { Carregando } from "@/components/comum/carregando";
import { Moldura, type Secao } from "./moldura";

/** A página enquanto a primeira leitura não chega: a faixa do topo e o aviso de espera. */
export function EsperaDaLeitura({ secao, cheia }: { secao?: Secao; cheia?: boolean }) {
  return (
    <Moldura secao={secao} cheia={cheia} leitura={{ esperando: true }}>
      <main className="espera">
        <Carregando />
      </main>
    </Moldura>
  );
}
