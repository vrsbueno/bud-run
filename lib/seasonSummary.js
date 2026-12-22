// Motor puro do Resumo da Temporada (heatmap + totais anuais) e
// casamento de troféus de Recorde Pessoal (RP) com a Tabela de Atividades (Pacote D).

import { addDaysISO, formatDM, formatDMY, getWeekBoundsMonSun } from "./brtDate.js";

function dmyToISO(dmy) {
  const m = String(dmy || "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/**
 * Calcula resumo completo da temporada (ano) a partir de enrichedRuns já em memória.
 */
export function computeSeasonSummary(enrichedRuns = [], year = 2026, todayISO = null) {
  const yearPrefix = `${year}-`;
  const runs = (Array.isArray(enrichedRuns) ? enrichedRuns : [])
    .filter((r) => String(r?.date || "").startsWith(yearPrefix) && Number(r?.distKm || 0) > 0);

  let totalKmRaw = 0;
  let longestRun = null;
  const dailyKmMap = {};
  const weeksMap = new Map();

  for (const r of runs) {
    const km = Number(r.distKm || 0);
    totalKmRaw += km;
    dailyKmMap[r.date] = Math.round(((dailyKmMap[r.date] || 0) + km) * 100) / 100;

    if (!longestRun || km > longestRun.distKm) {
      longestRun = {
        dateISO: r.date,
        dateBR: formatDMY(r.date),
        name: r.name || "Corrida",
        distKm: Math.round(km * 100) / 100,
        pace: r.pace || "-"
      };
    }

    const wb = getWeekBoundsMonSun(r.date);
    const prevW = weeksMap.get(wb.curMon) || {
      startISO: wb.curMon,
      endISO: wb.curSun,
      label: `${formatDM(wb.curMon)} a ${formatDM(wb.curSun)}`,
      km: 0,
      runsCount: 0
    };
    prevW.km = Math.round((prevW.km + km) * 10) / 10;
    prevW.runsCount += 1;
    weeksMap.set(wb.curMon, prevW);
  }

  let bestWeek = null;
  for (const w of weeksMap.values()) {
    if (!bestWeek || w.km > bestWeek.km) bestWeek = w;
  }

  // Sequência de semanas ativas (Seg-Dom) no ano
  const sortedWeekStarts = Array.from(weeksMap.keys()).sort();
  let longestStreak = 0;
  let runningStreak = 0;
  for (let i = 0; i < sortedWeekStarts.length; i++) {
    if (i === 0 || addDaysISO(sortedWeekStarts[i - 1], 7) === sortedWeekStarts[i]) {
      runningStreak += 1;
    } else {
      runningStreak = 1;
    }
    if (runningStreak > longestStreak) longestStreak = runningStreak;
  }

  let currentStreak = 0;
  if (todayISO && String(todayISO).startsWith(yearPrefix)) {
    const curBounds = getWeekBoundsMonSun(todayISO);
    let probeMon = weeksMap.has(curBounds.curMon) ? curBounds.curMon : addDaysISO(curBounds.curMon, -7);
    while (weeksMap.has(probeMon)) {
      currentStreak += 1;
      probeMon = addDaysISO(probeMon, -7);
    }
  } else {
    currentStreak = runningStreak;
  }

  return {
    year,
    totalKm: Math.round(totalKmRaw * 10) / 10,
    runsCount: runs.length,
    activeDaysCount: Object.keys(dailyKmMap).length,
    longestRun,
    bestWeek,
    activeWeekStreak: {
      current: currentStreak,
      longest: longestStreak
    },
    dailyKmMap
  };
}

/**
 * Casa cada Recorde Pessoal atual (Rua e Esteira) com a atividade correspondente da Tabela de Atividades.
 * Regras estritas (sem chutar):
 * 1) Se activityId estiver presente e existir na lista -> casa direto.
 * 2) Caso contrário, casa por data (record_date === dateISO) + superfície + distKm >= distanceKm * 0.97.
 * 3) Se houver > 1 candidata no mesmo dia, tenta desempatar pela distância/nome em source;
 *    se continuar ambíguo, não marca nenhuma e registra em `unmatched`.
 */
export function mapPersonalRecordsToActivities(personalRecords = [], activities = []) {
  const byActivityId = {};
  const unmatched = [];
  const acts = Array.isArray(activities) ? activities : [];

  const pushBadge = (actId, badge) => {
    const key = String(actId);
    if (!byActivityId[key]) byActivityId[key] = [];
    const exists = byActivityId[key].some((b) => b.distanceKm === badge.distanceKm && b.surface === badge.surface);
    if (!exists) byActivityId[key].push(badge);
  };

  for (const item of Array.isArray(personalRecords) ? personalRecords : []) {
    if (!item || item.isTarget) continue;
    const distanceKm = Number(item.distanceKm || 0);
    const shortDist = item.dist === "Meia Maratona"
      ? "Meia"
      : String(item.dist || "").replace(/^Melhor\s+/i, "").trim();

    for (const slot of [item.primary, item.secondary]) {
      if (!slot || slot.hasData === false || !slot.time || !slot.date || slot.date === "-") continue;
      const dateISO = dmyToISO(slot.date);
      if (!dateISO) continue;

      const isTreadmill = /esteira/i.test(slot.type || "");
      const surfaceShort = isTreadmill ? "Esteira" : "Rua";
      const badge = {
        dist: shortDist,
        distanceKm,
        surface: surfaceShort,
        time: slot.time,
        date: slot.date
      };

      // 1) Match direto por activityId
      if (slot.activityId) {
        const direct = acts.find((a) => String(a.id) === String(slot.activityId));
        if (direct) {
          pushBadge(direct.id, badge);
          continue;
        }
      }

      // 2) Candidatas na mesma data com distância >= distância do RP (tolerância 3% para GPS)
      const sameDay = acts.filter((a) => a.dateISO === dateISO && Number(a.distKm || 0) >= distanceKm * 0.97);
      const surfMatched = sameDay.filter((a) => (/esteira/i.test(a.surface || "")) === isTreadmill);
      const pool = surfMatched.length > 0 ? surfMatched : sameDay;

      if (pool.length === 1) {
        pushBadge(pool[0].id, badge);
        continue;
      }

      if (pool.length > 1) {
        // Desempate determinístico via texto de source (ex.: "17,01 km" ou nome da atividade)
        const src = String(slot.source || "").toLowerCase();
        const bySrc = pool.filter((a) => {
          const nameHit = a.name && src.includes(String(a.name).toLowerCase().slice(0, 12));
          const distStr = Number(a.distKm || 0).toFixed(2).replace(".", ",");
          const distHit = src.includes(distStr);
          return nameHit || distHit;
        });
        if (bySrc.length === 1) {
          pushBadge(bySrc[0].id, badge);
          continue;
        }
      }

      unmatched.push({ ...badge, dateISO, candidates: pool.length, source: slot.source || null });
    }
  }

  for (const key of Object.keys(byActivityId)) {
    byActivityId[key].sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
  }

  return { byActivityId, unmatched };
}
