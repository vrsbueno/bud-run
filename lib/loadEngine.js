// Motor de carga de treinamento (rTSS por ritmo, EWMA CTL 42d / ATL 7d / TSB / ACWR / Ramp Rate)
// e cálculo de volume semanal (Segunda a Domingo) + progressão + carga sRPE de musculação.

import { addDaysISO, formatDM } from "./brtDate.js";
import { estimateScheduledEventMetrics } from "./runningEngine.js";

export const LOAD_METHODOLOGY_DOC = {
  ctlWindowDays: 42,
  atlWindowDays: 7,
  formulaCTL: "CTL_t = CTL_{t-1} + (TSS_t - CTL_{t-1}) / 42",
  formulaATL: "ATL_t = ATL_{t-1} + (TSS_t - ATL_{t-1}) / 7",
  formulaTSB: "TSB_t = CTL_t - ATL_t (e TSB_pré = CTL_{t-1} - ATL_{t-1} ao acordar antes do treino)",
  formulaACWR: "ACWR_t = ATL_t / CTL_t (alerta acima de 1,30; crítico > 1,50)",
  restDayRule: "Dias sem corrida entram no cálculo diário com TSS = 0 (decaimento exponencial natural).",
  gymRule: "Musculação (5x/semana) é contabilizada separadamente em Unidades Arbitrárias (sRPE = duração_min × RPE) porque TSS/rTSS cardiovascular não mede estresse mecânico de força.",
  timezone: "America/Sao_Paulo"
};

/**
 * Calcula rTSS equivalente por ritmo (com ajuste conservador de altimetria).
 * @param {{ distKm: number, movingTimeSec: number, elevationM?: number, thresholdPaceSecPerKm?: number }} p
 */
export function computeRunRTSS({ distKm, movingTimeSec, elevationM = 0, thresholdPaceSecPerKm = 336 }) {
  if (!distKm || distKm <= 0 || !movingTimeSec || movingTimeSec <= 0) return 0;
  const distM = distKm * 1000;
  const v = distM / movingTimeSec; // m/s
  const grade = elevationM > 0 ? Math.min(0.06, Math.max(0, elevationM / distM)) : 0;
  const vEq = v * (1 + grade * 3.0);
  const thrSpeed = 1000 / thresholdPaceSecPerKm;
  const intensityFactor = vEq / thrSpeed;
  const hours = movingTimeSec / 3600;
  return Math.round(hours * intensityFactor * intensityFactor * 100 * 10) / 10;
}

/**
 * Calcula série diária de PMC (CTL, ATL, TSB, ACWR, Ramp Rate) por EWMA.
 * @param {{ runs: Array<{ date: string, rTSS?: number, rawLoad?: number }>, startISO: string, endISO: string, useRawLoad?: boolean, initialCTL?: number, initialATL?: number }} params
 */
export function computeDailyPMC({
  runs = [],
  startISO = "2026-05-01",
  endISO,
  useRawLoad = false,
  initialCTL = 0,
  initialATL = 0
}) {
  const dailyTss = new Map();
  for (const r of runs) {
    if (!r.date) continue;
    const tssVal = useRawLoad
      ? (r.rawLoad != null ? Number(r.rawLoad) : 0)
      : (r.rTSS != null ? Number(r.rTSS) : (r.rawLoad != null ? Number(r.rawLoad) : 0));
    if (!Number.isFinite(tssVal) || tssVal <= 0) continue;
    dailyTss.set(r.date, (dailyTss.get(r.date) || 0) + tssVal);
  }

  let ctl = initialCTL;
  let atl = initialATL;
  const allDays = [];

  let cursor = startISO;
  let guard = 0;
  while (cursor <= endISO && guard < 800) {
    const tss = Math.round((dailyTss.get(cursor) || 0) * 10) / 10;
    const ctlPrev = ctl;
    const atlPrev = atl;
    const ctlPre = Math.round(ctlPrev * 10) / 10;
    const atlPre = Math.round(atlPrev * 10) / 10;
    const tsbPre = Math.round((ctlPrev - atlPrev) * 10) / 10;
    const acwrPre = ctlPrev >= 5 ? Math.round((atlPrev / ctlPrev) * 100) / 100 : null;

    ctl = ctlPrev + (tss - ctlPrev) / 42;
    atl = atlPrev + (tss - atlPrev) / 7;

    const ctlR = Math.round(ctl * 10) / 10;
    const atlR = Math.round(atl * 10) / 10;
    const tsbR = Math.round((ctl - atl) * 10) / 10;
    const acwr = ctl >= 5 ? Math.round((atl / ctl) * 100) / 100 : null;

    const ctl7Ago = allDays.length >= 7 ? allDays[allDays.length - 7].ctlRaw : initialCTL;
    const rampRate7d = Math.round((ctl - ctl7Ago) * 10) / 10;

    allDays.push({
      dateISO: cursor,
      dateBR: formatDM(cursor),
      tss,
      ctl: ctlR,
      atl: atlR,
      tsb: tsbR,
      ctlPre,
      atlPre,
      tsbPre,
      acwrPre,
      acwr,
      rampRate7d,
      ctlRaw: ctl
    });

    cursor = addDaysISO(cursor, 1);
    guard++;
  }

  const latest = allDays.length > 0 ? allDays[allDays.length - 1] : {
    dateISO: endISO,
    dateBR: formatDM(endISO),
    tss: 0,
    ctl: 0,
    atl: 0,
    tsb: 0,
    ctlPre: 0,
    atlPre: 0,
    tsbPre: 0,
    acwrPre: null,
    acwr: null,
    rampRate7d: 0
  };

  const series90d = allDays.slice(-90).map(({ ctlRaw, ...rest }) => rest);

  return {
    latest: (() => { const { ctlRaw, ...rest } = latest; return rest; })(),
    series90d,
    methodologyDoc: LOAD_METHODOLOGY_DOC
  };
}

/**
 * Calcula semanas de Segunda a Domingo de um mês seguindo as regras do Victor:
 * - Dia 01 em Domingo computa no mês anterior.
 * - Semana iniciada em 30 ou 31 na Segunda-feira computa no mês seguinte.
 */
export function calculateSegDomWeeks(year, month, completedRuns = [], scheduledEvents = [], todayISO = "9999-12-31") {
  const pad = (n) => n.toString().padStart(2, "0");
  const toDisplay = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const d1 = new Date(year, month - 1, 1);
  const prevLastDay = new Date(year, month - 1, 0);
  let curDate;
  if (prevLastDay.getDay() === 1 && prevLastDay.getDate() >= 30) {
    curDate = prevLastDay;
  } else {
    curDate = new Date(year, month - 1, d1.getDay() === 0 ? 2 : 1);
  }

  const weeks = [];
  let weekNum = 1;

  while (curDate.getMonth() === month - 1 || (weekNum === 1 && curDate.getDate() >= 30)) {
    if (curDate.getMonth() === month - 1 && curDate.getDate() >= 30 && curDate.getDay() === 1) {
      break;
    }

    const wStart = new Date(curDate);
    const dow = wStart.getDay();
    const daysToSun = (7 - dow) % 7;
    const wEnd = new Date(wStart.getTime() + daysToSun * 24 * 60 * 60 * 1000);

    const startISO = toISO(wStart);
    const endISO = toISO(wEnd);

    const weekRuns = completedRuns.filter((r) => r.date >= startISO && r.date <= endISO);
    const rawKm = Math.round(weekRuns.reduce((sum, r) => sum + (r.distKm ?? r.dist ?? 0), 0) * 10) / 10;
    const maxRunKm = weekRuns.length > 0
      ? Math.round(Math.max(...weekRuns.map((r) => r.distKm ?? r.dist ?? 0)) * 10) / 10
      : 0;

    const weekEvents = scheduledEvents.filter((e) => {
      const d = (e.start_date_local || "").split("T")[0];
      return d >= startISO && d <= endISO;
    });
    const completedDatesSet = new Set(weekRuns.map((r) => r.date));
    const pendingWeekEvents = weekEvents.filter((e) => {
      const d = (e.start_date_local || "").split("T")[0];
      return d > todayISO || (d === todayISO && !completedDatesSet.has(todayISO));
    });
    const getEvKm = (e) => estimateScheduledEventMetrics(e).distanceKm;
    const plannedKm = Math.round(
      weekEvents.reduce((sum, e) => sum + getEvKm(e), 0) * 10
    ) / 10;
    const plannedLongRunKm = weekEvents.length > 0
      ? Math.round(Math.max(...weekEvents.map(getEvKm)) * 10) / 10
      : 0;
    const remainingPlannedKm = Math.round(
      pendingWeekEvents.reduce((sum, e) => sum + getEvKm(e), 0) * 10
    ) / 10;
    const remainingPlannedLongRunKm = pendingWeekEvents.length > 0
      ? Math.round(Math.max(...pendingWeekEvents.map(getEvKm)) * 10) / 10
      : 0;

    let status = "completed";
    if (startISO > todayISO) status = "planned";
    else if (startISO <= todayISO && endISO >= todayISO) status = "in_progress";

    const adherencePct = plannedKm > 0
      ? Math.round((rawKm / plannedKm) * 100)
      : (rawKm > 0 ? 100 : null);

    const fmt = (n) => Number(n || 0).toFixed(1).replace(".", ",");
    const kmLabel = status === "planned"
      ? (plannedKm > 0 ? `${fmt(plannedKm)} km (plan.)` : "Sem planilha")
      : (status === "in_progress" && rawKm === 0 && plannedKm > 0
          ? `${fmt(plannedKm)} km (plan.)`
          : (status === "in_progress" && plannedKm > 0
              ? `${fmt(rawKm)} / ${fmt(plannedKm)} km`
              : `${fmt(rawKm)} km`));

    weeks.push({
      weekNum,
      startISO,
      endISO,
      label: `Semana ${weekNum} (${toDisplay(wStart)} a ${toDisplay(wEnd)})`,
      shortLabel: `S${weekNum} (${toDisplay(wStart)})`,
      km: kmLabel,
      rawKm,
      count: weekRuns.length,
      maxRunKm,
      plannedKm,
      plannedCount: weekEvents.length,
      plannedLongRunKm,
      remainingPlannedKm,
      remainingPlannedLongRunKm,
      adherencePct,
      status
    });

    curDate = new Date(wEnd.getTime() + 24 * 60 * 60 * 1000);
    weekNum++;
  }

  const totalMonthKm = Math.round(weeks.reduce((sum, w) => sum + w.rawKm, 0) * 10) / 10;
  const totalPlannedKm = Math.round(weeks.reduce((sum, w) => sum + w.plannedKm, 0) * 10) / 10;
  const monthNames = ["", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

  return {
    year,
    monthNum: month,
    month: `${monthNames[month]} / ${year}`,
    totalKm: `${totalMonthKm.toFixed(1).replace(".", ",")} km`,
    rawTotalKm: totalMonthKm,
    totalPlannedKm,
    weeks
  };
}

/**
 * Avalia saltos de volume semanal (>10%) e de longão (>10% / >15%) entre semanas consecutivas.
 */
export function evaluateVolumeProgression({ weeksList = [], todayISO }) {
  const sorted = [...weeksList].sort((a, b) => a.startISO.localeCompare(b.startISO));
  const alerts = [];
  const comparisons = [];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];

    const prevExpectedKm = prev.status === "completed"
      ? prev.rawKm
      : prev.status === "planned"
        ? prev.plannedKm
        : Math.round((prev.rawKm + (prev.remainingPlannedKm || 0)) * 10) / 10;
    const currExpectedKm = curr.status === "completed"
      ? curr.rawKm
      : curr.status === "planned"
        ? curr.plannedKm
        : Math.round((curr.rawKm + (curr.remainingPlannedKm || 0)) * 10) / 10;

    const prevBaseKm = prevExpectedKm;
    const currTargetKm = currExpectedKm;

    const prevLong = prev.status === "completed"
      ? (prev.maxRunKm || prev.plannedLongRunKm || 0)
      : prev.status === "planned"
        ? (prev.plannedLongRunKm || 0)
        : Math.max(prev.maxRunKm || 0, prev.remainingPlannedLongRunKm || 0);
    const currLong = curr.status === "completed"
      ? (curr.maxRunKm || 0)
      : curr.status === "planned"
        ? (curr.plannedLongRunKm || 0)
        : Math.max(curr.maxRunKm || 0, curr.remainingPlannedLongRunKm || 0);

    const weeklyDeltaPct = prevBaseKm > 0
      ? Math.round(((currTargetKm - prevBaseKm) / prevBaseKm) * 1000) / 10
      : null;
    const longRunDeltaPct = prevLong > 0 && currLong > 0
      ? Math.round(((currLong - prevLong) / prevLong) * 1000) / 10
      : null;

    const isRelevantWindow = curr.startISO > todayISO || (curr.endISO >= todayISO && (curr.remainingPlannedKm || 0) > 0);
    const isCurrentJump = curr.startISO <= todayISO && curr.endISO >= todayISO;

    if (isRelevantWindow && weeklyDeltaPct !== null && weeklyDeltaPct > 10) {
      alerts.push({
        type: "weekly_volume_jump",
        severity: weeklyDeltaPct > 20 ? "high" : "moderate",
        weekLabel: curr.label,
        status: curr.status,
        prevKm: prevBaseKm,
        currKm: currTargetKm,
        deltaPct: weeklyDeltaPct,
        message: `Volume da ${curr.label}: +${weeklyDeltaPct.toFixed(1).replace(".", ",")}% (${prevBaseKm.toFixed(1).replace(".", ",")} ➡️ ${currTargetKm.toFixed(1).replace(".", ",")} km) — acima do limite de +10%.`
      });
    }

    if (isRelevantWindow && longRunDeltaPct !== null && longRunDeltaPct > 10) {
      alerts.push({
        type: "long_run_jump",
        severity: longRunDeltaPct > 15 ? "high" : "moderate",
        weekLabel: curr.label,
        status: curr.status,
        prevLongKm: prevLong,
        currLongKm: currLong,
        deltaPct: longRunDeltaPct,
        message: `Longão da ${curr.label}: +${longRunDeltaPct.toFixed(1).replace(".", ",")}% (${prevLong.toFixed(1).replace(".", ",")} ➡️ ${currLong.toFixed(1).replace(".", ",")} km) — atenção à patela e tíbia.`
      });
    }

    comparisons.push({
      label: curr.label,
      startISO: curr.startISO,
      status: curr.status,
      isCurrent: isCurrentJump,
      prevKm: prevBaseKm,
      targetKm: currTargetKm,
      weeklyDeltaPct,
      prevLongKm: prevLong,
      targetLongKm: currLong,
      longRunDeltaPct
    });
  }

  return { alerts, comparisons };
}

/**
 * Calcula carga sRPE da musculação (duração_min × RPE) em Unidades Arbitrárias (UA).
 */
export function computeGymSRPE(gymSessions = [], weekStartISO, weekEndISO) {
  const inWeek = (Array.isArray(gymSessions) ? gymSessions : []).filter(
    (s) => s.dateISO >= weekStartISO && s.dateISO <= weekEndISO
  );
  const sessionsWithLoad = inWeek.map((s) => {
    const dur = Number(s.durationMin) || 0;
    const rpe = Number(s.rpe) || 0;
    return {
      ...s,
      loadUA: Math.round(dur * rpe)
    };
  });
  const totalUA = sessionsWithLoad.reduce((sum, s) => sum + s.loadUA, 0);
  return {
    sessionsCount: sessionsWithLoad.length,
    totalUA,
    sessions: sessionsWithLoad,
    explanation: "Carga de musculação em Unidades Arbitrárias (sRPE = duração em min × RPE 0–10). Não é somada diretamente em pontos de rTSS porque mede esforço neuromuscular local, não estresse aeróbico de impacto."
  };
}
