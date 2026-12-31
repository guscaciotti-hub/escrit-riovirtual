// Teste de ponta a ponta do Escritório Virtual.
//
// Sobe o site já compilado contra um banco de mentira e percorre o caminho
// inteiro com navegador de verdade. As partes são independentes (cada uma tem
// o próprio site e o próprio banco) e rodam ao mesmo tempo, até o limite de
// SIMULTANEAS: com mais, a máquina fica lenta a ponto de mudar o que se mede.
// Nenhum dado real é usado: todos os números daqui são exemplos ilustrativos.
//
// Uso:  npm run build && npm run test:e2e
//       npm run test:e2e -- principal voltar     (só algumas partes)
// Precisa do Playwright com Chromium instalado na máquina.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import path from "node:path";
import { CAPTURAS, RAIZ, criarPlacar } from "./apoio.mjs";
import { principal } from "./principal.mjs";
import { entrada } from "./entrada.mjs";
import { barraDeRolagem, janelas, nomesCompridos } from "./janelas.mjs";
import { voltar, peloLink, dataLenta } from "./reabrir.mjs";
import { falhaParcial, falhaTotal, bancoMudo } from "./falhas.mjs";
import { semInternet, semInternetCaminhos, semInternetLarguras } from "./sem-internet.mjs";
import { aberturaCortada, corteNaLeitura, telaDeErro, wifiSemInternet } from "./conexao-cortada.mjs";
import { cerebroConteudo, escritorio, salas } from "./etapa2.mjs";
import { reator } from "./reator.mjs";
import { james } from "./james.mjs";
import { reuniao } from "./reuniao.mjs";
import { desempenho } from "./desempenho.mjs";
import { curvaAbc } from "./curva-abc.mjs";
import { linkedin } from "./linkedin.mjs";
import { instagram } from "./instagram.mjs";
import { painelAquisicao } from "./painel-aquisicao.mjs";
import { metaDoDia } from "./meta-do-dia.mjs";
import { vigiaGasto } from "./vigia-gasto.mjs";
import { placaFinanceira } from "./placa-financeira.mjs";
import { visaoDirecao } from "./visao-direcao.mjs";
import { leitorReunioes } from "./leitor-reunioes.mjs";
import { grupoClientes } from "./grupo-clientes.mjs";
import { saudeClientes } from "./saude-clientes.mjs";

const PARTES = {
  principal,
  entrada,
  janelas,
  "nomes-compridos": nomesCompridos,
  "barra-de-rolagem": barraDeRolagem,
  voltar,
  "pelo-link": peloLink,
  "data-lenta": dataLenta,
  "falha-parcial": falhaParcial,
  "falha-total": falhaTotal,
  "banco-mudo": bancoMudo,
  "sem-internet": semInternet,
  "sem-internet-caminhos": semInternetCaminhos,
  "sem-internet-larguras": semInternetLarguras,
  "corte-na-leitura": corteNaLeitura,
  "abertura-cortada": aberturaCortada,
  "wifi-sem-internet": wifiSemInternet,
  "tela-de-erro": telaDeErro,
  salas,
  "cerebro-conteudo": cerebroConteudo,
  escritorio,
  reator,
  james,
  reuniao,
  desempenho,
  "curva-abc": curvaAbc,
  linkedin,
  instagram,
  "painel-aquisicao": painelAquisicao,
  "meta-do-dia": metaDoDia,
  "vigia-gasto": vigiaGasto,
  "placa-financeira": placaFinanceira,
  "visao-direcao": visaoDirecao,
  "leitor-reunioes": leitorReunioes,
  "grupo-clientes": grupoClientes,
  "saude-clientes": saudeClientes,
};
const PRIMEIRA_PORTA = 4310;
const SIMULTANEAS = availableParallelism() * 2;

const pedidas = process.argv.slice(2);
const desconhecidas = pedidas.filter((nome) => !(nome in PARTES));
if (desconhecidas.length > 0) {
  console.error(`Parte desconhecida: ${desconhecidas.join(", ")}. As partes são: ${Object.keys(PARTES).join(", ")}.`);
  process.exit(2);
}
if (!existsSync(path.join(RAIZ, ".next/BUILD_ID"))) {
  console.error("Rode `npm run build` antes deste teste.");
  process.exit(2);
}

const { chromium } = createRequire(import.meta.url)("playwright");
const lancado = await chromium.launch();
// A página Cérebro abre no Reator; as partes antigas testam a Rede neural, então
// todo contexto já começa com essa escolha guardada. Quem testa o Reator pede
// { vista: "reator" }.
const navegador = new Proxy(lancado, {
  get(alvo, nome) {
    if (nome !== "newContext") return Reflect.get(alvo, nome, alvo);
    return async ({ vista = "rede", ...opcoes } = {}) => {
      const contexto = await alvo.newContext(opcoes);
      if (vista === "rede") await contexto.addInitScript(() => localStorage.setItem("ev-cerebro-vista", "rede"));
      return contexto;
    };
  },
});
const inicio = Date.now();
const fila = Object.entries(PARTES)
  .filter(([nome]) => pedidas.length === 0 || pedidas.includes(nome))
  .map(([nome, rodar], i) => ({ nome, rodar, porta: PRIMEIRA_PORTA + i * 2 })); // duas portas por parte: http e https
const placares = [];
async function esvaziarFila() {
  for (let parte = fila.shift(); parte; parte = fila.shift()) {
    const placar = criarPlacar(parte.nome);
    const comecou = Date.now();
    try {
      await parte.rodar({ chromium, navegador, placar, porta: parte.porta });
    } catch (erro) {
      placar.interrompe(erro);
    }
    console.log(`\n=== ${parte.nome} (${((Date.now() - comecou) / 1000).toFixed(1)} s)${placar.texto()}`);
    placares.push(placar);
  }
}
await Promise.all(Array.from({ length: SIMULTANEAS }, esvaziarFila));
await navegador.close();

const falhas = placares.flatMap((p) => p.falhas());
console.log(`\n${placares.reduce((soma, p) => soma + p.total(), 0)} conferências passaram, ${falhas.length} falharam, em ${((Date.now() - inicio) / 1000).toFixed(1)} s. Capturas em ${CAPTURAS}`);
if (falhas.length > 0) console.log("Falharam:\n  - " + falhas.join("\n  - "));
// Sai na hora: as respostas que o banco de mentira ainda seguraria não interessam mais.
process.exit(falhas.length > 0 ? 1 : 0);
