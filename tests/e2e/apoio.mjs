// Peças comuns às partes do teste de navegador: o banco de mentira com a
// estrutura do arquivo de áreas real, o site já compilado e o placar.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { criarBancoFalso } from "../apoio/banco-falso.ts";
import { CHAVE_SECRETA_NOVA } from "../apoio/chaves.ts";
import { gerarHashSenha } from "../../src/lib/senha.ts";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const SENHA = "senha de teste bem comprida 42";
export const CAPTURAS = process.env.E2E_CAPTURAS ?? path.join(tmpdir(), "escritorio-e2e");
mkdirSync(CAPTURAS, { recursive: true });
export const captura = (nome) => path.join(CAPTURAS, `${nome}.png`);

export const config = JSON.parse(readFileSync(path.join(RAIZ, "config/cerebro-areas.json"), "utf8"));
export const dormir = (ms) => new Promise((pronto) => setTimeout(pronto, ms));
export const comPontos = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Anota o resultado de cada conferência. Guarda o texto para as partes, que rodam juntas, não se misturarem na tela. */
export function criarPlacar(parte) {
  const linhas = [];
  const falhas = [];
  let passou = 0;
  return {
    secao: (titulo) => linhas.push("", titulo),
    informa: (texto) => linhas.push(`  (informativo: ${texto})`),
    confere(nome, condicao, detalhe = "") {
      if (condicao) {
        passou++;
        linhas.push(`  ok  ${nome}`);
      } else {
        falhas.push(`${parte}: ${nome}`);
        linhas.push(`  FALHOU  ${nome}${detalhe ? `  → ${detalhe}` : ""}`);
      }
    },
    /** Um erro que interrompeu a parte no meio também é falha. */
    interrompe(erro) {
      falhas.push(`${parte}: parou no meio`);
      linhas.push(`  FALHOU  a parte parou no meio  → ${erro?.stack ?? erro}`);
    },
    texto: () => linhas.join("\n"),
    total: () => passou,
    falhas: () => falhas,
  };
}

/** Dados de exemplo, um conjunto por tabela do arquivo de áreas. Nenhum número é real. */
function tabelasDeExemplo(atrasoDataMs) {
  const agora = Date.now();
  const tabelas = {};
  let n = 0;
  for (const area of config.areas) {
    for (const t of area.tabelas) {
      n++;
      const linhas = n % 9 === 0 ? 0 : n * 13 + 5;
      const diasAtras = n % 3 === 0 ? 2 : 40 + n;
      const data = new Date(agora - diasAtras * 86_400_000).toISOString().replace("Z", "+00:00");
      tabelas[t.tabela] = t.grande
        ? { linhas: 241_000, estimativa: 240_100, datas: { [t.data]: data }, atrasoDataMs }
        : t.data
          ? { linhas, datas: { [t.data]: linhas === 0 ? null : data } }
          : { linhas };
    }
  }
  tabelas.cerebro_salas = {
    linhas: 6,
    registros: ["Teste Odonto", "Evoluze Local", "EUA", "SaaS", "Evoluze a empresa", "Base"].map((nome, i) => ({
      id: i + 1, nome, estado: "aberta", canal: null, ordem: i + 1, arquivada: false, etapa: i === 0 ? "em_teste" : "ideia",
      // EUA criada há 10 dias e SaaS há 20, as duas sem registro: aparecem com zzz no escritório.
      created_at: new Date(agora - ({ 3: 10, 4: 20 }[i + 1] ?? 1) * 86_400_000).toISOString(),
    })),
    gravavel: true,
  };
  // Conteúdo das salas (exemplos ilustrativos). As tabelas do escritório aceitam escrita; as do painel, não.
  const itens = [
    { id: 1, sala_id: 1, tipo: "dentro", texto: "Página de captura no ar", ordem: 1, resolvido: false },
    { id: 2, sala_id: 1, tipo: "definido", texto: "Público: dentistas de São Paulo", ordem: 2, resolvido: true },
    { id: 3, sala_id: 1, tipo: "falta", texto: "Preço do teste", ordem: 3, resolvido: false },
    { id: 4, sala_id: 1, tipo: "falta", texto: "Quem atende os leads", ordem: 4, resolvido: false },
    { id: 5, sala_id: 1, tipo: "participante", texto: "Direção", ordem: 5, resolvido: false },
    { id: 6, sala_id: 3, tipo: "falta", texto: "Abrir empresa nos EUA", ordem: 1, resolvido: false },
  ].map((i) => ({ ...i, created_at: new Date(agora - 86_400_000).toISOString(), updated_at: new Date(agora - 86_400_000).toISOString() }));
  tabelas.cerebro_itens = { linhas: itens.length, registros: itens, gravavel: true };
  const registros = [
    { id: 1, sala_id: 1, origem: "Direção", tipo: "decisao", texto: "Teste Odonto começa pelo Meta Ads", created_at: new Date(agora - 3 * 86_400_000).toISOString() },
    { id: 2, sala_id: null, origem: "chat avulso", tipo: "achado", texto: "Custo por lead caiu na semana", created_at: new Date(agora - 2 * 86_400_000).toISOString() },
    { id: 3, sala_id: null, origem: "Direção", tipo: "decisao", texto: "Meta do ano: 20 clientes ativos", created_at: new Date(agora - 1 * 86_400_000).toISOString() },
    { id: 4, sala_id: null, origem: "Radar", tipo: "resultado", texto: "Radar achou 3 ideias de infoproduto", created_at: new Date(agora - 4 * 86_400_000).toISOString() },
    // Escritório: origem em caixa alta e com acento diferente cai no mesmo boneco; 10 e 20 dias dão zzz.
    { id: 5, sala_id: null, origem: "painel de exemplo", tipo: "achado", texto: "Faturamento do mês fechou", created_at: new Date(agora - 10 * 86_400_000).toISOString() },
    { id: 6, sala_id: null, origem: "SEQUENCIA 2.0", tipo: "pendencia", texto: "Gravar a aula 2", created_at: new Date(agora - 20 * 86_400_000).toISOString() },
    { id: 7, sala_id: null, origem: "Pessoal avulso", bloco: "Pessoal", tipo: "achado", texto: "Chat avulso com bloco", created_at: new Date(agora - 1 * 86_400_000).toISOString() },
    { id: 8, sala_id: null, origem: "Loja Exemplo (aviso diário)", bloco: "Evoluze", tipo: "achado", texto: "Aviso diário enviado à loja", created_at: new Date(agora - 1 * 86_400_000).toISOString() },
  ];
  tabelas.cerebro_registros = { ...tabelas.cerebro_registros, linhas: registros.length, registros, gravavel: true };
  tabelas.cerebro_links = { linhas: 1, registros: [{ id: 1, sala_id: 1, titulo: "Página do teste", url: "https://exemplo.com/teste", tipo: "site", ordem: 1 }], gravavel: true };
  tabelas.clientes = {
    ...tabelas.clientes,
    registros: [
      { id: "c1000000-0000-4000-8000-000000000001", nome: "Clínica Odonto Exemplo", status: "ativo", plataforma: "Meta", valor_mensal: 1500, data_entrada: "2025-06-02", origem: "indicação", churn_data: null, churn_motivo: null },
      { id: "c1000000-0000-4000-8000-000000000002", nome: "Loja Exemplo", status: "ativo", plataforma: "Google", valor_mensal: 2200, data_entrada: null, origem: "Instagram", churn_data: null, churn_motivo: null },
      { id: "c1000000-0000-4000-8000-000000000003", nome: "Cliente Antigo Exemplo", status: "churn", plataforma: "Meta", valor_mensal: 900, data_entrada: null, origem: null, churn_data: new Date(agora).toISOString().slice(0, 8) + "01", churn_motivo: "Exemplo ilustrativo: cortou verba" },
    ],
  };
  // Sala Clientes: a cadeira e o logo de cada cliente (tabelas do escritório, aceitam escrita).
  tabelas.cerebro_cadeiras_clientes = { linhas: 0, registros: [], gravavel: true };
  tabelas.cerebro_logos_clientes = { linhas: 0, registros: [], gravavel: true };
  // Vigia de Gasto: o cadastro de tetos do painel de tráfego (só leitura).
  tabelas.cliente_tetos_midia = { linhas: 0, registros: [] };
  // Vigia de Gasto: o status de saldo que o painel grava (só leitura).
  tabelas.account_saldo_status = { linhas: 0, registros: [] };
  // Leitor de WhatsApp: só a hora de chegada das mensagens (o texto nunca é lido).
  tabelas.whatsapp_mensagens = { linhas: 2, registros: [{ criado_em: new Date(agora - 3_600_000).toISOString() }, { criado_em: new Date(agora - 7_200_000).toISOString() }] };
  // Reator: os seis blocos, alguns participantes (exemplos ilustrativos), faturas e leads do mês.
  const hoje = new Date(agora).toISOString().slice(0, 10);
  tabelas.cerebro_blocos = {
    linhas: 6,
    registros: ["Evoluze", "Incubadora", "Marca pessoal", "Estudos", "Pessoal", "Direção"].map((nome, i) => ({ id: i + 1, nome, ordem: i + 1 })),
  };
  tabelas.cerebro_salas.registros.forEach((sala) => (sala.bloco_id = sala.id <= 4 ? 2 : 1));
  tabelas.cerebro_participantes = {
    linhas: 7,
    registros: [
      { id: 1, nome: "Direção", sala: "Direção", mesa: null, bloco_id: 6, origem: "Direção", status: "validado", ordem: 1 },
      { id: 2, nome: "Radar", sala: "Incubadora", mesa: "Infoprodutos", bloco_id: 2, origem: "Radar", status: "em_teste", ordem: 1, etapa: "em teste", desempenho: "bom", motivo_desempenho: "3 ideias novas na semana" },
      { id: 3, nome: "Sequência 2.0", sala: "Incubadora", mesa: "Infoprodutos", bloco_id: 2, origem: "Sequência 2.0", status: "ideia", ordem: 2, desempenho: "ruim", motivo_desempenho: "sem venda ainda" },
      { id: 4, nome: "Instagram Reel", sala: "Conteúdo", mesa: null, bloco_id: 3, origem: "Instagram Reel", status: "validado", ordem: 1, url_chat: "https://claude.ai/chat/exemplo" },
      { id: 5, nome: "Painel de Exemplo", sala: "Financeiro", mesa: null, bloco_id: 1, origem: "Painel de Exemplo", status: "em_teste", ordem: 1 },
      { id: 6, nome: "Você", sala: "CEO", mesa: null, bloco_id: 6, origem: "Você", status: "validado", ordem: 1 },
      // chat antigo da sala Clientes: vira o cliente de mesmo nome
      { id: 7, nome: "Loja Exemplo (aviso diário)", sala: "Clientes", mesa: null, bloco_id: 1, origem: "Loja Exemplo (aviso diário)", status: "validado", ordem: 1 },
    ].map((p) => ({ etapa: null, desempenho: null, motivo_desempenho: null, url_chat: null, atualizado_em: null, salas_convidado: [], arquivado: false, ...p })),
    gravavel: true,
  };
  // Metas das salas (as mesmas que o banco começou).
  tabelas.cerebro_metas = {
    linhas: 7,
    registros: [
      { id: 1, sala: "Retenção", indicador: "perda_saidas_mes", valor_meta: 1000, sentido: "maximo", periodo: "mes", ativa: true },
      { id: 2, sala: "Retenção", indicador: "clientes_ativos", valor_meta: 15, sentido: "minimo", periodo: "mes", ativa: true },
      { id: 3, sala: "Aquisição", indicador: "propostas_semana", valor_meta: 5, sentido: "minimo", periodo: "semana", ativa: true },
      { id: 4, sala: "Aquisição", indicador: "fechados_mes", valor_meta: 2, sentido: "minimo", periodo: "mes", ativa: true },
      { id: 5, sala: "Financeiro", indicador: "mensalidade_ativa", valor_meta: 20000, sentido: "minimo", periodo: "mes", ativa: true, subida_mensal: 1500, inicio: "2027-01-01", teto: 35000 },
      { id: 6, sala: "Financeiro", indicador: "recebido_mes", valor_meta: 0, sentido: "minimo", periodo: "mes", ativa: true },
      { id: 7, sala: "Incubadora", indicador: "frentes_em_teste", valor_meta: 2, sentido: "maximo", periodo: "mes", ativa: true },
    ].map((m) => ({ subida_mensal: null, inicio: null, teto: null, ...m })),
    gravavel: true,
  };
  // Conexões: um registro do Financeiro cita a Incubadora.
  tabelas.cerebro_conexoes = { linhas: 1, registros: [{ id: 1, registro_id: 5, sala_origem: "Financeiro", sala_destino: "Incubadora" }] };
  tabelas.faturas = {
    ...tabelas.faturas,
    registros: [
      { id: "f1", valor: 1500, status: "recebido", recebido_em: hoje },
      { id: "f2", valor: 2200, status: "pendente", recebido_em: null },
    ],
  };
  // Financeiro: despesas do mês (vazias por padrão; a parte placa-financeira preenche)
  tabelas.despesas = { linhas: 0, registros: [] };
  tabelas.leads = { ...tabelas.leads, registros: [{ id: "l1", created_at: new Date(agora).toISOString() }, { id: "l2", created_at: new Date(agora).toISOString() }] };
  // James: dois retratos (exemplos ilustrativos), promessas e o link da conversa.
  const diaAtras = (n) => new Date(agora - n * 86_400_000).toISOString();
  tabelas.cerebro_james_retratos = {
    linhas: 2,
    registros: [
      { id: 1, criado_em: diaAtras(7), nota: 48, partes: { caixa: 10, retencao: 12, aquisicao: 8, execucao: 9, foco: 9 }, metricas: { mensalidade_ativa: 3200, leads_30d: 20 }, resumo: "Primeiro retrato.", previsao: "Sem previsão.", pergunta_semana: "Qual frente você fecha?", resposta_pergunta: "Fecho o teste de exemplo." },
      { id: 2, criado_em: diaAtras(1), nota: 55, partes: { caixa: 12, retencao: 13, aquisicao: 10, execucao: 11, foco: 9 }, metricas: { mensalidade_ativa: 3700, leads_30d: 26 }, resumo: "Caixa subiu e aquisição melhorou.", previsao: "No ritmo atual, a meta fica para depois.", pergunta_semana: "O que você corta esta semana?", resposta_pergunta: null },
    ],
  };
  tabelas.cerebro_james_promessas = {
    linhas: 3,
    registros: [
      { id: 1, criado_em: diaAtras(5), texto: "Ligar para dois clientes", prazo: hoje.slice(0, 8) + "01", status: "aberta" },
      { id: 2, criado_em: diaAtras(2), texto: "Fechar uma frente", prazo: null, status: "aberta" },
      { id: 3, criado_em: diaAtras(9), texto: "Já cumprida", prazo: null, status: "cumprida" },
    ],
  };
  tabelas.cerebro_james_config = { linhas: 0, registros: [], gravavel: true };
  tabelas.cerebro_reunioes = { linhas: 0, registros: [], gravavel: true };
  // E2E_DADOS: um .json com tabelas cerebro_* copiadas do banco, guardado fora do repositório, para conferir com dado real.
  if (process.env.E2E_DADOS)
    for (const [tabela, registros] of Object.entries(JSON.parse(readFileSync(process.env.E2E_DADOS, "utf8")))) tabelas[tabela] = { linhas: registros.length, registros, gravavel: true };
  return tabelas;
}

/**
 * Um cenário completo e isolado: banco de mentira próprio e site numa porta só dele.
 * Cada parte do teste usa o seu, então uma não enxerga os pedidos nem o freio de tentativas da outra.
 */
export async function criarCenario({ porta, atrasoDataMs = 1500 }) {
  const tabelas = tabelasDeExemplo(atrasoDataMs);
  const banco = criarBancoFalso(CHAVE_SECRETA_NOVA, tabelas, arteDeTeste());
  const servidorBanco = await banco.servir();
  const BASE = `http://127.0.0.1:${porta}`;

  async function subirSite(env) {
    const processo = spawn(process.execPath, [path.join(RAIZ, "node_modules/next/dist/bin/next"), "start", "-p", String(porta), "-H", "127.0.0.1"], {
      cwd: RAIZ,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let saida = "";
    processo.stdout.on("data", (d) => (saida += d));
    processo.stderr.on("data", (d) => (saida += d));
    for (let i = 0; i < 200; i++) {
      if (processo.exitCode !== null) throw new Error(`o site não subiu:\n${saida}`);
      try {
        await fetch(`${BASE}/icon.svg`);
        return { parar: () => new Promise((pronto) => (processo.once("exit", pronto), processo.kill("SIGTERM"))), saida: () => saida };
      } catch {
        await dormir(100);
      }
    }
    processo.kill("SIGKILL");
    throw new Error(`o site não respondeu:\n${saida}`);
  }

  return {
    BASE,
    tabelas,
    banco,
    urlDoBanco: servidorBanco.url,
    NOMES_TECNICOS: Object.keys(tabelas),
    /** Consultas de uma leitura completa do Cérebro: uma por tabela do arquivo de áreas, mais a data da tabela grande. */
    POR_LEITURA: config.areas.reduce((soma, area) => soma + area.tabelas.length + area.tabelas.filter((t) => t.grande && t.data).length, 0),
    /** Soma do que o banco tem, com a estimativa no lugar da contagem na tabela grande. Tabela com erro fica de fora. */
    totalEsperado() {
      let soma = 0;
      for (const area of config.areas) {
        for (const { tabela, grande } of area.tabelas) if (!tabelas[tabela].erroStatus) soma += grande ? tabelas[tabela].estimativa : tabelas[tabela].linhas;
      }
      return soma;
    },
    ambiente: (codigoDaSenha) => ({ SUPABASE_URL: servidorBanco.url, SUPABASE_SERVICE_ROLE_KEY: CHAVE_SECRETA_NOVA, ESCRITORIO_SENHA_HASH: codigoDaSenha }),
    semSeguir: (caminho, opcoes = {}) => fetch(BASE + caminho, { redirect: "manual", ...opcoes }),
    subirSite,
    fecharBanco: () => servidorBanco.fechar(),
  };
}

// Gerar o código da senha é lento de propósito; as partes dividem um só.
let codigoPronto;

/** Sobe um cenário já configurado, roda o teste nele e desmonta tudo, dê certo ou errado. */
export async function comSitePronto(opcoes, testar) {
  const cenario = await criarCenario(opcoes);
  try {
    const site = await cenario.subirSite({ ...cenario.ambiente(await (codigoPronto ??= gerarHashSenha(SENHA))), ...(opcoes.env ?? {}) });
    try {
      await testar(cenario);
    } finally {
      await site.parar();
    }
  } finally {
    await cenario.fecharBanco();
  }
}

/** Entra com a senha certa e para na página inicial, sem esperar o banco responder. */
export async function entrar(pagina, BASE) {
  await pagina.goto(`${BASE}/entrar`);
  await pagina.getByLabel("Senha", { exact: true }).fill(SENHA);
  await pagina.getByRole("button", { name: "Entrar", exact: true }).click();
  await pagina.waitForURL(`${BASE}/`);
}

/** Espera o total geral da tela em uso mostrar o número. O Next guarda telas anteriores escondidas na página; essas não contam. */
export const esperarTotal = (pagina, numero) =>
  pagina.waitForFunction((esperado) => [...document.querySelectorAll("[data-total-geral]")].some((e) => e.getClientRects().length > 0 && e.textContent?.includes(esperado)), comPontos(numero), { timeout: 15_000 });

/**
 * Espera a tela de entrada aparecer por uma recarga completa da página, e não por cima da tela anterior.
 * Não use `waitForURL` aqui: duas recargas para o mesmo endereço podem se cruzar, e ele reclama da que foi cancelada.
 */
export async function esperarRecargaNaEntrada(pagina) {
  await pagina.waitForFunction(() => performance.getEntriesByType("navigation")[0]?.name.endsWith("/entrar"), null, { timeout: 15_000 });
  await pagina.getByLabel("Senha", { exact: true }).waitFor();
}

/** Faz o relógio do navegador andar, para a leitura da tela vencer sem esperar os 10 segundos. Só em páginas de `abrirCerebro`. */
export const adiantar = (pagina, ms) => pagina.evaluate((quanto) => (window.adiantado = (window.adiantado ?? 0) + quanto), ms);
export const reabrirAba = (pagina) => pagina.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

/** Um navegador novo, já dentro do escritório e com o Cérebro inteiro na tela. */
export async function abrirCerebro(navegador, cenario, BASE = cenario.BASE, tamanho = { width: 390, height: 664 }) {
  const contexto = await navegador.newContext({ viewport: tamanho });
  await contexto.addInitScript(() => {
    const agora = Date.now;
    Date.now = () => agora.call(Date) + (window.adiantado ?? 0);
  });
  const pagina = await contexto.newPage();
  await entrar(pagina, BASE);
  await esperarTotal(pagina, cenario.totalEsperado());
  await pagina.locator(".rede.pronta").waitFor();
  return pagina;
}

export const avisoSemInternet = (pagina) => pagina.locator(".sem-internet:visible");
export const botaoAtualizar = (pagina) => pagina.getByRole("button", { name: "Atualizar" });

/** Junta os erros que o navegador escreve no console. */
export function ouvirErros(pagina) {
  const erros = [];
  pagina.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  pagina.on("pageerror", (e) => erros.push(String(e)));
  return erros;
}

/** Abre "Detalhes técnicos" no painel da área, onde fica a lista de tabelas. Fica aberto ao trocar de área. */
export async function abrirDetalhes(pagina) {
  const detalhes = pagina.locator("details.tecnico").first();
  await detalhes.waitFor({ state: "attached" });
  if (!(await detalhes.evaluate((d) => d.open))) await detalhes.locator("summary").click();
}

/**
 * Quantos pedidos a leitura dos números do Cérebro fez (todos pedem uma linha só).
 * Deixa de fora o conteúdo de uma área aberta, que é lido à parte, quando ela abre.
 */
export const pedidosDoRetrato = (banco) => banco.pedidos.filter((p) => p.consulta.limit === "1").length;

/** PNG de uma cor só, para o teste não depender da arte comprada (que não fica no repositório). */
function pngLiso(largura, altura, [r, g, b, a]) {
  const crc = (buf) => {
    let c = ~0;
    for (const byte of buf) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return ~c >>> 0;
  };
  const pedaco = (tipo, dados) => {
    const cab = Buffer.alloc(8);
    cab.writeUInt32BE(dados.length, 0);
    cab.write(tipo, 4, "ascii");
    const fim = Buffer.alloc(4);
    fim.writeUInt32BE(crc(Buffer.concat([cab.subarray(4), dados])), 0);
    return Buffer.concat([cab, dados, fim]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const linha = Buffer.alloc(1 + largura * 4);
  for (let x = 0; x < largura; x++) linha.set([r, g, b, a], 1 + x * 4);
  const bruto = Buffer.concat(Array.from({ length: altura }, () => linha));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pedaco("IHDR", ihdr), pedaco("IDAT", deflateSync(bruto)), pedaco("IEND", Buffer.alloc(0))]);
}

/**
 * A arte que o banco falso entrega. Com ESCRITORIO_ARTE apontando para a pasta
 * do .zip descompactado, usa a arte de verdade (para ver e capturar a tela);
 * sem ela, imagens de uma cor só do mesmo tamanho.
 */
function arteDeTeste() {
  const real = process.env.ESCRITORIO_ARTE;
  const arquivos = {
    "Room_Builder_Office_32x32.png": ["1_Room_Builder_Office/Room_Builder_Office_32x32.png", 512, 448, [120, 110, 100, 255]],
    "Modern_Office_32x32.png": ["Modern_Office_32x32.png", 512, 1696, [0, 0, 0, 0]],
    // a folha de bonecos é montada a partir do Modern Interiors e fica em mapa/ (fora do repositório)
    "Bonecos_32x32.png": [path.join(RAIZ, "mapa/Bonecos_32x32.png"), 64, 448, [40, 60, 90, 255]],
  };
  // o vídeo do James: com JAMES_VIDEO, o de verdade (para capturar a tela); sem ele, um arquivo vazio
  const video = process.env.JAMES_VIDEO && existsSync(process.env.JAMES_VIDEO) ? readFileSync(process.env.JAMES_VIDEO) : Buffer.alloc(0);
  return Object.fromEntries(
    Object.entries(arquivos).map(([nome, [caminho, w, h, cor]]) => [
      `escritorio-arte/${nome}`,
      real && existsSync(path.resolve(real, caminho)) ? readFileSync(path.resolve(real, caminho)) : pngLiso(w, h, cor),
    ]).concat([["escritorio-arte/james/james.mp4", video]]),
  );
}

/** Vai a Salas pelo roteador do Next, como um link faria: a aba saiu do menu, mas a página continua. */
export const irParaSalas = (pagina) => pagina.evaluate(() => window.next.router.push("/salas"));

/**
 * A linha do topo do painel de um boneco da Aquisição (regra de 30/12): "Última rodada: hoje HH:MM" se a
 * linha "Rodada automática:" mais nova (há `horas` horas; null: nenhuma) é de hoje em São Paulo; senão
 * "Aguardando roda".
 */
export async function confereRodadaDeHoje(confere, painelDoBoneco, rotulo, horas) {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const v = (t) => Number(partes.find((p) => p.type === t).value);
  const hoje = horas !== null && horas < v("hour") + v("minute") / 60;
  const linha = painelDoBoneco.locator("[data-rodada-hoje]");
  const texto = (await linha.count()) ? await linha.innerText() : "(sem a linha)";
  confere(rotulo, hoje ? /^Última rodada: hoje \d{2}:\d{2}$/.test(texto) : texto === "Aguardando roda", `${texto}; esperado ${hoje ? "hoje" : "aguardando"}`);
}
