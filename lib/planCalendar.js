// Motor puro da Planilha Viva (planejado x realizado com casamento honesto)
// + Grade Mensal Seg-Dom + Paginação da Tabela de Atividades (Pacote B).

import { addDaysISO, formatDM } from "./brtDate.js";

const DAY_SHORT_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTH_NAMES_PT = [
  "", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

function formatPaceCompact(paceSecPerKm) {
  if (!Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) return "-";
  const total = Math.round(paceSecPerKm);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}'${String(secs).padStart(2, "0")}"/km`;
}

function getDayShortPT(dateISO) {
  const dow = new Date(`${dateISO}T12:00:00Z`).getUTCDay();
  return DAY_SHORT_PT[dow] || "";
}

/**
 * Agrupa corridas realizadas por data (YYYY-MM-DD), somando distância e tempo quando há 2+ corridas no mesmo dia.
 */
export function aggregateRunsByDate(completedRuns = []) {
  const map = new Map();
  for (const r of Array.isArray(completedRuns) ? completedRuns : []) {
    const dateISO = String(r?.date || r?.dateISO || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) continue;
    const distKm = Number(r.distKm ?? r.dist ?? 0);
    const movingTimeSec = Number(r.movingTimeSec ?? 0);
    if (distKm <= 0) continue;

    const prev = map.get(dateISO);
    if (!prev) {
      map.set(dateISO, {
        dateISO,
        dateBR: formatDM(dateISO),
        dayShort: getDayShortPT(dateISO),
        distKm,
        movingTimeSec,
        runCount: 1,
        names: [r.name || "Corrida"],
        pace: r.pace || formatPaceCompact(movingTimeSec > 0 ? movingTimeSec / distKm : 0)
      });
    } else {
      prev.distKm = Math.round((prev.distKm + distKm) * 100) / 100;
      prev.movingTimeSec += movingTimeSec;
      prev.runCount += 1;
      prev.names.push(r.name || "Corrida");
      prev.pace = prev.movingTimeSec > 0 && prev.distKm > 0
        ? formatPaceCompact(prev.movingTimeSec / prev.distKm)
        : prev.pace;
    }
  }
  for (const agg of map.values()) {
    agg.distKm = Math.round(agg.distKm * 10) / 10;
    agg.distanceLabel = `${agg.distKm.toFixed(1).replace(".", ",")} km`;
    if (agg.movingTimeSec > 0 && agg.distKm > 0) {
      agg.pace = formatPaceCompact(agg.movingTimeSec / agg.distKm);
    }
  }
  return map;
}

/**
 * Cruza semanas planejadas com corridas realizadas seguindo regras honestas:
 * 1) 2+ corridas no mesmo dia somam.
 * 2) Corrida no dia planejado marca direto ("done").
 * 3) Corrida em dia diferente só casa por realocação dentro da mesma semana Seg-Dom
 *    quando houver exatamente 1 treino passado em aberto e 1 corrida avulsa na semana ("relocated").
 *    Nunca finge a data original nem liga corridas de fora da semana.
 */
export function matchPlanWeeksWithRuns(planWeeks = [], completedRuns = [], todayISO = "") {
  const runsByDate = aggregateRunsByDate(completedRuns);

  return (Array.isArray(planWeeks) ? planWeeks : []).map((wk) => {
    const startISO = wk.startISO;
    const endISO = wk.endISO;
    const usedDates = new Set();

    // Passo 1: match exato na mesma data
    const workouts = (wk.workouts || []).map((wo) => {
      const sameDayRun = runsByDate.get(wo.dateISO);
      if (sameDayRun) {
        usedDates.add(wo.dateISO);
        return {
          ...wo,
          execution: {
            status: "done",
            matchType: "exact",
            actualDateISO: sameDayRun.dateISO,
            actualDateBR: sameDayRun.dateBR,
            actualDayShort: sameDayRun.dayShort,
            distKm: sameDayRun.distKm,
            distanceLabel: sameDayRun.distanceLabel,
            pace: sameDayRun.pace,
            runCount: sameDayRun.runCount
          }
        };
      }
      return { ...wo, execution: null };
    });

    // Passo 2: realocação honesta dentro da MESMA semana Seg-Dom (apenas se sem ambiguidade: 1x1)
    const weekOrphanDates = Array.from(runsByDate.keys())
      .filter((d) => d >= startISO && d <= endISO && !usedDates.has(d))
      .sort();

    const unmatchedPastWorkouts = workouts.filter((wo) => !wo.execution && todayISO && wo.dateISO < todayISO);

    if (unmatchedPastWorkouts.length === 1 && weekOrphanDates.length === 1) {
      const targetWo = unmatchedPastWorkouts[0];
      const orphanRun = runsByDate.get(weekOrphanDates[0]);
      usedDates.add(orphanRun.dateISO);
      targetWo.execution = {
        status: "relocated",
        matchType: "relocated",
        actualDateISO: orphanRun.dateISO,
        actualDateBR: orphanRun.dateBR,
        actualDayShort: orphanRun.dayShort,
        distKm: orphanRun.distKm,
        distanceLabel: orphanRun.distanceLabel,
        pace: orphanRun.pace,
        runCount: orphanRun.runCount
      };
    }

    // Passo 3: classificar demais treinos sem execução
    for (const wo of workouts) {
      if (wo.execution) continue;
      if (todayISO && wo.dateISO < todayISO) {
        wo.execution = { status: "missed" };
      } else if (todayISO && wo.dateISO === todayISO) {
        wo.execution = { status: "today" };
      } else {
        wo.execution = { status: "upcoming" };
      }
    }

    const extraRuns = Array.from(runsByDate.values())
      .filter((r) => r.dateISO >= startISO && r.dateISO <= endISO && !usedDates.has(r.dateISO))
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO));

    const completedKm = Math.round(
      Array.from(runsByDate.values())
        .filter((r) => r.dateISO >= startISO && r.dateISO <= endISO)
        .reduce((s, r) => s + r.distKm, 0) * 10
    ) / 10;

    return {
      ...wk,
      completedKm,
      workouts,
      extraRuns
    };
  });
}

/**
 * Monta grades mensais (Segunda a Domingo) para visualização "Grade do Mês" no desktop.
 * Mostra planejado no dia planejado e realizado sempre no dia real em que foi corrido.
 */
export function buildMonthlyCalendarGrids(planWeeks = [], completedRuns = [], todayISO = "") {
  const runsByDate = aggregateRunsByDate(completedRuns);
  const plannedByDate = new Map();
  const monthKeys = new Set();

  if (todayISO && /^\d{4}-\d{2}-\d{2}$/.test(todayISO)) {
    monthKeys.add(todayISO.slice(0, 7));
  }
  for (const wk of planWeeks || []) {
    for (const wo of wk.workouts || []) {
      if (wo?.dateISO) {
        plannedByDate.set(wo.dateISO, wo);
        monthKeys.add(wo.dateISO.slice(0, 7));
      }
    }
  }

  const sortedMonths = Array.from(monthKeys).sort().slice(0, 2);

  return sortedMonths.map((ym) => {
    const [y, m] = ym.split("-").map(Number);
    const firstDayISO = `${y}-${String(m).padStart(2, "0")}-01`;
    const lastDayNum = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lastDayISO = `${y}-${String(m).padStart(2, "0")}-${String(lastDayNum).padStart(2, "0")}`;

    // Alinha início da grade na Segunda-feira anterior/igual ao dia 01
    const firstDow = new Date(`${firstDayISO}T12:00:00Z`).getUTCDay();
    const offsetToMon = firstDow === 0 ? -6 : 1 - firstDow;
    const gridStartISO = addDaysISO(firstDayISO, offsetToMon);

    // Alinha fim da grade no Domingo posterior/igual ao último dia do mês
    const lastDow = new Date(`${lastDayISO}T12:00:00Z`).getUTCDay();
    const offsetToSun = lastDow === 0 ? 0 : 7 - lastDow;
    const gridEndISO = addDaysISO(lastDayISO, offsetToSun);

    const days = [];
    let cursor = gridStartISO;
    let guard = 0;
    while (cursor <= gridEndISO && guard < 45) {
      const planned = plannedByDate.get(cursor) || null;
      const actual = runsByDate.get(cursor) || null;
      days.push({
        dateISO: cursor,
        dayNum: Number(cursor.slice(8, 10)),
        dateBR: formatDM(cursor),
        inMonth: cursor.slice(0, 7) === ym,
        isToday: cursor === todayISO,
        isPast: Boolean(todayISO && cursor < todayISO),
        planned: planned
          ? {
              name: planned.name,
              distKm: planned.distKm,
              executionStatus: planned.execution?.status || null,
              relocatedTo: planned.execution?.status === "relocated"
                ? `${planned.execution.actualDayShort} ${planned.execution.actualDateBR}`
                : null
            }
          : null,
        actual: actual
          ? {
              distKm: actual.distKm,
              distanceLabel: actual.distanceLabel,
              pace: actual.pace,
              runCount: actual.runCount,
              isUnplannedDay: !planned
            }
          : null
      });
      cursor = addDaysISO(cursor, 1);
      guard++;
    }

    return {
      yearMonth: ym,
      label: `${MONTH_NAMES_PT[m] || m}/${y}`,
      days
    };
  });
}

/**
 * Paginação pura para a Tabela de Atividades (30 itens por página, ordem preservada).
 */
export function paginateActivities(activities = [], page = 1, pageSize = 30) {
  const list = Array.isArray(activities) ? activities : [];
  const size = Math.max(1, Number(pageSize) || 30);
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));
  const safePage = Math.min(totalPages, Math.max(1, Math.floor(Number(page) || 1)));
  const startIndex = (safePage - 1) * size;
  const endIndex = Math.min(totalItems, startIndex + size);
  return {
    items: list.slice(startIndex, endIndex),
    page: safePage,
    pageSize: size,
    totalItems,
    totalPages,
    startIndex: totalItems > 0 ? startIndex + 1 : 0,
    endIndex,
    hasPrev: safePage > 1,
    hasNext: safePage < totalPages
  };
}
