/**
 * Texto de números, datas e horas.
 *
 * Tudo aqui é determinístico e não depende do idioma configurado no aparelho:
 * o mesmo valor vira o mesmo texto no servidor e no navegador. Datas e horas
 * são sempre do fuso de São Paulo.
 */

const FUSO = "America/Sao_Paulo";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"] as const;

const partesNoFuso = new Intl.DateTimeFormat("en-US", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

interface Relogio {
  ano: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
}

function noFuso(instante: Date): Relogio {
  const partes: Record<string, number> = {};
  for (const parte of partesNoFuso.formatToParts(instante)) {
    if (parte.type !== "literal") partes[parte.type] = Number(parte.value);
  }
  return {
    ano: partes.year ?? 0,
    mes: partes.month ?? 1,
    dia: partes.day ?? 1,
    hora: (partes.hour ?? 0) % 24,
    minuto: partes.minute ?? 0,
  };
}

/**
 * Lê uma data como o banco devolve: "2026-12-25", "2026-12-25T18:00:00",
 * "2026-12-25T18:00:00.123456+00:00" ou "2026-12-25 18:00:00-03".
 *
 * Data sem horário vale pelo dia do calendário, sem conversão de fuso.
 * Horário sem fuso é tratado como UTC, que é como o banco grava.
 * Devolve null quando o texto não é uma data.
 */
export function lerDataDoBanco(valor: unknown): Date | null {
  if (typeof valor !== "string" || valor.length > 40) return null;
  const achado = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?\s?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/.exec(valor.trim());
  if (!achado) return null;
  const [, ano, mes, dia, hora, minuto, segundo, fracao, fuso] = achado;
  if (hora === undefined) {
    // Só o dia: meio-dia de São Paulo, para cair no mesmo dia em qualquer conta de calendário.
    const meioDia = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia), 15, 0, 0));
    return meioDia.getUTCDate() === Number(dia) && meioDia.getUTCMonth() === Number(mes) - 1 ? meioDia : null;
  }
  const milissegundos = fracao ? Math.floor(Number(`0.${fracao}`) * 1000) : 0;
  let instante = Date.UTC(Number(ano), Number(mes) - 1, Number(dia), Number(hora), Number(minuto), Number(segundo ?? 0), milissegundos);
  if (fuso && fuso !== "Z") {
    const sinal = fuso.startsWith("-") ? -1 : 1;
    const digitos = fuso.slice(1).replace(":", "");
    const desvioMin = Number(digitos.slice(0, 2)) * 60 + Number(digitos.slice(2, 4) || "0");
    instante -= sinal * desvioMin * 60_000;
  }
  const resultado = new Date(instante);
  if (Number.isNaN(resultado.getTime())) return null;
  if (Number(mes) < 1 || Number(mes) > 12 || Number(dia) < 1 || Number(dia) > 31 || Number(hora) > 23 || Number(minuto) > 59 || Number(segundo ?? 0) > 60) return null;
  return resultado;
}

/** 252853 vira "252.853". */
export function formatarInteiro(valor: number): string {
  const inteiro = Math.trunc(valor);
  const sinal = inteiro < 0 ? "-" : "";
  return sinal + String(Math.abs(inteiro)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "25 dez 2026", no calendário de São Paulo. */
export function formatarDataCurta(instante: Date): string {
  const r = noFuso(instante);
  return `${r.dia} ${MESES[r.mes - 1] ?? ""} ${r.ano}`;
}

/** "08:07", no relógio de São Paulo. */
export function formatarHora(instante: Date): string {
  const r = noFuso(instante);
  return `${String(r.hora).padStart(2, "0")}:${String(r.minuto).padStart(2, "0")}`;
}

/** Número do dia no calendário de São Paulo, para contar dias corridos. */
function diaCorrido(instante: Date): number {
  const r = noFuso(instante);
  return Math.round(Date.UTC(r.ano, r.mes - 1, r.dia) / 86_400_000);
}

/**
 * Dias corridos entre dois instantes, no calendário de São Paulo.
 * Ontem às 23h59 e hoje à 0h01 estão a 1 dia. Nunca é negativo.
 */
export function diasCorridosEntre(antes: Date, depois: Date): number {
  return Math.max(0, diaCorrido(depois) - diaCorrido(antes));
}

/** "hoje", "ontem", "há 3 dias", "há 2 meses", "há 1 ano". */
export function haQuantoTempo(dias: number): string {
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 60) return `há ${dias} dias`;
  if (dias < 730) return `há ${Math.floor(dias / 30)} meses`;
  return `há ${Math.floor(dias / 365)} anos`;
}

/** "27 dez 2026, 14:05", no horário de São Paulo. */
export function formatarDataHora(instante: Date): string {
  return `${formatarDataCurta(instante)}, ${formatarHora(instante)}`;
}

/** "27/12", no calendário de São Paulo. */
export function formatarDiaMes(instante: Date): string {
  const r = noFuso(instante);
  return `${String(r.dia).padStart(2, "0")}/${String(r.mes).padStart(2, "0")}`;
}

/** Ano, mês e dia de hoje no calendário de São Paulo: { ano: 2026, mes: 12, dia: 27 }. */
export function hojeEmSaoPaulo(instante: Date): { ano: number; mes: number; dia: number } {
  const r = noFuso(instante);
  return { ano: r.ano, mes: r.mes, dia: r.dia };
}

/** A hora de agora no relógio de São Paulo (0 a 23). */
export function horaEmSaoPaulo(instante: Date): number {
  return noFuso(instante).hora;
}

/** "2026-12-27": a data do calendário de São Paulo, deslocada `dias` para frente ou para trás. */
export function dataIsoEmSaoPaulo(instante: Date, dias = 0): string {
  const r = noFuso(instante);
  const alvo = new Date(Date.UTC(r.ano, r.mes - 1, r.dia + dias));
  return alvo.toISOString().slice(0, 10);
}

/** 1234.5 vira "R$ 1.234,50". */
export function formatarDinheiro(valor: number): string {
  const sinal = valor < 0 ? "-" : "";
  const centavos = Math.round(Math.abs(valor) * 100);
  const inteiro = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sinal}R$ ${inteiro},${String(centavos % 100).padStart(2, "0")}`;
}
