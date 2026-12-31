"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as EventoPonteiro } from "react";
import type { StatusDaConexao } from "@/lib/status-whatsapp";
import type { FinanceiroDoMes } from "@/lib/financeiro";
import type { VisaoDaDirecao } from "@/lib/visao-direcao";
import { LEITOR_DE_REUNIOES, type LeitorDeReunioes } from "@/lib/leitor-reunioes";
import type { HumorDoCliente, LeitorDeWhatsApp } from "@/lib/leitor-whatsapp";
import { dinheiroCurto, ehLeitorDeReunioes, ehLeitorDeWhatsApp, LEITOR_DE_WHATSAPP, NOME_DO_TERMOMETRO, type Boneco, type ClienteNaSala, type FaixaDaSala, type LigacaoEntreSalas, type PlacaDaSala } from "@/lib/escritorio";
import { formatarDinheiro } from "@/lib/formato";
import type { ResumoDaSaude } from "@/lib/saude-clientes";
import { FILEIRAS, FOLHAS, montarPlanta, T, type Andar, type Lugar, type NomeDaCamada, type Planta } from "@/lib/planta";

/** Folha com um boneco por linha (você na primeira): parado olhando para baixo e para cima. */
const BONECOS = "Bonecos_32x32.png";

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(4)}%`;

/** Ordem de desenho: quem olha para baixo fica atrás de "sobre"; quem olha para cima, atrás de "frente". */
const GRUPOS_DE_CAMADAS: readonly (readonly NomeDaCamada[])[] = [["chao", "paredes", "moveis"], ["sobre"], ["frente"]];

function carregar(nome: string): Promise<HTMLImageElement> {
  return new Promise((pronto, falhou) => {
    const img = new Image();
    img.onload = () => pronto(img);
    img.onerror = () => falhou(new Error(nome));
    img.src = `/arte/${encodeURIComponent(nome)}`;
  });
}

/** O selo curto da etapa (gravada pelo James) que o boneco mostra na sala. */
const ETAPA_CURTA = { ideia: "ideia", em_teste: "em teste", validado: "validado", pausado: "pausado", abandonado: "abandonado" } as const;

export function textoDoSinal(b: Boneco): string {
  if (b.emEspera) return "em espera";
  if (b.diasParado === null) return "sem registro ainda";
  if (b.diasParado === 0) return "registro hoje";
  return b.diasParado === 1 ? "1 dia sem registro" : `${b.diasParado} dias sem registro`;
}

export interface Sentado {
  boneco: Boneco;
  lugar: Lugar;
  olhaParaCima: boolean;
  /** Linha da folha de bonecos (a aparência). */
  linha: number;
  /** Sentado como convidado nesta sala (a sala principal dele é outra). */
  convidado?: boolean;
}

/** Cada boneco na sala dele e, como convidado, nas salas para onde foi chamado. */
function ocupantes(bonecos: Boneco[]): { boneco: Boneco; sala: string; convidado: boolean }[] {
  const lista = bonecos.map((boneco) => ({ boneco, sala: boneco.sala, convidado: false }));
  for (const b of bonecos) for (const sala of b.convidadoEm ?? []) if (sala !== b.sala) lista.push({ boneco: b, sala, convidado: true });
  return lista;
}

const chaveDe = (s: Sentado) => (s.convidado ? `${s.boneco.id}@${s.lugar.sala}` : String(s.boneco.id));

/** Quantos bonecos há em cada sala: é o que a planta usa para pôr uma mesa para cada um. */
export function contarPorSala(bonecos: Boneco[]): Record<string, number> {
  const quantos: Record<string, number> = {};
  for (const o of ocupantes(bonecos)) quantos[o.sala] = (quantos[o.sala] ?? 0) + 1;
  return quantos;
}

/** Cada participante na próxima mesa livre da sala dele, na ordem do banco. Quem não cabe fica de fora do mapa. */
export function sentarBonecos(bonecos: Boneco[], linhasDaFolha: number, lugares: Lugar[]): { sentados: Sentado[]; semMesa: Map<string, number> } {
  // os principais primeiro, os convidados depois; na Aquisição, os agentes ("Agente …") nas primeiras mesas
  const porSala = new Map<string, { boneco: Boneco; convidado: boolean }[]>();
  const agente = (o: { boneco: Boneco; sala: string }) => (o.sala === "Aquisição" && /^agente\s/i.test(o.boneco.nome.trim()) ? 0 : 1);
  for (const o of ocupantes(bonecos).sort((a, b) => Number(a.convidado) - Number(b.convidado) || agente(a) - agente(b))) porSala.set(o.sala, [...(porSala.get(o.sala) ?? []), o]);
  const usados = new Map<string, number>();
  const sentados: Sentado[] = [];
  let outros = 0;
  for (const lugar of lugares) {
    const sala = lugar.sala;
    const k = usados.get(sala) ?? 0;
    const ocupante = porSala.get(sala)?.[k];
    usados.set(sala, k + 1);
    if (!ocupante) continue;
    const { boneco, convidado } = ocupante;
    // você (CEO) é a primeira linha da folha; os outros se revezam nas demais, vizinhos nunca iguais
    const linha = sala === "CEO" || linhasDaFolha < 2 ? 0 : 1 + (outros++ % (linhasDaFolha - 1));
    sentados.push({ boneco, lugar, olhaParaCima: lugar.olhaParaCima, linha, ...(convidado ? { convidado: true } : {}) });
  }
  const semMesa = new Map<string, number>();
  for (const [sala, lista] of porSala) {
    const sobra = lista.length - (usados.get(sala) ?? 0);
    if (sobra > 0) semMesa.set(sala, sobra);
  }
  return { sentados, semMesa };
}

function BonecoNoMapa({ s, linhas, aoTocar, escolhido, largura, altura }: { s: Sentado; linhas: number; aoTocar: (b: Boneco) => void; escolhido: boolean; largura: number; altura: number }) {
  const { boneco, lugar } = s;
  const eu = boneco.sala === "CEO";
  const estilo = {
    left: pct(lugar.x, largura),
    top: pct(lugar.y, altura),
    width: pct(T, largura),
    height: pct(2 * T, altura),
    "--linha": s.linha,
    "--linhas": Math.max(linhas, 1),
    "--coluna": s.olhaParaCima ? 1 : 0,
    "--atraso": `${-((boneco.id * 0.73) % 3).toFixed(2)}s`,
  } as CSSProperties;
  return (
    <button
      type="button"
      className="boneco"
      data-boneco={s.convidado ? undefined : boneco.id}
      data-boneco-convidado={s.convidado ? boneco.id : undefined}
      data-convidado={s.convidado || undefined}
      data-sinal={boneco.sinal ?? undefined}
      data-saude={boneco.saude}
      data-desempenho={boneco.desempenho ?? undefined}
      data-escolhido={escolhido || undefined}
      style={estilo}
      onClick={(e) => {
        e.stopPropagation();
        aoTocar(boneco);
      }}
      aria-label={eu && !s.convidado ? `${boneco.nome}, minha mesa: abrir o painel geral` : s.convidado ? `${boneco.nome}, convidado na sala ${lugar.sala} (sala principal: ${boneco.sala})` : `${boneco.nome}, ${boneco.sala}${boneco.mesa ? `, mesa ${boneco.mesa}` : ""}: ${textoDoSinal(boneco)}${boneco.termometro ? `, termômetro ${NOME_DO_TERMOMETRO[boneco.termometro.estado]}` : ""}`}
    >
      <span className="boneco-corpo" aria-hidden="true" />
      {boneco.termometro && !s.convidado && <i className="termometro termometro-cabeca" data-termometro={boneco.termometro.estado} aria-hidden="true" />}
      {(boneco.sinal === "atencao" || boneco.sinal === "parado") && (
        <span className="zzz" data-sinal={boneco.sinal} aria-hidden="true">
          z<span>z</span>
          <span>z</span>
        </span>
      )}
    </button>
  );
}

/** Um cliente ativo sentado na cadeira dele da sala Clientes, com o logo (ou as iniciais) na cabeça. */
function ClienteNoMapa({
  c,
  lugar,
  linha,
  linhas,
  escolhido,
  largura,
  altura,
  arraste,
  aoApertar,
  aoMover,
  aoSoltar,
  aoTocar,
}: {
  c: ClienteNaSala;
  lugar: Lugar;
  linha: number;
  linhas: number;
  escolhido: boolean;
  largura: number;
  altura: number;
  arraste: { dx: number; dy: number } | null;
  aoApertar: (e: EventoPonteiro<HTMLButtonElement>) => void;
  aoMover: (e: EventoPonteiro<HTMLButtonElement>) => void;
  aoSoltar: (e: EventoPonteiro<HTMLButtonElement>) => void;
  aoTocar: () => void;
}) {
  const estilo = {
    left: pct(lugar.x + (arraste?.dx ?? 0), largura),
    top: pct(lugar.y + (arraste?.dy ?? 0), altura),
    width: pct(T, largura),
    height: pct(2 * T, altura),
    "--linha": linha,
    "--linhas": Math.max(linhas, 1),
    "--coluna": 0,
    "--atraso": `${-((c.posicao * 0.73) % 3).toFixed(2)}s`,
  } as CSSProperties;
  return (
    <button
      type="button"
      className="boneco boneco-cliente"
      data-cliente={c.id}
      data-posicao={c.posicao}
      data-escolhido={escolhido || undefined}
      data-arrastando={arraste ? true : undefined}
      style={estilo}
      onPointerDown={aoApertar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onClick={(e) => {
        e.stopPropagation();
        aoTocar();
      }}
      data-faixa={c.faixa}
      data-saude-cliente={c.saude?.cor}
      title={c.saude ? motivosDoCliente(c) : undefined}
      aria-label={`${c.nome}, cliente da faixa ${c.faixa}${c.prePago ? " (pré-pago)" : ""} na cadeira ${c.posicao}${c.saude ? `, saúde ${c.saude.cor}: ${c.saude.cor === "verde" && !c.saude.marcacao ? "tudo certo" : c.saude.motivo}` : ""}: abrir o painel do cliente (arraste para outra cadeira da mesma faixa)`}
    >
      <span className="boneco-corpo" aria-hidden="true" />
      <span className="logo-cliente" data-logo={c.logo ? "imagem" : "iniciais"} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c.logo ? <img src={c.logo} alt="" referrerPolicy="no-referrer" draggable={false} /> : c.iniciais}
      </span>
    </button>
  );
}

/** Desenha as camadas da planta nos três canvas, a partir das folhas já carregadas. */
function desenhar(telas: (HTMLCanvasElement | null)[], planta: Planta, imagens: HTMLImageElement[]) {
  const conjuntos = FOLHAS.map((f, k) => ({ ...f, imagem: imagens[k] })).sort((a, b) => b.firstgid - a.firstgid);
  const largura = planta.colunas * T;
  const altura = planta.linhas * T;
  GRUPOS_DE_CAMADAS.forEach((grupo, g) => {
    const ctx = telas[g]?.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, largura, altura);
    for (const nome of grupo)
      planta.camadas[nome].forEach((gid, i) => {
        if (!gid) return;
        const conjunto = conjuntos.find((c) => gid >= c.firstgid);
        if (!conjunto?.imagem) return;
        const n = gid - conjunto.firstgid;
        ctx.drawImage(conjunto.imagem, (n % conjunto.columns) * T, Math.floor(n / conjunto.columns) * T, T, T, (i % planta.colunas) * T, Math.floor(i / planta.colunas) * T, T, T);
      });
  });
}

/** Até 12 letras: o resto vira "…" (o nome inteiro fica no painel e no aviso do mouse). */
export const nomeCurto = (nome: string) => (nome.length > 12 ? `${nome.slice(0, 11).trimEnd()}…` : nome);

const NOME_DO_ESTADO_DO_DIA = { aguardando: "Aguardando roda", andamento: "Em andamento", batida: "Meta batida", parcial: "Parcial", nao: "Não bateu" } as const;

/** Ao lado do agente da Aquisição com meta do dia: o feito/meta na cor do selo (cinza, verde, amarelo ou vermelho). */
function MetaDoDiaNoMapa({ s, largura, altura }: { s: Sentado; largura: number; altura: number }) {
  const m = s.boneco.metaDoDia;
  if (!m || s.convidado) return null;
  return (
    <span
      className="meta-dia-boneco"
      data-meta-dia={s.boneco.id}
      data-estado={m.estado}
      title={`${NOME_DO_ESTADO_DO_DIA[m.estado]} · ${m.feito}/${m.meta} ${m.unidade}${m.estado === "andamento" ? " até agora" : ""}`}
      style={{ left: pct(s.lugar.x + T * 1.02, largura), top: pct(s.lugar.y + T * 0.85, altura) }}
    >
      {m.respostasSemRetorno.length ? "! " : ""}
      {m.feito}/{m.meta}
      {m.estado === "andamento" ? " até agora" : ""}
    </span>
  );
}

/** Ao lado do Vigia de Gasto: quantas contas em cada cor (vermelho, amarelo, cinza, verde). */
function VigiaNoMapa({ s, largura, altura }: { s: Sentado; largura: number; altura: number }) {
  const v = s.boneco.vigia;
  if (!v || s.convidado) return null;
  // só os alertas (vermelhos e amarelos); os detalhes ficam no painel
  const cores = "erro" in v ? [] : (["vermelho", "amarelo"] as const).filter((c) => v.porCor[c] > 0);
  return (
    <span className="vigia-boneco" data-vigia={s.boneco.id} data-desatualizado={"erro" in v || v.desatualizado || undefined} title={"erro" in v ? v.erro : cores.length ? cores.map((c) => `${v.porCor[c]} ${c === "vermelho" ? (v.porCor[c] === 1 ? "vermelho" : "vermelhos") : v.porCor[c] === 1 ? "amarelo" : "amarelos"}`).join(", ") : "nenhum alerta"} style={{ left: pct(s.lugar.x + T * 1.02, largura), top: pct(s.lugar.y + T * 0.85, altura) }}>
      {"erro" in v ? "!" : cores.length ? cores.map((c) => <b key={c} data-cor={c}>{v.porCor[c]}</b>) : <b data-cor="verde">0</b>}
    </span>
  );
}

/** Ao passar o mouse no cliente: o motivo de cada sinal (o do WhatsApp junto com os outros); no verde, "Tudo certo". */
function motivosDoCliente(c: ClienteNaSala): string {
  const s = c.saude;
  if (c.grupo) {
    const cabeca = `${c.nome} · ${c.mensalidade === null ? "—" : formatarDinheiro(c.mensalidade)} (${c.grupo.membros.map((m) => m.nome).join(", ")})`;
    return s ? `${cabeca} · ${s.cor === "verde" ? "Tudo certo" : s.motivo}` : cabeca;
  }
  if (!s) return c.nome;
  if (s.marcacao) return `${c.nome} · ${s.motivo}`;
  if (s.cor === "verde") return `${c.nome} · Tudo certo`;
  return [c.nome, ...new Set(s.sinais.map((x) => x.curto))].join(" · ");
}

/** Ao passar o mouse na barrinha de humor: a última cor, o motivo e a tendência dos 7 dias. */
function tituloDoHumor(h: HumorDoCliente | undefined): string {
  if (!h?.ultima) return "Humor: sem leitura do WhatsApp nos últimos 7 dias";
  const cor = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho" }[h.ultima.cor];
  return `Humor: ${cor}${h.ultima.motivo ? ` — ${h.ultima.motivo}` : ""} — tendência 7 dias: ${h.tendencia}`;
}

/** O Leitor de WhatsApp no mapa: o selo ao lado (aguardando, conexão parada ou o humor da última leitura) e a linha de status embaixo da função. */
function estadoDoLeitor(l: LeitorDeWhatsApp | undefined) {
  if (!l) return { selo: "em espera", estado: "aguardando" as const, status: null as string | null, parada: false };
  const c = l.conexao;
  const parada = "erro" in c || c.parada;
  const msgs = "erro" in c ? "mensagens: não deu para ler" : `msg ${c.ultimaCurta ?? "—"} · ${c.hoje.toLocaleString("pt-BR")}${c.hojeNoLimite ? "+" : ""} hoje`;
  const status = [parada ? "conexão parada?" : null, l.leitura || l.rodadaEm ? `roda ${l.rodadaCurta ?? "—"}` : null, msgs].filter(Boolean).join(" · ");
  if (l.aguardando) return { selo: parada ? "conexão parada?" : "conectado, aguardando 1º roda", estado: parada ? ("parcial" as const) : ("aguardando" as const), status, parada };
  return { selo: null, estado: parada ? ("parcial" as const) : ("batida" as const), status, parada };
}

/** Ao lado do Agente Google Ads: o status da campanha (sem meta de envio). */
function CampanhaNoMapa({ s, largura, altura }: { s: Sentado; largura: number; altura: number }) {
  const c = s.boneco.termometro?.google?.campanha;
  if (!c || s.convidado) return null;
  return (
    <span className="meta-dia-boneco" data-campanha-boneco={s.boneco.id} data-estado={c.estado === "ativa" ? "batida" : "aguardando"} title={`Campanha ${c.estado} · ${c.quando}`} style={{ left: pct(s.lugar.x + T * 1.02, largura), top: pct(s.lugar.y + T * 0.85, altura) }}>
      {c.estado === "ativa" ? "Ativa" : "Pausada"}
    </span>
  );
}

/** Em cima do boneco, só o nome curto e a bolinha da cor dele. */
function NomeDoBoneco({ s, largura, altura, inteiro = false }: { s: Sentado; largura: number; altura: number; inteiro?: boolean }) {
  const { boneco, lugar } = s;
  return (
    <span
      className="boneco-rotulo"
      data-rotulo={s.convidado ? undefined : boneco.id}
      data-rotulo-convidado={s.convidado ? boneco.id : undefined}
      data-convidado={s.convidado || undefined}
      data-saude={boneco.saude}
      title={s.convidado ? `${boneco.nome} (convidado)` : boneco.etapa ? `${boneco.nome} · ${ETAPA_CURTA[boneco.etapa]}` : boneco.nome}
      data-inteiro={inteiro || undefined}
      style={{ left: pct(lugar.x + T / 2, largura), top: pct(lugar.y, altura), ...(inteiro ? { maxWidth: pct(T * 2.8, largura) } : {}) }}
    >
      <i aria-hidden="true" />
      {inteiro ? boneco.nome : nomeCurto(boneco.nome)}
    </span>
  );
}

/** Largura mínima, em pixels, de uma coluna de cadeiras na tela estreita: o nome curto com a bolinha. */
const LARGURA_DO_NOME_PX = 74;

const STATUS_DO_LEITOR_DE_REUNIOES = { verde: { nome: "rodou hoje" }, aguardando: { nome: "aguardando" }, vermelho: { nome: "Tactiq sem acesso" } } as const;

/** A função dos líderes da Retenção, numa linha curta embaixo da mesa. */
const FUNCAO_DOS_LIDERES: Record<string, string> = {
  "Vigia de Gasto": "teto e saldo das contas",
  [LEITOR_DE_WHATSAPP]: "humor dos clientes nas conversas",
  [LEITOR_DE_REUNIOES]: "reuniões com os clientes",
};

/** O nome que a sala mostra no mapa, quando é outro (a Clientes abriga a Retenção). */
const NOME_NO_MAPA: Record<string, string> = { Clientes: "Clientes e Retenção" };

const NOME_DA_SAUDE = { verde: "verde", amarelo: "amarela", vermelho: "vermelha" } as const;

/** O nome da sala (tocar abre o detalhe) e, no canto de baixo à direita, o selo com o número principal na cor da meta. */
function PlacasDaSala({ sala, placa, largura, altura, sobra, aoGerenciar, aoAbrirPainel, metasDoDia, saudeDosClientes, quebrarSaude = false, placaDaRetencao }: { quebrarSaude?: boolean; placaDaRetencao?: PlacaDaSala; sala: Planta["salas"][number]; placa?: PlacaDaSala; largura: number; altura: number; sobra?: number; aoGerenciar?: (sala: string) => void; aoAbrirPainel?: (sala: string) => void; metasDoDia?: { batidas: number; total: number } | null; saudeDosClientes?: ResumoDaSaude | null }) {
  const gerenciar = aoGerenciar && sala.sala !== "Reunião" ? () => aoGerenciar(sala.sala) : undefined;
  // na Aquisição, o selo e o quadro da parede abrem o painel da sala (performance); o nome continua gerenciando
  const painel = aoAbrirPainel && sala.sala === "Aquisição" ? () => aoAbrirPainel(sala.sala) : undefined;
  const abrir = gerenciar;
  return (
    <>
      <span className="sala-luz" data-sala-luz={sala.sala} data-saude={placa?.saude} aria-hidden="true" style={{ left: pct(sala.x, largura), top: pct(sala.y, altura), width: pct(sala.largura, largura), height: pct(sala.altura, altura) }} />
      <span className="placa" data-sala={sala.sala} data-saude={placa?.saude} style={{ left: pct(sala.x + T * 0.4, largura), top: pct(sala.y + T * 0.15, altura) }}>
        <i className="placa-luz" aria-hidden="true" />
        {abrir ? (
          <button type="button" className="placa-nome" data-gerenciar={sala.sala} title={`Sala ${sala.sala}: detalhe e quem senta nela`} onClick={(e) => (e.stopPropagation(), abrir())}>
            {NOME_NO_MAPA[sala.sala] ?? sala.sala}
          </button>
        ) : (
          (NOME_NO_MAPA[sala.sala] ?? sala.sala)
        )}
        {sobra ? <small> +{sobra}</small> : null}
      </span>
      {metasDoDia && (
        <span
          className="metas-dia-sala"
          data-metas-dia={sala.sala}
          data-todas={metasDoDia.batidas === metasDoDia.total || undefined}
          style={{ left: pct(sala.x + T * 0.4, largura), top: pct(sala.y + T * 0.85, altura) }}
        >
          Hoje: {metasDoDia.batidas} de {metasDoDia.total} agentes bateram a meta
        </span>
      )}
      {saudeDosClientes && (
        <button
          type="button"
          className="selo-sala saude-sala"
          data-saude-sala={sala.sala}
          data-quebra={quebrarSaude || undefined}
          // a antiga sala Retenção: o selo dela (cor pela meta) vive aqui e abre o mesmo detalhe
          data-selo="Retenção"
          data-saude={placaDaRetencao?.saude ?? (saudeDosClientes.vermelhos ? "vermelho" : saudeDosClientes.amarelos ? "amarelo" : "verde")}
          data-cor-semaforo={saudeDosClientes.vermelhos ? "vermelho" : saudeDosClientes.amarelos ? "amarelo" : "verde"}
          aria-label="Saúde dos clientes e saídas no mês: abrir o detalhe da Retenção"
          onClick={(e) => (e.stopPropagation(), aoGerenciar?.("Retenção"))}
          style={{ left: pct(sala.x + T * 0.4, largura), top: pct(sala.y + T * (quebrarSaude ? 1.25 : 0.85), altura), ...(quebrarSaude ? { maxWidth: pct(sala.largura - T, largura) } : {}) }}
        >
          {[
            `${saudeDosClientes.verdes} ${saudeDosClientes.verdes === 1 ? "verde" : "verdes"}`,
            `${saudeDosClientes.amarelos} ${saudeDosClientes.amarelos === 1 ? "amarelo" : "amarelos"}`,
            `${saudeDosClientes.vermelhos} ${saudeDosClientes.vermelhos === 1 ? "vermelho" : "vermelhos"}`,
            `MRR em risco ${formatarDinheiro(saudeDosClientes.mrrEmRisco)}`,
            ...(saudeDosClientes.saidasNoMes === null || saudeDosClientes.saidasNoMes === undefined ? [] : [`${saudeDosClientes.saidasNoMes} ${saudeDosClientes.saidasNoMes === 1 ? "saída" : "saídas"} no mês`]),
          ].join(" · ")}
        </button>
      )}
      {placa?.selo && (
        <button
          type="button"
          className="selo-sala"
          data-selo={sala.sala}
          data-saude={placa.saude}
          aria-label={`Sala ${sala.sala}: ${placa.selo}, ${NOME_DA_SAUDE[placa.saude]}. ${painel ? "Abrir o painel da sala" : "Abrir o detalhe"}`}
          onClick={(e) => (e.stopPropagation(), (painel ?? abrir)?.())}
          // canto de baixo, na parede: nas salas estreitas o canto de cima é do nome
          // a Clientes é larga e a placa dela é comprida: vai no canto de cima, longe do crédito da arte
          style={{ right: pct(largura - (sala.x + sala.largura) + T * 0.4, largura), top: pct(sala.sala === "Clientes" ? sala.y + T * 0.15 : sala.y + sala.altura - T * 0.95, altura) }}
        >
          {placa.selo}
        </button>
      )}
      {painel && (
        // o quadrinho colorido da parede, no canto de cima à direita (planta.ts: x0 + w - 4, 1 peça por 2)
        <button
          type="button"
          className="quadro-sala"
          data-quadro={sala.sala}
          aria-label={`Sala ${sala.sala}: abrir o painel da sala`}
          title="Painel da sala"
          onClick={(e) => (e.stopPropagation(), painel())}
          style={{ left: pct(sala.x + sala.largura - 4 * T, largura), top: pct(sala.y, altura), width: pct(T, largura), height: pct(2 * T, altura) }}
        />
      )}
    </>
  );
}

const NOME_DA_COR_DA_VISAO = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho" } as const;
const SIGLA_DA_AREA = { Aquisição: "Aquisição", Retenção: "Retenção", Financeiro: "Financeiro", Operação: "Operação" } as const;

/** Ao lado do boneco Direção: a bolinha do HUMOR da Visão da Direção mais recente. */
function HumorDaDirecao({ s, v, largura, altura, aoAbrir }: { s: Sentado; v: VisaoDaDirecao; largura: number; altura: number; aoAbrir?: () => void }) {
  const nome = v.humor ? NOME_DA_COR_DA_VISAO[v.humor] : "sem humor";
  return (
    <button
      type="button"
      className="humor-direcao"
      data-humor-direcao={v.humor ?? "sem"}
      data-desatualizada={v.desatualizada || undefined}
      title={`Humor da Direção (${v.data}): ${nome}${v.frase ? ` — ${v.frase}` : ""}${v.desatualizada ? " · visão desatualizada" : ""}`}
      aria-label={`Humor da Direção: ${nome}. Abrir a Visão da Direção`}
      onClick={(e) => (e.stopPropagation(), aoAbrir?.())}
      style={{ left: pct(s.lugar.x + T * 1.02, largura), top: pct(s.lugar.y + T * 0.85, altura) }}
    />
  );
}

/** A placa da sala Direção: as 4 áreas da Visão da Direção em bolinhas (e "visão desatualizada"). */
function PlacaDaVisao({ sala, v, largura, altura, aoAbrir }: { sala: Planta["salas"][number]; v: VisaoDaDirecao; largura: number; altura: number; aoAbrir?: () => void }) {
  return (
    <button
      type="button"
      className="placa-visao"
      data-placa-visao
      data-desatualizada={v.desatualizada || undefined}
      aria-label={`Visão da Direção de ${v.data}: ${v.areas.map((a) => `${a.area} ${a.cor ? NOME_DA_COR_DA_VISAO[a.cor] : "sem cor"}`).join(", ")}${v.desatualizada ? ". Visão desatualizada" : ""}. Abrir o detalhe`}
      title={`Visão da Direção ${v.data}`}
      onClick={(e) => (e.stopPropagation(), aoAbrir?.())}
      style={{ left: pct(sala.x + T * 0.45, largura), top: pct(sala.y + sala.altura - T * 1.05, altura) }}
    >
      {v.areas.map((a) => (
        <span key={a.area} data-area-visao={a.area} data-cor={a.cor ?? "sem"}>
          <i aria-hidden="true" />
          {SIGLA_DA_AREA[a.area]}
        </span>
      ))}
      {v.desatualizada && <small data-visao-desatualizada>visão desatualizada</small>}
    </button>
  );
}

const NOME_DA_COR_FINANCEIRA = { verde: "verde", amarelo: "amarela", vermelho: "vermelha" } as const;

const NOME_DO_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** A placa de saúde financeira do mês aberto, no canto de baixo à esquerda da sala Financeiro. */
function PlacaFinanceira({ sala, f, largura, altura, aoAbrir }: { sala: Planta["salas"][number]; f: FinanceiroDoMes & { mrr: number | null }; largura: number; altura: number; aoAbrir?: () => void }) {
  return (
    <button
      type="button"
      className="placa-financeira"
      data-placa-financeira
      data-cor={f.cor}
      aria-label={`Saúde financeira de ${NOME_DO_MES[Number(f.mes.slice(5, 7)) - 1]}: ${NOME_DA_COR_FINANCEIRA[f.cor]} (${f.motivo}). Abrir o detalhe`}
      title={`Saúde financeira ${NOME_DA_COR_FINANCEIRA[f.cor]}: ${f.motivo}`}
      onClick={(e) => (e.stopPropagation(), aoAbrir?.())}
      style={{ left: pct(sala.x + T * 0.45, largura), top: pct(sala.y + sala.altura - T * 1.05, altura) }}
    >
      <i className="bolinha-financeira" data-cor={f.cor} aria-hidden="true" />
      <span data-resumo-financeiro>
        {NOME_DO_MES[Number(f.mes.slice(5, 7)) - 1]?.slice(0, 3)} {dinheiroCurto(f.total)}
        {f.vencidas.length > 0 && <b data-vencidas> · {f.vencidas.length} {f.vencidas.length === 1 ? "vencida" : "vencidas"}</b>}
      </span>
      <span data-linha="mrr">MRR {f.mrr === null ? "—" : dinheiroCurto(f.mrr)}</span>
      <span data-linha="recebido">Recebido {dinheiroCurto(f.recebido)}</span>
      <span data-linha="a-receber">
        Enviadas {dinheiroCurto(f.aReceber)}
        {f.vencidas.length > 0 && <b data-vencidas> · {f.vencidas.length} {f.vencidas.length === 1 ? "vencida" : "vencidas"}</b>}
      </span>
      <span data-linha="a-enviar">A enviar {dinheiroCurto(f.aEnviar)}</span>
      <span data-linha="despesas">
        Despesas {dinheiroCurto(f.despesasPagas)} de {dinheiroCurto(f.despesasPrevistas)}
      </span>
      {f.fechadoAnterior && (
        <small data-fechado-anterior>
          {NOME_DO_MES[Number(f.fechadoAnterior.mes.slice(5, 7)) - 1]} fechado: {dinheiroCurto(f.fechadoAnterior.total)}
        </small>
      )}
    </button>
  );
}

/**
 * O mapa do escritório: a planta (src/lib/planta.ts, montada com uma mesa
 * por boneco) desenhada em três canvas, com os bonecos entre eles, o nome e a
 * bolinha de cada um, as placas das salas com a cor da saúde e as linhas
 * pontilhadas entre salas que conversam. Dá para aproximar, afastar e arrastar.
 */
export function Mapa({
  bonecos,
  ligacoes,
  placas = [],
  aoTocar,
  escolhido = null,
  naReuniao = [],
  aoTocarMesa,
  aoGerenciar,
  aoAbrirPainel,
  financeiro,
  aoAbrirFinanceiro,
  visaoDaDirecao,
  aoAbrirVisao,
  leitorDeReunioes,
  clientes = [],
  lugaresDeClientes = 0,
  faixasDeClientes = [],
  clienteEscolhido = null,
  aoTocarCliente,
  aoMoverCliente,
  andar = "negocio",
  fileirasFixas,
  compacto = false,
  saudeDosClientes = null,
  aoTocarReservado,
  colunasDoAndar,
  aoMedirColunas,
  leitor,
  conexaoDoLeitor,
}: {
  /** O Leitor de WhatsApp (conexão e humor), para o lugar dele na zona dos líderes. */
  leitor?: LeitorDeWhatsApp;
  /** A bolinha de status da conexão do Leitor (whatsapp_status); null sem leitura. */
  conexaoDoLeitor?: StatusDaConexao | null;
  /** Andar compacto: a largura em peças do andar de cima (ocupa a largura toda, bonecos do mesmo tamanho). */
  colunasDoAndar?: number;
  /** O andar de cima avisa quantas peças tem de largura. */
  aoMedirColunas?: (colunas: number) => void;
  /** Tocar num lugar reservado (o Leitor de WhatsApp, em espera) abre a ficha dele. */
  aoTocarReservado?: (nome: string) => void;
  /** Topo da sala Clientes e Retenção: o resumo do semáforo dos clientes e as saídas no mês. */
  saudeDosClientes?: ResumoDaSaude | null;

  /** O andar à mostra: só as salas dele são desenhadas. */
  andar?: Andar;
  /** Fileiras de salas no lugar das do andar (o andar compacto embaixo da Clientes). */
  fileirasFixas?: string[][];
  /** Andar compacto: as salas do Projetos numa linha só, em escala menor, embaixo do Negócio. */
  compacto?: boolean;
  /** Os clientes ativos da sala Clientes, cada um na posição dele. */
  clientes?: ClienteNaSala[];
  lugaresDeClientes?: number;
  /** As faixas A, B e C da sala Clientes (curva ABC). */
  faixasDeClientes?: FaixaDaSala[];
  clienteEscolhido?: string | null;
  aoTocarCliente?: (c: ClienteNaSala) => void;
  /** Leva o cliente para outra cadeira; false: não gravou (volta para onde estava). */
  aoMoverCliente?: (id: string, posicao: number) => Promise<boolean>;
  bonecos: Boneco[];
  ligacoes: LigacaoEntreSalas[];
  placas?: PlacaDaSala[];
  aoTocar: (b: Boneco) => void;
  escolhido?: number | null;
  /** Ids de quem está sentado na mesa da Reunião agora (a moderadora primeiro). */
  naReuniao?: number[];
  aoTocarMesa?: () => void;
  /** Tocar no nome de uma sala abre o painel Gerenciar sala. */
  aoGerenciar?: (sala: string) => void;
  /** Abre o painel de performance da sala (só a Aquisição tem). */
  aoAbrirPainel?: (sala: string) => void;
  /** Sala Financeiro: a placa de saúde financeira do mês (tocar abre o detalhe). */
  financeiro?: (FinanceiroDoMes & { mrr: number | null }) | null;
  aoAbrirFinanceiro?: () => void;
  /** Sala Direção: a Visão da Direção mais recente (tocar abre o detalhe). */
  visaoDaDirecao?: VisaoDaDirecao | null;
  aoAbrirVisao?: () => void;
  /** O Leitor de Reuniões (status e fichas), para o lugar dele na zona dos líderes. */
  leitorDeReunioes?: LeitorDeReunioes;
}) {
  const telas = useRef<(HTMLCanvasElement | null)[]>([]);
  const rolagem = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<"lendo" | "pronto" | "sem-arte" | "sem-bonecos">("lendo");
  const [imagens, setImagens] = useState<HTMLImageElement[] | null>(null);
  const [linhasDaFolha, setLinhasDaFolha] = useState(1);
  // o tamanho da caixa: escolhe as fileiras (tela deitada ou em pé) e a escala para o andar caber inteiro
  const [caixa, setCaixa] = useState<{ w: number; h: number; tela: number } | null>(null);
  useLayoutEffect(() => {
    const el = rolagem.current;
    if (!el) return;
    // a altura da janela decide "em pé" mesmo quando o mapa estreito cresce e a página rola
    const medir = () => setCaixa({ w: el.clientWidth, h: el.clientHeight, tela: window.innerHeight });
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  // o andar de baixo cresce com o conteúdo: a altura dele não conta, só a da janela
  const emPe = caixa ? caixa.w < (compacto ? caixa.tela - 120 : Math.min(caixa.h, caixa.tela - 120)) * 1.1 : false;
  // tela estreita (andar Negócio em pé): o mapa ocupa a largura toda e a página rola, sem espremer nomes
  const larguraCheia = !!caixa && emPe && andar === "negocio" && !compacto && !fileirasFixas;
  const fileiras = useMemo(() => {
    if (!fileirasFixas) return FILEIRAS[andar][emPe ? "emPe" : "deitada"];
    if (!compacto || !emPe) return fileirasFixas;
    // andar de baixo na tela estreita: a sala com mais bonecos numa linha, as outras juntas na de baixo
    const salas = fileirasFixas.flat();
    const quantos = (sala: string) => bonecos.filter((b) => b.sala === sala).length;
    const maior = salas.reduce((a, b) => (quantos(b) > quantos(a) ? b : a), salas[0]!);
    const resto = salas.filter((x) => x !== maior);
    return resto.length ? [[maior], resto] : [[maior]];
  }, [fileirasFixas, andar, emPe, compacto, bonecos]);
  // zona dos líderes da sala Clientes: os bonecos da Retenção e, enquanto ele não existir, o lugar reservado do Leitor de WhatsApp
  const porSala = contarPorSala(bonecos);
  const temLeitor = bonecos.some(ehLeitorDeWhatsApp);
  const temLeitorDeReunioes = bonecos.some(ehLeitorDeReunioes);
  const lideres = compacto ? 0 : (porSala["Retenção"] ?? 0) + (temLeitor ? 0 : 1) + (temLeitorDeReunioes ? 0 : 1);
  const contagem = JSON.stringify({ ...porSala, "Clientes:lideres": lideres, Clientes: lugaresDeClientes, ...Object.fromEntries(faixasDeClientes.map((f) => [`Clientes:${f.faixa}`, f.lugares])) });
  // o andar Negócio toma a forma da área (de ponta a ponta, sem faixas vazias); o Projetos segue como era
  const andarDeBaixo = compacto && !!colunasDoAndar;
  const aspecto = larguraCheia || andarDeBaixo ? 1 : andar === "negocio" && caixa && caixa.h > 0 ? Math.round((caixa.w / caixa.h) * 50) / 50 : 0;
  const larguraPx = larguraCheia ? Math.round(caixa!.w / 10) * 10 : 0;
  const chaveDasFileiras = JSON.stringify(fileiras);
  const planta = useMemo(
    () => montarPlanta(JSON.parse(contagem) as Record<string, number>, JSON.parse(chaveDasFileiras) as string[][], aspecto ? { aspecto, ...(larguraPx ? { larguraPx, colunaPx: LARGURA_DO_NOME_PX } : {}), ...(andarDeBaixo ? { colunas: colunasDoAndar, mesasNumaFileira: true } : {}) } : undefined),
    [contagem, chaveDasFileiras, aspecto, larguraPx, andarDeBaixo, colunasDoAndar],
  );
  const LARGURA = planta.colunas * T;
  const ALTURA = planta.linhas * T;
  const chaveDaReuniao = naReuniao.join(",");
  const { sentados, semMesa } = useMemo(() => {
    const r = sentarBonecos(bonecos, linhasDaFolha, planta.lugares);
    // durante uma reunião, os convocados saem da mesa deles e sentam em volta da mesa grande
    const ids = chaveDaReuniao ? chaveDaReuniao.split(",").map(Number) : [];
    const sentados = r.sentados.map((s) => {
      const k = s.convidado ? -1 : ids.indexOf(s.boneco.id);
      const lugar = k >= 0 ? planta.reuniao?.lugares[k] : undefined;
      return lugar ? { ...s, lugar, olhaParaCima: lugar.olhaParaCima } : s;
    });
    // quem foi convocado e mora no outro andar também senta na mesa grande
    if (planta.reuniao)
      ids.forEach((id, k) => {
        const lugar = planta.reuniao!.lugares[k];
        const boneco = bonecos.find((b) => b.id === id);
        if (!lugar || !boneco || sentados.some((s) => !s.convidado && s.boneco.id === id)) return;
        sentados.push({ boneco, lugar, olhaParaCima: lugar.olhaParaCima, linha: boneco.sala === "CEO" || linhasDaFolha < 2 ? 0 : 1 + (id % (linhasDaFolha - 1)) });
      });
    return { sentados, semMesa: r.semMesa };
  }, [bonecos, linhasDaFolha, planta, chaveDaReuniao]);

  useEffect(() => {
    let vivo = true;
    Promise.all([Promise.all(FOLHAS.map((f) => carregar(f.image))), carregar(BONECOS).catch(() => null)]).then(
      ([folhas, folha]) => {
        if (!vivo) return;
        setImagens(folhas);
        if (folha) setLinhasDaFolha(Math.max(1, Math.floor(folha.naturalHeight / (2 * T))));
        setEstado(folha ? "pronto" : "sem-bonecos");
      },
      () => vivo && setEstado("sem-arte"),
    );
    return () => {
      vivo = false;
    };
  }, []);

  // redesenha quando a planta muda (um boneco entrou, saiu ou mudou de sala)
  useLayoutEffect(() => {
    if (imagens) desenhar(telas.current, planta, imagens);
  }, [imagens, planta]);

  // a escala: o andar inteiro na caixa, sem rolar e sem zoom manual
  useEffect(() => {
    if (!compacto) aoMedirColunas?.(planta.colunas);
  }, [compacto, aoMedirColunas, planta.colunas]);
  const z = (larguraCheia || andarDeBaixo) && caixa ? caixa.w / LARGURA : caixa && caixa.w > 0 && caixa.h > 0 ? Math.min(caixa.w / LARGURA, caixa.h / ALTURA) : 1;

  const centroDaSala = (nome: string) => {
    const s = planta.salas.find((o) => o.sala === nome);
    return s ? { x: s.x + s.largura / 2, y: s.y + s.altura / 2 } : null;
  };
  const desenhado = estado === "pronto" || estado === "sem-bonecos";
  // lugar reservado do Leitor de WhatsApp: a mesa da zona dos líderes que sobrou
  const livresDosLideres = compacto ? [] : planta.lugares.filter((l) => l.sala === "Retenção" && !sentados.some((s) => s.lugar === l));
  const reservado = !temLeitor ? livresDosLideres[0] : undefined;
  // e o do Leitor de Reuniões, na mesa seguinte
  const reservadoReunioes = !temLeitorDeReunioes ? livresDosLideres[temLeitor ? 0 : 1] : undefined;
  const statusReunioes = STATUS_DO_LEITOR_DE_REUNIOES[leitorDeReunioes?.estado ?? "aguardando"];
  const salasDoAndar = new Set(planta.salas.map((x) => x.sala));
  const comMetaDoDia = bonecos.filter((b) => b.sala === "Aquisição" && b.metaDoDia);
  const metasDoDiaDaSala = comMetaDoDia.length ? { batidas: comMetaDoDia.filter((b) => b.metaDoDia!.estado === "batida").length, total: comMetaDoDia.length } : null;

  // ---- sala Clientes: arrastar um cliente para outra cadeira (os dois trocam se a cadeira tem alguém)
  const caixaDoMapa = useRef<HTMLDivElement>(null);
  const chaveDosClientes = clientes.map((c) => `${c.id}:${c.posicao}`).join(",");
  const [mudancas, setMudancas] = useState<{ base: string; pos: Record<string, number> }>({ base: "", pos: {} });
  const posDe = (c: ClienteNaSala) => (mudancas.base === chaveDosClientes ? mudancas.pos[c.id] : undefined) ?? c.posicao;
  const [arrastado, setArrastado] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const arrasteCliente = useRef<{ id: string; x: number; y: number; moveu: boolean } | null>(null);
  const cadeiraNoPonto = (clientX: number, clientY: number): number | null => {
    const r = caixaDoMapa.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    const px = ((clientX - r.left) / r.width) * LARGURA;
    const py = ((clientY - r.top) / r.height) * ALTURA;
    let melhor: { k: number; d: number } | null = null;
    planta.cadeiras.forEach((l, k) => {
      const d = Math.hypot(px - (l.x + T / 2), py - (l.y + T));
      if (d < 1.6 * T && (!melhor || d < melhor.d)) melhor = { k, d };
    });
    return melhor ? (melhor as { k: number }).k + 1 : null;
  };
  const cancelarProximoClique = () => {
    const cancelar = (c: MouseEvent) => {
      c.stopPropagation();
      c.preventDefault();
    };
    window.addEventListener("click", cancelar, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", cancelar, { capture: true }), 50);
  };
  const apertarCliente = (c: ClienteNaSala) => (e: EventoPonteiro<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.button !== 0 || !aoMoverCliente) return;
    // segura o ponteiro já no toque: o boneco é pequeno e o dedo sai dele antes de contar como arraste
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasteCliente.current = { id: c.id, x: e.clientX, y: e.clientY, moveu: false };
  };
  const moverCliente = (e: EventoPonteiro<HTMLButtonElement>) => {
    const a = arrasteCliente.current;
    if (!a) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (!a.moveu && Math.hypot(dx, dy) < 6) return;
    a.moveu = true;
    setArrastado({ id: a.id, dx: dx / z, dy: dy / z });
  };
  const soltarCliente = (c: ClienteNaSala) => (e: EventoPonteiro<HTMLButtonElement>) => {
    const a = arrasteCliente.current;
    arrasteCliente.current = null;
    setArrastado(null);
    if (!a?.moveu || !aoMoverCliente) return;
    e.stopPropagation();
    cancelarProximoClique();
    const para = cadeiraNoPonto(e.clientX, e.clientY);
    const de = posDe(c);
    if (para === null || para === de || (faixasDeClientes.length > 0 && faixaDaCadeira(para) !== c.faixa)) return;
    const antes = mudancas.base === chaveDosClientes ? mudancas.pos : {};
    const pos = { ...antes, [c.id]: para };
    const outro = clientes.find((o) => o.id !== c.id && posDe(o) === para);
    if (outro) pos[outro.id] = de;
    setMudancas({ base: chaveDosClientes, pos });
    void aoMoverCliente(c.id, para).then((ok) => {
      if (!ok) setMudancas({ base: chaveDosClientes, pos: antes });
    });
  };
  /** A faixa (A, B ou C) da cadeira na posição p da sala. */
  const faixaDaCadeira = (p: number) => {
    let ate = 0;
    for (const f of faixasDeClientes) {
      ate += f.lugares;
      if (p <= ate) return f.faixa;
    }
    return null;
  };
  const ocupadas = new Map<number, ClienteNaSala>();
  for (const c of clientes) ocupadas.set(posDe(c), c);

  return (
    <div className={compacto ? "mapa-caixa mapa-compacta" : "mapa-caixa"}>
      <div className="mapa-rolagem" ref={rolagem} data-andar={compacto ? "compacto" : andar} data-em-pe={emPe || undefined} data-largura-cheia={larguraCheia || andarDeBaixo || undefined}>
        <div className="mapa" ref={caixaDoMapa} {...(compacto ? { "data-mapa-compacto": estado } : { "data-mapa": estado })} style={{ width: LARGURA * z, height: ALTURA * z }}>
          {GRUPOS_DE_CAMADAS.map((grupo, g) => (
            <canvas
              key={grupo.join("-")}
              ref={(el) => {
                telas.current[g] = el;
              }}
              className={`mapa-camada mapa-camada-${g}`}
              width={LARGURA}
              height={ALTURA}
              {...(g === 0 ? { role: "img", "aria-label": "Mapa do escritório com as salas e um boneco por chat" } : { "aria-hidden": true })}
            />
          ))}
          {estado === "pronto" && (
            <>
              <div className="mapa-bonecos mapa-bonecos-baixo">
                {planta.cadeiras.map((lugar, k) => {
                  const c = ocupadas.get(k + 1);
                  if (!c) return <span key={`vazia-${k}`} className="cadeira-vazia" data-cadeira-vazia={k + 1} aria-hidden="true" style={{ left: pct(lugar.x - 4, LARGURA), top: pct(lugar.y + 6, ALTURA), width: pct(T + 8, LARGURA), height: pct(2 * T - 8, ALTURA) }} />;
                  return (
                    <ClienteNoMapa
                      key={c.id}
                      c={{ ...c, posicao: k + 1 }}
                      lugar={lugar}
                      linha={linhasDaFolha < 2 ? 0 : 1 + (k % (linhasDaFolha - 1))}
                      linhas={linhasDaFolha}
                      escolhido={c.id === clienteEscolhido}
                      largura={LARGURA}
                      altura={ALTURA}
                      arraste={arrastado?.id === c.id ? arrastado : null}
                      aoApertar={apertarCliente(c)}
                      aoMover={moverCliente}
                      aoSoltar={soltarCliente(c)}
                      aoTocar={() => aoTocarCliente?.(c)}
                    />
                  );
                })}
                {sentados.filter((s) => !s.olhaParaCima).map((s) => <BonecoNoMapa key={chaveDe(s)} s={s} linhas={linhasDaFolha} aoTocar={aoTocar} escolhido={!s.convidado && s.boneco.id === escolhido} largura={LARGURA} altura={ALTURA} />)}
              </div>
              <div className="mapa-bonecos mapa-bonecos-cima">
                {sentados.filter((s) => s.olhaParaCima).map((s) => <BonecoNoMapa key={chaveDe(s)} s={s} linhas={linhasDaFolha} aoTocar={aoTocar} escolhido={!s.convidado && s.boneco.id === escolhido} largura={LARGURA} altura={ALTURA} />)}
              </div>
              {planta.faixas.length > 0 && (
                <div className="mapa-faixas">
                  {planta.faixas.map((f, i) => {
                    const dados = faixasDeClientes.find((x) => x.faixa === f.faixa);
                    return (
                      <div key={f.faixa} className="faixa-abc" data-faixa-abc={f.faixa} style={{ left: pct(f.x, LARGURA), top: pct(f.y, ALTURA), width: pct(f.largura, LARGURA), height: pct(f.altura, ALTURA) }}>
                        {i > 0 && <span className="faixa-divisoria" aria-hidden="true" />}
                        <span className="faixa-placa" data-placa-faixa={f.faixa}>
                          <span>{f.faixa}</span> <span>· {dados?.clientes ?? 0} {dados?.clientes === 1 ? "cliente" : "clientes"}</span> <span>· {Math.round((dados?.parte ?? 0) * 100)}% da receita</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="mapa-rotulos" aria-hidden="true">
                {sentados.map((s) => (
                  <NomeDoBoneco key={chaveDe(s)} s={s} largura={LARGURA} altura={ALTURA} inteiro={compacto} />
                ))}
                {sentados.map((s) => (
                  <MetaDoDiaNoMapa key={`meta-${chaveDe(s)}`} s={s} largura={LARGURA} altura={ALTURA} />
                ))}
                {sentados.map((s) => (
                  <VigiaNoMapa key={`vigia-${chaveDe(s)}`} s={s} largura={LARGURA} altura={ALTURA} />
                ))}
                {sentados.map((s) => (
                  <CampanhaNoMapa key={`campanha-${chaveDe(s)}`} s={s} largura={LARGURA} altura={ALTURA} />
                ))}
                {reservado && (
                  // o boneco do Leitor de WhatsApp sentado na mesa dele (só desenho: o toque vai para o botão do lugar)
                  <span
                    className="boneco-leitor"
                    data-boneco-leitor
                    aria-hidden="true"
                    style={{ left: pct(reservado.x, LARGURA), top: pct(reservado.y, ALTURA), width: pct(T, LARGURA), height: pct(2 * T, ALTURA), "--linha": linhasDaFolha < 2 ? 0 : 1 + (7 % (linhasDaFolha - 1)), "--linhas": Math.max(linhasDaFolha, 1), "--coluna": reservado.olhaParaCima ? 1 : 0, "--atraso": "-1.4s" } as CSSProperties}
                  >
                    <span className="boneco-corpo" />
                  </span>
                )}
                {reservado && (
                  <button
                    type="button"
                    className="lugar-reservado"
                    data-reservado={LEITOR_DE_WHATSAPP}
                    aria-label={`${LEITOR_DE_WHATSAPP}, ${estadoDoLeitor(leitor).selo ?? "humor da última leitura"}: abrir a ficha`}
                    title={[LEITOR_DE_WHATSAPP, FUNCAO_DOS_LIDERES[LEITOR_DE_WHATSAPP], estadoDoLeitor(leitor).status].filter(Boolean).join(" · ")}
                    onClick={() => aoTocarReservado?.(LEITOR_DE_WHATSAPP)}
                    style={{ left: pct(reservado.x - T * 0.5, LARGURA), top: pct(reservado.y - T * 0.6, ALTURA), width: pct(T * 2, LARGURA), height: pct(T * 3.6, ALTURA) }}
                  />
                )}
                {reservado && (
                  <span className="boneco-rotulo rotulo-reservado" data-rotulo-reservado data-com-conexao={conexaoDoLeitor ? true : undefined} style={{ left: pct(reservado.x + T / 2, LARGURA), top: pct(reservado.y, ALTURA) }}>
                    {conexaoDoLeitor ? <i data-conexao-whatsapp={conexaoDoLeitor.cor} title={conexaoDoLeitor.titulo} aria-label={`WhatsApp ${conexaoDoLeitor.cor}: ${conexaoDoLeitor.titulo}`} role="img" /> : <i aria-hidden="true" />}
                    {nomeCurto(LEITOR_DE_WHATSAPP)}
                  </span>
                )}
                {reservadoReunioes && (
                  // o boneco do Leitor de Reuniões, no mesmo estilo (só desenho: o toque vai para o botão do lugar)
                  <span
                    className="boneco-leitor"
                    data-boneco-leitor-reunioes
                    aria-hidden="true"
                    style={{ left: pct(reservadoReunioes.x, LARGURA), top: pct(reservadoReunioes.y, ALTURA), width: pct(T, LARGURA), height: pct(2 * T, ALTURA), "--linha": linhasDaFolha < 2 ? 0 : 1 + (4 % (linhasDaFolha - 1)), "--linhas": Math.max(linhasDaFolha, 1), "--coluna": reservadoReunioes.olhaParaCima ? 1 : 0, "--atraso": "-2.6s" } as CSSProperties}
                  >
                    <span className="boneco-corpo" />
                  </span>
                )}
                {reservadoReunioes && (
                  <button
                    type="button"
                    className="lugar-reservado"
                    data-reservado-reunioes
                    aria-label={`${LEITOR_DE_REUNIOES}, ${statusReunioes.nome}: abrir a ficha`}
                    title={[LEITOR_DE_REUNIOES, FUNCAO_DOS_LIDERES[LEITOR_DE_REUNIOES], statusReunioes.nome, leitorDeReunioes?.rodadaEm ? `última roda ${leitorDeReunioes.rodadaEm}` : null].filter(Boolean).join(" · ")}
                    onClick={() => aoTocarReservado?.(LEITOR_DE_REUNIOES)}
                    style={{ left: pct(reservadoReunioes.x - T * 0.5, LARGURA), top: pct(reservadoReunioes.y - T * 0.6, ALTURA), width: pct(T * 2, LARGURA), height: pct(T * 3.6, ALTURA) }}
                  />
                )}
                {reservadoReunioes && (
                  <span className="boneco-rotulo rotulo-reservado" data-rotulo-reunioes data-com-conexao style={{ left: pct(reservadoReunioes.x + T / 2, LARGURA), top: pct(reservadoReunioes.y, ALTURA) }}>
                    <i data-estado-reunioes={leitorDeReunioes?.estado ?? "aguardando"} title={statusReunioes.nome} aria-label={`${LEITOR_DE_REUNIOES}: ${statusReunioes.nome}`} role="img" />
                    {nomeCurto(LEITOR_DE_REUNIOES)}
                  </span>
                )}
                {!compacto &&
                  planta.lugares
                    .filter((l) => l.sala === "Retenção")
                    .map((l) => {
                      const nome = l === reservado ? LEITOR_DE_WHATSAPP : l === reservadoReunioes ? LEITOR_DE_REUNIOES : sentados.find((s) => s.lugar === l)?.boneco.nome;
                      const funcao = nome ? FUNCAO_DOS_LIDERES[nome] : undefined;
                      return funcao ? (
                        <span key={`funcao-${l.x}-${l.y}`} className="funcao-lider" data-funcao-lider={nome} style={{ left: pct(l.x + T, LARGURA), top: pct(l.y - 2 + T * 4.1, ALTURA), width: pct(T * 3.8, LARGURA) }}>
                          {funcao}
                          {l === reservado && (estadoDoLeitor(leitor).status || conexaoDoLeitor?.caiuAs) && (
                            <span className="status-leitor" data-status-leitor data-parada={estadoDoLeitor(leitor).parada || undefined}>
                              {conexaoDoLeitor?.caiuAs && <b data-caiu-whatsapp>caiu às {conexaoDoLeitor.caiuAs}</b>}
                              {conexaoDoLeitor?.caiuAs && estadoDoLeitor(leitor).status ? " · " : null}
                              {estadoDoLeitor(leitor).status}
                            </span>
                          )}
                          {l === reservadoReunioes && (
                            <span className="status-leitor" data-status-reunioes={leitorDeReunioes?.estado ?? "aguardando"}>
                              {leitorDeReunioes?.estado === "verde" ? `rodou ${leitorDeReunioes.rodadaEm}` : statusReunioes.nome}
                            </span>
                          )}
                        </span>
                      ) : null;
                    })}
                {reservado && estadoDoLeitor(leitor).selo && (
                  <span className="meta-dia-boneco selo-leitor" data-reservado-selo data-estado={estadoDoLeitor(leitor).estado} style={{ left: pct(reservado.x + T * 1.02, LARGURA), top: pct(reservado.y + T * 0.85, ALTURA), maxWidth: pct(T * 2.7, LARGURA) }}>
                    {estadoDoLeitor(leitor).selo}
                  </span>
                )}
                {reservado && leitor?.leitura && (
                  <span className="vigia-boneco" data-leitor-humor title={`última leitura (${leitor.leitura.em}): ${leitor.leitura.vermelhos} vermelhos, ${leitor.leitura.amarelos} amarelos, ${leitor.leitura.verdes} verdes`} style={{ left: pct(reservado.x + T * 1.02, LARGURA), top: pct(reservado.y + T * 0.85, ALTURA) }}>
                    {(["vermelho", "amarelo", "verde"] as const).map((c) => (
                      <b key={c} data-cor={c}>
                        {leitor.leitura![c === "vermelho" ? "vermelhos" : c === "amarelo" ? "amarelos" : "verdes"]}
                      </b>
                    ))}
                  </span>
                )}

                {planta.cadeiras.map((lugar, k) => {
                  const c = ocupadas.get(k + 1);
                  if (!c || arrastado?.id === c.id) return null;
                  const h = c.humor;
                  return (
                    <span key={`humor-${c.id}`} className="barra-humor" data-humor-cliente={c.id} data-sem-leitura={!h?.ultima || undefined} title={tituloDoHumor(h)} style={{ left: pct(lugar.x, LARGURA), top: pct(lugar.y + 2 * T, ALTURA), width: pct(T, LARGURA) }}>
                      {(h?.dias ?? Array.from({ length: 7 }, () => null)).map((cor, i) => (
                        <i key={i} data-cor={cor ?? "sem"} />
                      ))}
                    </span>
                  );
                })}
                {planta.cadeiras.map((lugar, k) => {
                  // grupo de clientes: a etiqueta com o MRR somado
                  const c = ocupadas.get(k + 1);
                  if (!c?.grupo || c.prePago || arrastado?.id === c.id) return null;
                  return (
                    <span key={`mrr-${c.id}`} className="selo-pre-pago selo-grupo" data-mrr-grupo={c.id} title={motivosDoCliente(c)} style={{ left: pct(lugar.x + T / 2, LARGURA), top: pct(lugar.y + 2.55 * T, ALTURA) }}>
                      {dinheiroCurto(c.mensalidade ?? 0)} · {c.grupo.membros.length}
                    </span>
                  );
                })}
                {planta.cadeiras.map((lugar, k) => {
                  const c = ocupadas.get(k + 1);
                  if (!c?.prePago || arrastado?.id === c.id) return null;
                  return (
                    <span key={`pp-${c.id}`} className="selo-pre-pago" data-pre-pago={c.id} style={{ left: pct(lugar.x + T / 2, LARGURA), top: pct(lugar.y + 2.55 * T, ALTURA) }}>
                      pré-pago
                    </span>
                  );
                })}
                {planta.cadeiras.map((lugar, k) => {
                  const c = ocupadas.get(k + 1);
                  if (!c || arrastado?.id === c.id) return null;
                  return (
                    <span key={c.id} className="boneco-rotulo rotulo-cliente" data-rotulo-cliente={c.id} data-saude-cliente={c.saude?.cor} title={motivosDoCliente(c)} style={{ left: pct(lugar.x + T / 2, LARGURA), top: pct(lugar.y, ALTURA) }}>
                      {c.saude && <i className="bolinha-saude" data-cor={c.saude.cor} aria-hidden="true" />}
                      {nomeCurto(c.nome)}
                    </span>
                  );
                })}
              </div>
            </>
          )}
          {desenhado && (
            <>
              <svg className="mapa-ligacoes" viewBox={`0 0 ${LARGURA} ${ALTURA}`} aria-hidden="true">
                {ligacoes.filter((l) => salasDoAndar.has(l.de) && salasDoAndar.has(l.para)).map((l) => {
                  const a = centroDaSala(l.de);
                  const b = centroDaSala(l.para);
                  if (!a || !b) return null;
                  return <line key={`${l.de}-${l.para}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} data-ligacao={`${l.de}→${l.para}`} />;
                })}
              </svg>
              {aoTocarMesa && planta.reuniao && (
                <button
                  type="button"
                  className="mesa-reuniao"
                  data-mesa-reuniao
                  aria-label="Mesa de reunião: convocar reunião"
                  title="Convocar reunião"
                  onClick={(e) => (e.stopPropagation(), aoTocarMesa())}
                  style={{ left: pct(planta.reuniao.mesa.x, LARGURA), top: pct(planta.reuniao.mesa.y, ALTURA), width: pct(planta.reuniao.mesa.largura, LARGURA), height: pct(planta.reuniao.mesa.altura, ALTURA) }}
                />
              )}
              {visaoDaDirecao &&
                (() => {
                  const s = sentados.find((x) => !x.convidado && x.boneco.sala === "Direção");
                  return s ? <HumorDaDirecao key="humor-direcao" s={s} v={visaoDaDirecao} largura={LARGURA} altura={ALTURA} aoAbrir={aoAbrirVisao} /> : null;
                })()}
              {visaoDaDirecao &&
                planta.salas
                  .filter((s) => s.sala === "Direção")
                  .map((s) => <PlacaDaVisao key="placa-visao" sala={s} v={visaoDaDirecao} largura={LARGURA} altura={ALTURA} aoAbrir={aoAbrirVisao} />)}
              {financeiro &&
                planta.salas
                  .filter((s) => s.sala === "Financeiro")
                  .map((s) => <PlacaFinanceira key="placa-financeira" sala={s} f={financeiro} largura={LARGURA} altura={ALTURA} aoAbrir={aoAbrirFinanceiro} />)}
              {planta.salas.map((s) => (
                <PlacasDaSala key={s.sala} sala={s} placa={placas.find((p) => p.sala === s.sala)} largura={LARGURA} altura={ALTURA} sobra={semMesa.get(s.sala)} aoGerenciar={aoGerenciar} aoAbrirPainel={aoAbrirPainel} metasDoDia={s.sala === "Aquisição" ? metasDoDiaDaSala : null} saudeDosClientes={s.sala === "Clientes" && !compacto ? saudeDosClientes : null} quebrarSaude={larguraCheia} placaDaRetencao={s.sala === "Clientes" ? placas.find((p) => p.sala === "Retenção") : undefined} />
              ))}
            </>
          )}
          {estado === "sem-arte" && (
            <p className="mapa-aviso" role="alert">
              A arte do escritório ainda não está na pasta privada <strong>escritorio-arte</strong> do Supabase.
            </p>
          )}
          {estado === "sem-bonecos" && (
            <p className="mapa-aviso mapa-aviso-canto" role="alert">
              Falta o arquivo <strong>{BONECOS}</strong> na pasta escritorio-arte do Supabase.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
