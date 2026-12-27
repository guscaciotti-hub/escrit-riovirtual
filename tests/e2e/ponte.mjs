// Uma ponte entre o navegador e o site, para estragar a conexão de verdade.
//
// O modo "sem internet" do navegador de teste não corta o que já está a
// caminho: a resposta em andamento chega inteira. Aqui o corte é no fio, como
// na troca do Wi-Fi pelo 4G ou no elevador.
import net from "node:net";

/** Abre a ponte numa porta livre e liga à porta onde está o site. O navegador usa o endereço dela, `BASE`. */
export async function criarPonte(portaDoSite) {
  let modo = "boa";
  let demora = 0;
  const abertas = new Set();

  const servidor = net.createServer((navegador) => {
    navegador.on("error", () => {});
    if (modo === "fora") return navegador.resetAndDestroy();
    if (modo === "lenta") {
      navegador.resume();
      setTimeout(() => navegador.resetAndDestroy(), demora);
      return;
    }
    const ligacao = { navegador, site: null };
    abertas.add(ligacao);
    navegador.on("close", () => {
      abertas.delete(ligacao);
      ligacao.site?.destroy();
    });
    if (modo === "muda") return navegador.resume();
    const site = net.connect(portaDoSite, "127.0.0.1");
    ligacao.site = site;
    site.on("error", () => navegador.destroy());
    site.on("close", () => modo !== "muda" && navegador.destroy());
    navegador.on("data", (dados) => modo !== "muda" && site.write(dados));
    site.on("data", (dados) => modo !== "muda" && navegador.write(dados));
  });
  await new Promise((pronto) => servidor.listen(0, "127.0.0.1", pronto));

  const cortar = () => {
    for (const { navegador } of [...abertas]) navegador.resetAndDestroy();
  };
  return {
    BASE: `http://127.0.0.1:${servidor.address().port}`,
    /** Derruba o que está a caminho e já aceita conexão nova: a troca de uma rede por outra. */
    cortar,
    /** Derruba tudo e recusa conexão nova. */
    cai() {
      modo = "fora";
      cortar();
    },
    /** A rede aceita a conexão e nunca responde: Wi-Fi ligado que não leva a lugar nenhum. */
    emudece() {
      modo = "muda";
    },
    /** Todo pedido falha, mas só depois de um tempo. */
    falhaDepoisDe(ms) {
      demora = ms;
      modo = "lenta";
      cortar();
    },
    volta() {
      const eraMuda = modo === "muda";
      modo = "boa";
      if (eraMuda) cortar(); // o que ficou preso na rede muda não volta
    },
    fechar() {
      cortar();
      return new Promise((pronto) => servidor.close(pronto));
    },
  };
}
