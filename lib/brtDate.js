// Utilitários de data e hora sempre no fuso oficial do atleta (America/Sao_Paulo / BRT)

export const TIMEZONE = "America/Sao_Paulo";

/**
 * Converte um Date para partes numéricas e strings no fuso America/Sao_Paulo.
 */
export function getNowBRT(now = new Date()) {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);

  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(now);

  const getPart = (parts, type) => parts.find((p) => p.type === type)?.value || "00";
  const year = parseInt(getPart(dateParts, "year"), 10);
  const month = parseInt(getPart(dateParts, "month"), 10);
  const day = parseInt(getPart(dateParts, "day"), 10);
  const hour = parseInt(getPart(timeParts, "hour"), 10);
  const minute = parseInt(getPart(timeParts, "minute"), 10);

  const yStr = year.toString().padStart(4, "0");
  const mStr = month.toString().padStart(2, "0");
  const dStr = day.toString().padStart(2, "0");
  const hStr = hour.toString().padStart(2, "0");
  const minStr = minute.toString().padStart(2, "0");

  const todayISO = `${yStr}-${mStr}-${dStr}`;
  const weekdayNum = new Date(`${todayISO}T12:00:00Z`).getUTCDay();
  const dateLongPT = now.toLocaleDateString("pt-BR", {
    timeZone: TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long"
  });

  return {
    todayISO,
    timeHHMM: `${hStr}:${minStr}`,
    dateLongPT,
    weekdayNum,
    year,
    month,
    day,
    minutesOfDay: hour * 60 + minute
  };
}

/**
 * Interpreta YYYY-MM-DD ao meio-dia UTC para evitar deslocamentos por DST ou fuso do servidor.
 */
export function parseISONoonUTC(iso) {
  return Date.parse(`${iso}T12:00:00Z`);
}

export function addDaysISO(iso, deltaDays) {
  const dt = new Date(parseISONoonUTC(iso) + deltaDays * 86400000);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysISO(isoA, isoB) {
  return Math.round((parseISONoonUTC(isoA) - parseISONoonUTC(isoB)) / 86400000);
}

export function formatDM(iso) {
  if (!iso || !iso.includes("-")) return iso || "-";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function formatDMY(iso) {
  if (!iso || !iso.includes("-")) return iso || "-";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Retorna os limites semanais (Segunda a Domingo) em relação a refISO.
 */
export function getWeekBoundsMonSun(refISO) {
  const dow = new Date(`${refISO}T12:00:00Z`).getUTCDay(); // 0=Dom .. 6=Sáb
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const curMon = addDaysISO(refISO, diffToMon);
  const curSun = addDaysISO(curMon, 6);
  const lastMon = addDaysISO(curMon, -7);
  const lastSun = addDaysISO(curMon, -1);
  const nextMon = addDaysISO(curMon, 7);
  const nextSun = addDaysISO(curMon, 13);

  return {
    curMon,
    curFri: addDaysISO(curMon, 4),
    curSat: addDaysISO(curMon, 5),
    curSun,
    lastMon,
    lastSun,
    nextMon,
    nextFri: addDaysISO(nextMon, 4),
    nextSat: addDaysISO(nextMon, 5),
    nextSun
  };
}

