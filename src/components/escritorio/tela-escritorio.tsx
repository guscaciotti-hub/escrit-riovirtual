"use client";

import { useEffect, useRef, useState } from "react";
import { IconHelp, IconX } from "@tabler/icons-react";
import type { LeitorDeWhatsApp } from "@/lib/leitor-whatsapp";
import type { LeituraDoStatus } from "@/lib/status-whatsapp";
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
import { PainelFinanceiro } from "./painel-financeiro";
import { PainelDaVisao } from "./painel-visao";
import { FichaDoLeitorDeReunioes } from "./ficha-leitor-reunioes";
import { LEITOR_DE_REUNIOES } from "@/lib/leitor-reunioes";

type Aberto = { tipo: "cliente"; id: string } | { tipo: "reservado"; nome: string } | { tipo: "geral" } | { tipo: "reuniao" } | { tipo: "sala"; sala: string } | { tipo: "aquisicao" } | { tipo: "financeiro" } | { tipo: "visao" } | { tipo: "boneco"; id: number; doGeral: boolean; daSala?: string; doPainelDaSala?: boolean } | null;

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
  // a bolinha de status do Leitor de WhatsApp: pedida de novo a cada 1 minuto (whatsapp_status, lido no servidor)
  const statusLido = leitura?.ok ? leitura.statusDoWhatsapp : undefined;
  const [statusDoWhatsapp, setStatusDoWhatsapp] = useState<{ de: LeituraDoStatus | undefined; status: LeituraDoStatus } | null>(null);
  const conexaoDoLeitor = statusDoWhatsapp && statusDoWhatsapp.de === statusLido ? statusDoWhatsapp.status : (statusLido ?? null);
  useEffect(() => {
    let vivo = true;
    const pedir = async () => {
      try {
        const r = await fetch("/api/whatsapp-status", { cache: "no-store" });
        if (!r.ok) return;
        const corpo = (await r.json()) as { status?: LeituraDoStatus };
        if (vivo && corpo.status !== undefined) setStatusDoWhatsapp({ de: statusLido, status: corpo.status });
      } catch {
        // sem rede: fica o último status lido
      }
    };
    const relogio = window.setInterval(pedir, 60_000);
    return () => {
      vivo = false;
      window.clearInterval(relogio);
    };
  }, [statusLido]);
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
        <Mapa andar={andar} leitor={leitura.leitorDeWhatsApp} leitorDeReunioes={leitura.leitorDeReunioes} conexaoDoLeitor={conexaoDoLeitor} clientes={leitura.clientes} lugaresDeClientes={leitura.lugaresDeClientes} faixasDeClientes={leitura.faixasDeClientes} clienteEscolhido={cliente?.id ?? null} aoTocarCliente={(c) => setAberto({ tipo: "cliente", id: c.id })} saudeDosClientes={leitura.saudeDosClientes ?? null} aoTocarReservado={(nome) => setAberto({ tipo: "reservado", nome })} aoMedirColunas={setColunasDeCima} aoMoverCliente={mover} bonecos={leitura.bonecos} ligacoes={leitura.ligacoes} placas={leitura.placas} aoTocar={tocar} naReuniao={naReuniao} aoTocarMesa={() => setAberto({ tipo: "reuniao" })} aoGerenciar={(sala) => setAberto({ tipo: "sala", sala })} aoAbrirPainel={() => setAberto({ tipo: "aquisicao" })} financeiro={leitura.financeiro ?? null} aoAbrirFinanceiro={() => setAberto({ tipo: "financeiro" })} visaoDaDirecao={leitura.visaoDaDirecao ?? null} aoAbrirVisao={() => setAberto({ tipo: "visao" })} escolhido={aberto?.tipo === "boneco" ? aberto.id : aberto?.tipo === "geral" ? (leitura.bonecos.find((b) => b.sala === "CEO")?.id ?? null) : null} />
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
        <aside className={aberto?.tipo === "geral" || aberto?.tipo === "reuniao" || aberto?.tipo === "sala" || aberto?.tipo === "aquisicao" || aberto?.tipo === "financeiro" || aberto?.tipo === "visao" || aberto?.tipo === "reservado" || boneco || cliente ? "escritorio-lateral aberto" : "escritorio-lateral"} aria-label="Painel do escritório">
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
          {aberto?.tipo === "visao" && leitura.visaoDaDirecao && <PainelDaVisao v={leitura.visaoDaDirecao} aoFechar={() => setAberto(null)} />}
          {aberto?.tipo === "financeiro" && leitura.financeiro && <PainelFinanceiro f={leitura.financeiro} lidoEmHora={leitura.lidoEmHora} aoFechar={() => setAberto(null)} />}
          {aberto?.tipo === "reservado" && aberto.nome === LEITOR_DE_REUNIOES && <FichaDoLeitorDeReunioes l={leitura.leitorDeReunioes} aoFechar={() => setAberto(null)} />}
          {aberto?.tipo === "reservado" && aberto.nome !== LEITOR_DE_REUNIOES && <FichaDoLeitor nome={aberto.nome} leitor={leitura.leitorDeWhatsApp} aoFechar={() => setAberto(null)} />}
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

const COR_DO_HUMOR = { vermelho: "Vermelho", amarelo: "Amarelo", verde: "Verde" } as const;

/** A ficha do Leitor de WhatsApp: a conexão (prova de que está funcionando), o humor da última leitura e os alertas. */
function FichaDoLeitor({ nome, leitor, aoFechar }: { nome: string; leitor?: LeitorDeWhatsApp; aoFechar: () => void }) {
  const c = leitor?.conexao;
  const parada = !c || "erro" in c || c.parada;
  const alertas = leitor?.leitura?.clientes.filter((x) => x.cor !== "verde") ?? [];
  return (
    <div className="painel-boneco" data-painel-reservado={nome}>
      <div className="pb-topo">
        <div>
          <p className="pb-rotulo">Clientes e Retenção · zona dos líderes</p>
          <h2>{nome}</h2>
        </div>
        <button type="button" className="pb-fechar" onClick={aoFechar} aria-label="Fechar">
          <IconX size={18} aria-hidden="true" />
        </button>
      </div>
      <p>
        {!leitor ? (
          <span className="pb-selo pb-em-espera" data-em-espera>em espera</span>
        ) : leitor.aguardando ? (
          <span className="pb-selo pb-em-espera" data-leitor-estado="aguardando">{parada ? "conexão parada?" : "conectado, aguardando 1º roda"}</span>
        ) : (
          <span className="pb-selo" data-leitor-estado="ativo">ativo</span>
        )}{" "}
        Função: humor dos clientes nas conversas de WhatsApp.
      </p>
      <h3 className="pd-titulo">Conexão</h3>
      {!c ? (
        <p className="pd-motivo">Não deu para ler o status do WhatsApp.</p>
      ) : "erro" in c ? (
        <p className="pd-aviso" role="alert" data-leitor-conexao="erro">{c.erro}</p>
      ) : (
        <>
          <dl className="pd-leitor-numeros" data-leitor-conexao>
            <div><dt>Última mensagem</dt><dd>{c.ultima ?? "nenhuma"}</dd></div>
            <div><dt>Chegaram hoje</dt><dd>{c.hoje.toLocaleString("pt-BR")}{c.hojeNoLimite ? "+" : ""}</dd></div>
          </dl>
          {c.parada && (
            <p className="pd-aviso pd-aviso-amarelo" role="alert" data-leitor-parada>
              Conexão parada? Nenhuma mensagem nova há mais de 6 h.
            </p>
          )}
        </>
      )}
      <h3 className="pd-titulo">Humor dos clientes</h3>
      {leitor?.leitura ? (
        <>
          <ul className="pd-vigia-cores" data-leitor-humor-ficha>
            {(["vermelho", "amarelo", "verde"] as const).map((cor) => (
              <li key={cor} data-cor={cor}>
                <strong>{leitor.leitura![cor === "vermelho" ? "vermelhos" : cor === "amarelo" ? "amarelos" : "verdes"]}</strong> {cor === "vermelho" ? "vermelhos" : cor === "amarelo" ? "amarelos" : "verdes"}
              </li>
            ))}
          </ul>
          <p className="pd-motivo" data-leitor-quando>
            Última leitura: {leitor.leitura.em} · última roda: {leitor.rodadaEm ?? "—"}
          </p>
        </>
      ) : (
        <p className="pd-motivo" data-leitor-quando>
          Nenhuma leitura ainda{leitor?.rodadaEm ? ` · última roda: ${leitor.rodadaEm}` : ""}. O Leitor grava no Cérebro linhas &quot;Saúde WhatsApp: cliente — VERDE, AMARELO ou VERMELHO — motivo&quot;.
        </p>
      )}
      <h3 className="pd-titulo">Alertas</h3>
      {alertas.length ? (
        <ol className="pd-vigia-contas" data-alertas-reservado>
          {alertas.map((a) => (
            <li key={`${a.nome}-${a.cor}`} data-cor={a.cor} data-leitor-cliente={a.clienteId ?? ""}>
              <p className="pd-vigia-topo">
                <span className="pd-selo-vigia">{COR_DO_HUMOR[a.cor]}</span> <strong>{a.nome}</strong>
              </p>
              {a.motivo && <p className="pd-motivo">{a.motivo}</p>}
              {!a.clienteId && <p className="pd-motivo">Nome não encontrado entre os clientes ativos: não entra na bolinha.</p>}
            </li>
          ))}
        </ol>
      ) : (
        <p data-alertas-reservado>{leitor?.leitura ? "Nenhum alerta: todos verdes na última leitura." : "Nenhum alerta ainda: aguardando a primeira leitura."}</p>
      )}
    </div>
  );
}
