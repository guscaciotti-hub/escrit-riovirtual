"use client";

import { useEffect, useRef, useState } from "react";
import { IconHelp, IconX } from "@tabler/icons-react";
import { ANDARES, type Andar } from "@/lib/planta";
import { TelaDeFalha } from "@/components/comum/tela-de-falha";
import { useLeitura } from "@/components/comum/use-leitura";
import { EsperaDaLeitura } from "@/components/moldura/espera-da-leitura";
import { Moldura } from "@/components/moldura/moldura";
import type { Boneco, LeituraEscritorio } from "@/lib/escritorio";
import { PainelDaSala } from "./gerenciar";
import { Mapa } from "./mapa";
import { PainelDoBoneco, PainelGeral } from "./paineis";
import { PainelDoCliente } from "./painel-cliente";
import { moverCliente } from "@/server/escritorio-acoes";
import { PainelDaReuniao } from "./reuniao";
import { PainelDaAquisicao } from "./painel-aquisicao";

type Aberto = { tipo: "cliente"; id: string } | { tipo: "reservado"; nome: string } | { tipo: "geral" } | { tipo: "reuniao" } | { tipo: "sala"; sala: string } | { tipo: "aquisicao" } | { tipo: "boneco"; id: number; doGeral: boolean; daSala?: string; doPainelDaSala?: boolean } | null;

/** O andar compacto embaixo da Clientes: as salas de trabalho do Projetos (a Reunião fica só na aba Projetos). */
const ANDAR_COMPACTO = [["Conteúdo", "Incubadora", "Tecnologia"]];

/** Página Escritório: o mapa com um boneco por chat; tocar num boneco abre o painel dele, e a minha mesa abre o painel geral. */
export function TelaEscritorio({ enviada }: { enviada: Promise<LeituraEscritorio> }) {
  const { leitura, atualizando, atualizar } = useLeitura(enviada);
  const [aberto, setAberto] = useState<Aberto>(null);
  // a largura em peças do andar de cima: o andar de baixo usa a mesma (bonecos do mesmo tamanho)
  const [colunasDeCima, setColunasDeCima] = useState(0);
  const [naReuniao, setNaReuniao] = useState<number[]>([]);
  const [avisoDaCadeira, setAvisoDaCadeira] = useState<string | null>(null);
  const [ajuda, setAjuda] = useState(false);
  // o último andar aberto fica guardado neste aparelho
  const [andar, setAndarJa] = useState<Andar>("negocio");
  useEffect(() => {
    const guardado = localStorage.getItem("escritorio-andar");
    // só no navegador, depois de montar: no servidor não há localStorage e a primeira tela tem de bater
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (guardado === "projetos" || guardado === "negocio") setAndarJa(guardado);
  }, []);
  const setAndar = (a: Andar) => {
    setAndarJa(a);
    localStorage.setItem("escritorio-andar", a);
  };
  // com o painel da Aquisição aberto, a leitura se renova a cada minuto
  const atualizarAgora = useRef(atualizar);
  useEffect(() => {
    atualizarAgora.current = atualizar;
  });
  const painelDaSalaAberto = aberto?.tipo === "aquisicao";
  useEffect(() => {
    if (!painelDaSalaAberto) return;
    const relogio = window.setInterval(() => atualizarAgora.current(), 60_000);
    return () => window.clearInterval(relogio);
  }, [painelDaSalaAberto]);
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(null);
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);
  if (leitura === null) return <EsperaDaLeitura secao="escritorio" />;
  if (!leitura.ok) return <TelaDeFalha secao="escritorio" falha={leitura.falha} atualizando={atualizando} aoTentar={atualizar} />;

  const tocar = (b: Boneco) => setAberto(b.sala === "CEO" ? { tipo: "geral" } : { tipo: "boneco", id: b.id, doGeral: false });
  const boneco = aberto?.tipo === "boneco" ? leitura.bonecos.find((b) => b.id === aberto.id) : undefined;
  const cliente = aberto?.tipo === "cliente" ? leitura.clientes.find((c) => c.id === aberto.id) : undefined;
  const mover = async (id: string, posicao: number) => {
    const r = await moverCliente(id, posicao);
    setAvisoDaCadeira(r.ok ? null : r.erro);
    return r.ok;
  };

  return (
    <Moldura cheia secao="escritorio" leitura={{ hora: leitura.lidoEmHora, esperando: atualizando, aoAtualizar: atualizar }}>
      <main className={aberto?.tipo === "reuniao" ? "escritorio com-reuniao" : "escritorio"}>
        <div className="escritorio-topo">
        <div className="escritorio-barra">
          <div className="andares" role="group" aria-label="Andar">
            {ANDARES.map((a) => (
              <button key={a.id} type="button" data-andar-botao={a.id} aria-pressed={andar === a.id} onClick={() => setAndar(a.id)}>
                {a.nome}
              </button>
            ))}
          </div>
          <button type="button" className="ajuda-botao" aria-expanded={ajuda} aria-controls="escritorio-ajuda" aria-label="Como usar o escritório" onClick={() => setAjuda(!ajuda)}>
            <IconHelp size={18} aria-hidden="true" />
          </button>
          {ajuda && (
            <div className="escritorio-ajuda" id="escritorio-ajuda" role="note">
              <p className="mapa-dica">Toque num boneco para abrir o painel dele; na sua mesa (CEO) abre o painel geral; no nome de uma sala ou no selo do canto, vê os números e gerencia quem senta nela; na sala Clientes, cada boneco é um cliente ativo (toque para ver, arraste para trocar de cadeira); na mesa da sala de Reunião (andar Projetos), convoca uma reunião.</p>
              <p className="escritorio-legenda">
                <span className="bolinha" data-saude="verde" /> registro nos últimos 7 dias
                <span className="bolinha" data-saude="amarelo" /> 7 a 13 dias parado
                <span className="bolinha" data-saude="vermelho" /> 14 dias ou mais, ou nunca gravou
                <span className="zzz-amostra" data-sinal="parado">zzz</span> dormindo
                <span className="ligacao-amostra" aria-hidden="true" /> salas que se citam
              </p>
              <p className="escritorio-legenda">
                <i className="termometro" data-termometro="verde" aria-hidden="true" /> termômetro da Aquisição (verde: fechou; amarelo: teve resposta ou call; vermelho: só envios; cinza: aprendendo). Nos bonecos de proposta (Workana, 99 Freela/Upwork), pela taxa de resposta em 30 dias: verde 10% ou mais, amarelo 5 a 9%, vermelho abaixo de 5%, cinza com menos de 20 enviadas
              </p>
            </div>
          )}
        </div>
        <Mapa andar={andar} clientes={leitura.clientes} lugaresDeClientes={leitura.lugaresDeClientes} faixasDeClientes={leitura.faixasDeClientes} clienteEscolhido={cliente?.id ?? null} aoTocarCliente={(c) => setAberto({ tipo: "cliente", id: c.id })} saudeDosClientes={leitura.saudeDosClientes ?? null} aoTocarReservado={(nome) => setAberto({ tipo: "reservado", nome })} aoMedirColunas={setColunasDeCima} aoMoverCliente={mover} bonecos={leitura.bonecos} ligacoes={leitura.ligacoes} placas={leitura.placas} aoTocar={tocar} naReuniao={naReuniao} aoTocarMesa={() => setAberto({ tipo: "reuniao" })} aoGerenciar={(sala) => setAberto({ tipo: "sala", sala })} aoAbrirPainel={() => setAberto({ tipo: "aquisicao" })} escolhido={aberto?.tipo === "boneco" ? aberto.id : aberto?.tipo === "geral" ? (leitura.bonecos.find((b) => b.sala === "CEO")?.id ?? null) : null} />
        {avisoDaCadeira && (
          <p className="mapa-aviso-cadeira" role="alert">
            Não deu para trocar o cliente de cadeira: {avisoDaCadeira}
          </p>
        )}
        <p className="escritorio-credito">
          Arte: <a href="https://limezu.itch.io">LimeZu (limezu.itch.io)</a>
        </p>
        </div>
        {andar === "negocio" && (
          <section className="andar-compacto" aria-label="Andar Projetos, compacto" data-andar-compacto>
            <Mapa compacto andar="projetos" fileirasFixas={ANDAR_COMPACTO} colunasDoAndar={colunasDeCima || undefined} bonecos={leitura.bonecos} ligacoes={[]} placas={leitura.placas} aoTocar={tocar} aoGerenciar={(sala) => setAberto({ tipo: "sala", sala })} escolhido={aberto?.tipo === "boneco" ? aberto.id : null} />
          </section>
        )}
        <aside className={aberto?.tipo === "geral" || aberto?.tipo === "reuniao" || aberto?.tipo === "sala" || aberto?.tipo === "aquisicao" || aberto?.tipo === "reservado" || boneco || cliente ? "escritorio-lateral aberto" : "escritorio-lateral"} aria-label="Painel do escritório">
          {aberto?.tipo === "geral" && (
            <PainelGeral bonecos={leitura.bonecos} blocos={leitura.blocos} semDono={leitura.semDono} metas={leitura.metas} aoFechar={() => setAberto(null)} aoAbrir={(b) => setAberto({ tipo: "boneco", id: b.id, doGeral: true })} />
          )}
          {aberto?.tipo === "sala" && (
            <PainelDaSala
              key={aberto.sala}
              sala={aberto.sala}
              placa={leitura.placas.find((p) => p.sala === aberto.sala)}
              bonecos={leitura.bonecos}
              arquivados={leitura.arquivados}
              blocos={leitura.blocos}
              aoFechar={() => setAberto(null)}
              aoAbrir={(b) => setAberto({ tipo: "boneco", id: b.id, doGeral: false, daSala: aberto.sala })}
            />
          )}
          {aberto?.tipo === "aquisicao" && (
            <PainelDaAquisicao
              painel={leitura.painelDaAquisicao}
              metasDoDia={leitura.metasDoDia}
              lidoEmHora={leitura.lidoEmHora}
              aoFechar={() => setAberto(null)}
              aoAbrir={(id) => setAberto({ tipo: "boneco", id, doGeral: false, doPainelDaSala: true })}
              aoGerenciar={() => setAberto({ tipo: "sala", sala: "Aquisição" })}
            />
          )}
          {aberto?.tipo === "reservado" && (
            <div className="painel-boneco" data-painel-reservado={aberto.nome}>
              <div className="pb-topo">
                <div>
                  <p className="pb-rotulo">Clientes e Retenção · zona dos líderes</p>
                  <h2>{aberto.nome}</h2>
                </div>
                <button type="button" className="pb-fechar" onClick={() => setAberto(null)} aria-label="Fechar">
                  <IconX size={18} aria-hidden="true" />
                </button>
              </div>
              <p>
                <span className="pb-selo pb-em-espera" data-em-espera>
                  em espera
                </span>{" "}
                Função: humor dos clientes nas conversas de WhatsApp.
              </p>
              <h3 className="pd-titulo">Alertas</h3>
              <p data-alertas-reservado>Nenhum alerta: este agente ainda não existe. O lugar fica reservado até ele começar a gravar no Cérebro (sala Retenção, nome &quot;Leitor de WhatsApp&quot;).</p>
            </div>
          )}
          {cliente && <PainelDoCliente key={cliente.id} cliente={cliente} aoFechar={() => setAberto(null)} />}
          {aberto?.tipo === "reuniao" && <PainelDaReuniao bonecos={leitura.bonecos} aoFechar={() => setAberto(null)} aoSentar={(ids) => (setNaReuniao(ids), ids.length > 0 && setAndar("projetos"))} />}
          {boneco && aberto?.tipo === "boneco" && (
            <PainelDoBoneco key={boneco.id} boneco={boneco} blocos={leitura.blocos} aoFechar={() => setAberto(null)} aoVoltar={aberto.doPainelDaSala ? () => setAberto({ tipo: "aquisicao" }) : aberto.daSala ? () => setAberto({ tipo: "sala", sala: aberto.daSala! }) : aberto.doGeral ? () => setAberto({ tipo: "geral" }) : undefined}
              voltarPara={aberto.doPainelDaSala ? "Painel da sala Aquisição" : aberto.daSala ? `Sala ${aberto.daSala}` : undefined}
            />
          )}
        </aside>
      </main>
    </Moldura>
  );
}
