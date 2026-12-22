// Vercel Serverless Function: /api/data.js
// Orquestra Intervals.icu + histórico real + motores puros (fuso America/Sao_Paulo).

import { ATHLETE_CONFIG } from "../lib/athleteConfig.js";
import { HISTORICAL_RUNS_2026 } from "../lib/historicalRuns2026.js";
import { addDaysISO, diffDaysISO, formatDM, formatDMY, getNowBRT, getWeekBoundsMonSun } from "../lib/brtDate.js";
import {
  calculateSegDomWeeks,
  computeDailyPMC,
  evaluateVolumeProgression
} from "../lib/loadEngine.js";
import { evaluateReadiness } from "../lib/readinessEngine.js";
import { buildSynchronizedProtocols } from "../lib/nutritionEngine.js";
import {
  buildWeeklyShoeRotation,
  computeBestSegmentsFromStreams,
  computeIntensityAndEfficiency,
  computeShoeAccumulatedKm,
  estimateScheduledEventMetrics,
  evaluateGoalViability,
  extractTodayPersonalRecords,
  getCurrentPeriodizationPhase,
  mergePersonalRecordsWithOverrides,
  normalizeAndEnrichRuns
} from "../lib/runningEngine.js";
import {
  buildMonthlyCalendarGrids,
  matchPlanWeeksWithRuns
} from "../lib/planCalendar.js";
import {
  computeSeasonSummary,
  mapPersonalRecordsToActivities
} from "../lib/seasonSummary.js";
import {
  fetchCheckins,
  fetchPersonalRecords,
  fetchScannedRunIds,
  fetchShoeOverrides,
  isSupabaseConfigured,
  markRunsScanned,
  upsertPersonalRecord
} from "../lib/supabaseStore.js";

async function fetchEndpoint(url, authHeader) {
  try {
    const r = await fetch(url, { headers: { Authorization: authHeader } });
    if (!r.ok) {
      return { ok: false, status: r.status, error: `HTTP ${r.status}`, data: [] };
    }
    const data = await r.json();
    return { ok: true, status: r.status, error: null, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message || "Falha de rede", data: [] };
  }
}

export default async function handler(req, res) {
  // Leitura livre sem PIN (PIN exigido apenas nas rotas de gravação POST)
  const ATHLETE_ID = process.env.INTERVALS_ATHLETE_ID || ATHLETE_CONFIG.profile.athleteId;
  const API_KEY = process.env.INTERVALS_API_KEY;
  if (!API_KEY) {
    return res.status(500).json({
      success: false,
      error: "INTERVALS_API_KEY não configurada"
    });
  }
  const AUTH_HEADER = "Basic " + Buffer.from(`API_KEY:${API_KEY}`).toString("base64");

  const brt = getNowBRT(new Date());
  const todayStr = brt.todayISO;
  const bounds = getWeekBoundsMonSun(todayStr);

  const wellnessOldest = addDaysISO(todayStr, -120);
  const eventsOldest = addDaysISO(bounds.curMon, -35);
  const eventsNewest = addDaysISO(bounds.nextSun, 21);

  try {
    const base = `https://intervals.icu/api/v1/athlete/${ATHLETE_ID}`;
    const [wellRes, actRes, evRes, gearRes, dbPrRes, scannedRes, chkRes, shoeOvRes] = await Promise.all([
      fetchEndpoint(`${base}/wellness?oldest=${wellnessOldest}&newest=${todayStr}`, AUTH_HEADER),
      fetchEndpoint(`${base}/activities?oldest=2020-01-01&newest=${todayStr}`, AUTH_HEADER),
      fetchEndpoint(`${base}/events?oldest=${eventsOldest}&newest=${eventsNewest}`, AUTH_HEADER),
      fetchEndpoint(`${base}/gear`, AUTH_HEADER),
      fetchPersonalRecords(ATHLETE_ID),
      fetchScannedRunIds(ATHLETE_ID),
      fetchCheckins(ATHLETE_ID),
      fetchShoeOverrides(ATHLETE_ID)
    ]);

    const remoteCheckins = Array.isArray(chkRes?.items) ? chkRes.items : [];
    const shoeOverridesMap = shoeOvRes?.map && typeof shoeOvRes.map === "object" ? shoeOvRes.map : {};
    const checkinToday = remoteCheckins.find((c) => c.dateISO === todayStr) || null;
    const checkinYesterday = remoteCheckins.find((c) => c.dateISO === addDaysISO(todayStr, -1)) || null;

    const syncMeta = {
      syncedAtBRT: `${formatDM(todayStr)} às ${brt.timeHHMM} (BRT)`,
      todayISO: todayStr,
      endpoints: {
        wellness: { ok: wellRes.ok, status: wellRes.status, error: wellRes.error },
        activities: { ok: actRes.ok, status: actRes.status, error: actRes.error },
        events: { ok: evRes.ok, status: evRes.status, error: evRes.error },
        gear: { ok: gearRes.ok, status: gearRes.status, error: gearRes.error }
      },
      partialFailure: !(wellRes.ok && actRes.ok && evRes.ok && gearRes.ok)
    };

    const wellnessArr = Array.isArray(wellRes.data) ? wellRes.data : [];
    const rawActivities = Array.isArray(actRes.data) ? actRes.data : [];
    const liveEvents = Array.isArray(evRes.data) ? evRes.data : [];
    const gearData = Array.isArray(gearRes.data) ? gearRes.data : [];

    // Mescla eventos da API com fallback de dezembro para datas sem evento na API
    const liveEventDates = new Set(
      liveEvents
        .filter((e) => e.start_date_local && (!e.category || e.category === "WORKOUT"))
        .map((e) => e.start_date_local.split("T")[0])
    );
    const fallbackEvents = ATHLETE_CONFIG.december2026Fallback.filter((fb) => {
      const d = fb.start_date_local.split("T")[0];
      return !liveEventDates.has(d);
    });
    const eventsData = [...liveEvents, ...fallbackEvents].sort((a, b) =>
      (a.start_date_local || "").localeCompare(b.start_date_local || "")
    );

    // Enriquece corridas (Intervals.icu + histórico Samsung Health CSV)
    const enrichedRuns = normalizeAndEnrichRuns({
      intervalsActivities: rawActivities,
      historicalRuns: HISTORICAL_RUNS_2026,
      scheduledEvents: eventsData,
      shoes: ATHLETE_CONFIG.shoes,
      thresholdPaceSecPerKm: ATHLETE_CONFIG.profile.thresholdPaceSecPerKm
    });

    // PMC calibrado por rTSS (desde 2026-05-01) e PMC bruto do Intervals.icu (para transparência)
    const pmcCalibrated = computeDailyPMC({
      runs: enrichedRuns,
      startISO: "2026-05-01",
      endISO: todayStr,
      useRawLoad: false
    });
    const pmcRaw = computeDailyPMC({
      runs: enrichedRuns,
      startISO: "2026-10-30",
      endISO: todayStr,
      useRawLoad: true
    });

    // Volume semanal (Mês Anterior, Mês Atual, Próximo Mês) + histórico de 6 meses + mês atual parcial
    const curYearNum = brt.year;
    const curMonthNum = brt.month;
    const prevMonthNum = curMonthNum === 1 ? 12 : curMonthNum - 1;
    const prevYearNum = curMonthNum === 1 ? curYearNum - 1 : curYearNum;
    const nextMonthNum = curMonthNum === 12 ? 1 : curMonthNum + 1;
    const nextYearNum = curMonthNum === 12 ? curYearNum + 1 : curYearNum;

    const prevMonthStats = calculateSegDomWeeks(prevYearNum, prevMonthNum, enrichedRuns, eventsData, todayStr);
    const currMonthStats = calculateSegDomWeeks(curYearNum, curMonthNum, enrichedRuns, eventsData, todayStr);
    const nextMonthStats = calculateSegDomWeeks(nextYearNum, nextMonthNum, enrichedRuns, eventsData, todayStr);

    const allKnownWeeksMap = new Map();
    for (const w of [...prevMonthStats.weeks, ...currMonthStats.weeks, ...nextMonthStats.weeks]) {
      if (!allKnownWeeksMap.has(w.startISO)) allKnownWeeksMap.set(w.startISO, w);
    }
    const progression = evaluateVolumeProgression({
      weeksList: Array.from(allKnownWeeksMap.values()),
      todayISO: todayStr
    });

    const SHORT_MONTHS = ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const runDatesSorted = enrichedRuns.map((r) => r.date).filter(Boolean).sort();
    const earliestRunYM = runDatesSorted.length > 0 ? runDatesSorted[0].slice(0, 7) : `${curYearNum}-${String(curMonthNum).padStart(2, "0")}`;
    const [eY, eM] = earliestRunYM.split("-").map(Number);
    const totalMonthsBack = Math.max(5, (curYearNum - eY) * 12 + (curMonthNum - eM));
    // Alinha o histórico total em múltiplos de 6 meses para navegação limpa de 6 em 6 meses até o 1º treino
    const alignedTotalMonths = Math.max(6, Math.ceil((totalMonthsBack + 1) / 6) * 6);

    const buildMonthEntry = (offset) => {
      let m = curMonthNum - offset;
      let y = curYearNum;
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      const calc = calculateSegDomWeeks(y, m, enrichedRuns, eventsData, todayStr);
      const rawKm = calc.rawTotalKm;
      const count = calc.weeks.reduce((s, w) => s + w.count, 0);
      const isPartial = offset === 0;
      const plannedRemainingKm = isPartial
        ? Math.round(
            calc.weeks
              .filter((w) => w.status === "planned" || w.status === "in_progress")
              .reduce((s, w) => s + Math.max(0, w.plannedKm - w.rawKm), 0) * 10
          ) / 10
        : 0;

      return {
        yearMonth: `${y}-${String(m).padStart(2, "0")}`,
        month: isPartial ? `${SHORT_MONTHS[m]}/${y.toString().slice(-2)} (Parcial)` : `${SHORT_MONTHS[m]}/${y.toString().slice(-2)}`,
        km: `${rawKm.toFixed(1).replace(".", ",")} km`,
        rawKm,
        plannedRemainingKm,
        count,
        isPartial
      };
    };

    const monthlyHistoryAll = [];
    for (let offset = alignedTotalMonths - 1; offset >= 0; offset--) {
      monthlyHistoryAll.push(buildMonthEntry(offset));
    }
    const monthsHistory = monthlyHistoryAll.slice(-6);

    // Treino de hoje e próximo treino agendado
    const parseWorkoutObj = (ev) => {
      if (!ev) return null;
      let warmupText = null;
      if (ev.workout_doc && Array.isArray(ev.workout_doc.steps)) {
        const wStep = ev.workout_doc.steps.find((s) => s.warmup || (s.text && s.text.toLowerCase().includes("aquec")));
        if (wStep) {
          const wDist = wStep.distance ? (wStep.distance >= 1000 ? `${(wStep.distance / 1000).toFixed(0)}km` : `${wStep.distance}m`) : null;
          const wDur = wStep.duration ? `${Math.round(wStep.duration / 60)} min` : null;
          warmupText = `Aquecimento: ${wDist || wDur || "Incluso"}`;
        }
      }
      if (!warmupText && ev.description) {
        const m = ev.description.match(/(?:-|\b)Aquecimento\s*([0-9.,]+\s*(?:km|k|m|min)?)/i);
        if (m) warmupText = `Aquecimento: ${m[1]}`;
      }
      const dateISO = (ev.start_date_local || "").split("T")[0];
      const est = estimateScheduledEventMetrics(ev);
      const distKm = est.distanceKm > 0 ? est.distanceKm : (ev.distance ? +(ev.distance / 1000).toFixed(1) : 0);
      const durSec = est.durationSec > 0 ? est.durationSec : (ev.moving_time ? Number(ev.moving_time) : 0);
      return {
        dateISO,
        dateBR: formatDM(dateISO),
        name: ev.name || "Treino Agendado",
        description: ev.description ? ev.description.replace(/\n+/g, " • ") : "Consulte os detalhes do treino.",
        warmup: warmupText,
        distance: distKm > 0 ? `${distKm.toFixed(1).replace(".", ",")} km${est.hasTimedEstimate ? " (est.)" : ""}` : "-",
        distanceKm: distKm,
        duration: durSec > 0 ? `${Math.round(durSec / 60)} min` : "-"
      };
    };

    const todayEv = eventsData.find((e) => (e.start_date_local || "").startsWith(todayStr)) || null;
    const nextEv = eventsData.find((e) => (e.start_date_local || "").split("T")[0] > todayStr) || null;
    const tomorrowStr = addDaysISO(todayStr, 1);
    const tomorrowEv = eventsData.find((e) => (e.start_date_local || "").startsWith(tomorrowStr)) || null;

    const todayWorkout = todayEv
      ? parseWorkoutObj(todayEv)
      : {
          dateISO: todayStr,
          dateBR: formatDM(todayStr),
          name: "Descanso de Corrida",
          description: nextEv
            ? `Sem corrida hoje. Próximo treino: ${nextEv.name} em ${formatDM((nextEv.start_date_local || "").split("T")[0])}.`
            : "Sem treinos de corrida agendados para hoje.",
          warmup: null,
          distance: "-",
          distanceKm: 0,
          duration: "-"
        };
    const nextWorkout = parseWorkoutObj(nextEv);
    const tomorrowWorkout = parseWorkoutObj(tomorrowEv);

    // Tênis & desgaste acumulado (base Strava 13/12/2026 + treinos automáticos + overrides do Supabase)
    const shoeCatalogWithWear = computeShoeAccumulatedKm({
      shoes: ATHLETE_CONFIG.shoes,
      runs: enrichedRuns,
      overridesMap: shoeOverridesMap,
      snapshotDateISO: ATHLETE_CONFIG.shoeSnapshotDateISO
    });
    const shoeMileageMap = {};
    for (const s of shoeCatalogWithWear) {
      shoeMileageMap[s.name] = s.totalKm;
    }

    const useNextWeekForShoes = brt.weekdayNum === 0 && !todayEv;
    const shoeWeekStart = useNextWeekForShoes ? bounds.nextMon : bounds.curMon;
    const shoeWeekEnd = useNextWeekForShoes ? bounds.nextSun : bounds.curSun;
    const shoeRotation = buildWeeklyShoeRotation(eventsData, shoeWeekStart, shoeWeekEnd, todayStr, useNextWeekForShoes, shoeMileageMap);

    const todayShoeItem = todayEv ? shoeRotation.schedule.find((s) => s.dateISO === todayStr) : null;
    todayWorkout.recommendedShoe = todayShoeItem
      ? { shoe: todayShoeItem.shoe, reason: todayShoeItem.reason }
      : null;

    if (tomorrowWorkout) {
      const tmwShoeItem = shoeRotation.schedule.find((s) => s.dateISO === tomorrowStr) || null;
      tomorrowWorkout.recommendedShoe = tmwShoeItem
        ? { shoe: tmwShoeItem.shoe, reason: tmwShoeItem.reason }
        : null;
    }

    // Corrida já concluída hoje (se sincronizada no Intervals.icu)
    const todayCompletedRuns = enrichedRuns.filter((r) => r.date === todayStr);
    const completedTodayRun = todayCompletedRuns.length > 0
      ? (() => {
          const totalKm = Math.round(todayCompletedRuns.reduce((s, r) => s + r.distKm, 0) * 100) / 100;
          const totalSec = todayCompletedRuns.reduce((s, r) => s + r.movingTimeSec, 0);
          const main = todayCompletedRuns[0];
          const paceSec = totalKm > 0 ? totalSec / totalKm : main.paceSecPerKm;
          const pMin = Math.floor(paceSec / 60);
          const pSec = Math.round(paceSec % 60);
          const paceStr = totalKm > 0 ? `${pMin}'${String(pSec).padStart(2, "0")}"/km` : main.pace;
          return {
            id: main.id,
            name: main.name,
            distKm: totalKm,
            distance: `${totalKm.toFixed(2).replace(".", ",")} km`,
            pace: paceStr,
            avgHR: main.avgHR || null,
            avgHRLabel: main.avgHR ? `${main.avgHR} bpm` : null,
            surface: main.surface,
            shoeName: shoeOverridesMap[String(main.id)] || main.defaultShoe || main.shoeName
          };
        })()
      : null;

    // Motor de Prontidão Explicável (P0.2 + check-ins do Supabase + separação pré vs. pós-treino)
    const readiness = evaluateReadiness({
      todayISO: todayStr,
      wellnessArr,
      loadSummary: pmcCalibrated.latest,
      volumeAlerts: progression.alerts,
      todayWorkout,
      tomorrowWorkout,
      completedTodayRun,
      checkinToday,
      checkinYesterday,
      profileRhrFallback: ATHLETE_CONFIG.profile.restingHrProfileBpm
    });

    // Protocolo Nutricional sincronizado (P0.4 + P0.5)
    const dailyProtocol = buildSynchronizedProtocols({
      todayISO: todayStr,
      eventsData,
      shoeRotation
    });

    // Contagem regressiva de provas
    const raceCountdowns = ATHLETE_CONFIG.targetRaces
      .map((r) => {
        const daysLeft = diffDaysISO(r.dateISO, todayStr);
        return {
          ...r,
          daysLeft,
          weeksLeft: +(daysLeft / 7).toFixed(1),
          isToday: daysLeft === 0,
          isTomorrow: daysLeft === 1
        };
      })
      .filter((r) => r.daysLeft >= 0);

    // Séries para os gráficos (P1.2)
    const wellnessSeries = wellnessArr
      .filter((w) => w.id)
      .sort((a, b) => a.id.localeCompare(b.id))
      .slice(-60)
      .map((w) => ({
        dateISO: w.id,
        dateBR: formatDM(w.id),
        restingHR: w.restingHR > 0 ? Number(w.restingHR) : null,
        hrv: w.hrv > 0 ? Number(w.hrv) : null,
        sleepHours: w.sleepSecs > 0 ? Math.round((w.sleepSecs / 3600) * 10) / 10 : null,
        sleepScore: w.sleepScore ?? null,
        weight: w.weight > 0 ? Number(w.weight) : null,
        bodyFat: w.bodyFat > 0 ? Number(w.bodyFat) : null
      }));

    const weeklyPlannedVsDone = Array.from(allKnownWeeksMap.values())
      .sort((a, b) => a.startISO.localeCompare(b.startISO))
      .filter((w) => w.plannedKm > 0 || w.rawKm > 0)
      .slice(-8);

    const intensityAndEfficiency = computeIntensityAndEfficiency(enrichedRuns, todayStr);
    const goalViability = evaluateGoalViability(enrichedRuns);
    const periodization = getCurrentPeriodizationPhase(todayStr);

    // Histórico completo de atividades (Intervals.icu desde 2020 + histórico 2026 sem duplicidade, mais recente -> mais antiga)
    const recentActivities = enrichedRuns.map((r) => {
      const isHist = String(r.id).startsWith("hist-");
      let weekGroup = "Histórico";
      let weekGroupShort = "Histórico";
      if (r.date >= bounds.curMon && r.date <= bounds.curSun) {
        weekGroup = "Semana Atual";
        weekGroupShort = "Sem. Atual";
      } else if (r.date >= bounds.lastMon && r.date <= bounds.lastSun) {
        weekGroup = "Semana Passada";
        weekGroupShort = "Sem. Passada";
      } else if (!isHist) {
        weekGroup = "Anteriores";
        weekGroupShort = "Anteriores";
      }
      return {
        id: r.id,
        dateISO: r.date,
        date: formatDMY(r.date),
        name: r.name,
        distance: `${r.distKm.toFixed(2).replace(".", ",")} km`,
        distKm: r.distKm,
        duration: r.duration,
        pace: r.pace,
        elevation: `${r.elevationM} m`,
        surface: r.surface,
        defaultShoe: r.defaultShoe || r.shoeName,
        shoeName: shoeOverridesMap[String(r.id)] || r.defaultShoe || r.shoeName,
        weekGroup,
        weekGroupShort
      };
    });

    const allTrackedRuns = enrichedRuns
      .filter((r) => !String(r.id).startsWith("hist-"))
      .map((r) => ({ id: r.id, date: r.date, distKm: r.distKm, defaultShoe: r.defaultShoe || r.shoeName }));

    const isFreshReq = Boolean(req.url && /[?&](t|fresh)=/i.test(req.url));
    res.setHeader("Cache-Control", isFreshReq ? "no-store" : "s-maxage=180, stale-while-revalidate=300");
    res.setHeader("Content-Type", "application/json");

    // Recordes pessoais: escaneia automaticamente streams apenas de corridas novas (> 14/12/2026) ainda não verificadas
    let dbRecords = Array.isArray(dbPrRes?.items) ? [...dbPrRes.items] : [];
    const scannedIds = scannedRes?.ids instanceof Set ? scannedRes.ids : new Set();

    if (isSupabaseConfigured()) {
      const candidateNewRuns = rawActivities
        .filter((a) => {
          const d = (a.start_date_local || "").split("T")[0];
          return /Run/i.test(a.type || "") && (a.distance || 0) >= 1000 && d > "2026-12-14" && !scannedIds.has(String(a.id));
        })
        .slice(0, 5);

      if (candidateNewRuns.length > 0) {
        const scannedNow = [];
        for (const r of candidateNewRuns) {
          const stRes = await fetchEndpoint(`https://intervals.icu/api/v1/activity/${r.id}/streams`, AUTH_HEADER);
          scannedNow.push(String(r.id));
          if (!stRes.ok || !Array.isArray(stRes.data)) continue;
          const tArr = stRes.data.find((s) => s.type === "time")?.data;
          const dArr = stRes.data.find((s) => s.type === "distance")?.data;
          const segs = computeBestSegmentsFromStreams(tArr, dArr);
          if (segs.length === 0) continue;

          const surface = r.trainer || /esteira/i.test(r.name || "") ? "Esteira" : "Rua (GPS)";
          const rDateISO = (r.start_date_local || "").split("T")[0];
          const curMerged = mergePersonalRecordsWithOverrides(ATHLETE_CONFIG.personalRecords, dbRecords);

          for (const seg of segs) {
            const card = curMerged.find((c) => Math.abs(Number(c.distanceKm) - Number(seg.distanceKm)) < 0.05);
            let curTimeSec = null;
            if (card && !card.isTarget) {
              const slot = [card.primary, card.secondary].find((s) => s && s.type === surface);
              if (slot && slot.hasData !== false && slot.timeSec != null) curTimeSec = slot.timeSec;
            }
            if (curTimeSec == null || seg.timeSec < curTimeSec) {
              const newRec = {
                distanceKm: seg.distanceKm,
                surface,
                timeSec: seg.timeSec,
                time: seg.time,
                pace: seg.pace,
                paceSecPerKm: seg.paceSecPerKm,
                date: formatDMY(rDateISO),
                source: `Intervals.icu (${r.name || "Corrida"})`,
                activityId: String(r.id),
                hasData: true
              };
              await upsertPersonalRecord(ATHLETE_ID, newRec);
              dbRecords = dbRecords.filter((x) => !(Math.abs(Number(x.distanceKm) - newRec.distanceKm) < 0.05 && x.surface === surface));
              dbRecords.push(newRec);
            }
          }
        }
        await markRunsScanned(ATHLETE_ID, scannedNow);
      }
    }

    const completedHalfs = enrichedRuns.filter((r) => r.distKm >= 21.0 && r.movingTimeSec > 0);
    const bestHalf = completedHalfs.length > 0
      ? [...completedHalfs].sort((a, b) => a.movingTimeSec - b.movingTimeSec)[0]
      : null;

    let personalRecords = mergePersonalRecordsWithOverrides(ATHLETE_CONFIG.personalRecords, dbRecords);
    if (bestHalf) {
      personalRecords = personalRecords.map((item) => (
        item.dist === "Meia Maratona" && item.isTarget
          ? {
              dist: "Meia Maratona",
              distanceKm: 21.0975,
              primary: {
                type: bestHalf.surface || "Rua (GPS)",
                time: bestHalf.duration,
                pace: bestHalf.pace,
                paceSecPerKm: bestHalf.paceSecPerKm,
                timeSec: bestHalf.movingTimeSec,
                date: formatDMY(bestHalf.date),
                source: `Intervals.icu (${bestHalf.name})`
              },
              secondary: { type: "Esteira", time: "Sem registro", hasData: false }
            }
          : item
      ));
    }

    const todayPersonalRecords = extractTodayPersonalRecords(personalRecords, todayStr);
    const prMatchResult = mapPersonalRecordsToActivities(personalRecords, recentActivities);
    for (const act of recentActivities) {
      const badges = prMatchResult.byActivityId[String(act.id)];
      if (badges && badges.length > 0) act.prBadges = badges;
    }
    const seasonSummary = computeSeasonSummary(enrichedRuns, brt.year, todayStr);

    // Planilha de Treinos: SOMENTE eventos reais do Intervals.icu (liveEvents), semana a semana Seg-Dom
    const dayShortNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const liveWorkouts = liveEvents
      .filter((e) => (e.category === "WORKOUT" || /Run/i.test(e.type || "")) && e.start_date_local)
      .map((e) => {
        const dateISO = String(e.start_date_local).split("T")[0];
        const dowIdx = new Date(`${dateISO}T12:00:00Z`).getUTCDay();
        const est = estimateScheduledEventMetrics(e);
        return {
          dateISO,
          dateBR: formatDM(dateISO),
          dayShort: dayShortNames[dowIdx] || "",
          name: e.name || "Treino",
          distKm: est.distanceKm,
          hasTimedEstimate: est.hasTimedEstimate,
          description: e.description ? String(e.description).replace(/\n+/g, " • ") : ""
        };
      })
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO));

    const rawTrainingPlanWeeks = [];
    for (let w = 0; w < 5; w++) {
      const wStart = addDaysISO(bounds.curMon, w * 7);
      const wEnd = addDaysISO(wStart, 6);
      const wRuns = liveWorkouts.filter((x) => x.dateISO >= wStart && x.dateISO <= wEnd);
      const totalKm = +(wRuns.reduce((s, x) => s + (x.distKm || 0), 0)).toFixed(1);
      rawTrainingPlanWeeks.push({
        label: `Semana ${w + 1} (${formatDM(wStart)} a ${formatDM(wEnd)})`,
        startISO: wStart,
        endISO: wEnd,
        isCurrent: w === 0,
        totalKm,
        workouts: wRuns
      });
    }
    const trainingPlanWeeks = matchPlanWeeksWithRuns(rawTrainingPlanWeeks, enrichedRuns, todayStr);
    const planCalendarMonths = buildMonthlyCalendarGrids(trainingPlanWeeks, enrichedRuns, todayStr);

    return res.status(200).json({
      success: true,
      syncMeta,
      updatedAt: brt.timeHHMM,
      date: brt.dateLongPT,
      todayISO: todayStr,
      writePinRequired: Boolean(process.env.DASHBOARD_ACCESS_PIN),
      remoteSync: {
        configured: isSupabaseConfigured(),
        checkins: remoteCheckins,
        shoeOverrides: shoeOverridesMap
      },
      athlete: ATHLETE_CONFIG.profile,
      athleteConfig: {
        configUpdatedAt: ATHLETE_CONFIG.configUpdatedAt,
        updatedLabel: ATHLETE_CONFIG.updatedLabel,
        profile: ATHLETE_CONFIG.profile,
        trainingZones: ATHLETE_CONFIG.trainingZones,
        gym: ATHLETE_CONFIG.gym,
        supplements: ATHLETE_CONFIG.supplements
      },
      readiness,
      loadSummary: {
        calibrated: pmcCalibrated.latest,
        rawIntervals: pmcRaw.latest,
        methodologyDoc: pmcCalibrated.methodologyDoc
      },
      todayWorkout,
      tomorrowWorkout,
      completedTodayRun,
      nextWorkout,
      shoeRotation,
      shoeCatalogWithWear,
      shoeSnapshotDateISO: ATHLETE_CONFIG.shoeSnapshotDateISO,
      allTrackedRuns,
      dailyProtocol,
      volumeStats: {
        previousMonth: prevMonthStats,
        currentMonth: currMonthStats,
        nextMonth: nextMonthStats,
        progressionAlerts: progression.alerts,
        progressionComparisons: progression.comparisons
      },
      sixMonthsHistory: monthsHistory,
      monthlyHistoryAll,
      earliestRunMonth: earliestRunYM,
      charts: {
        pmc90d: pmcCalibrated.series90d,
        pmcRaw90d: pmcRaw.series90d,
        wellnessSeries,
        weeklyPlannedVsDone,
        intensityAndEfficiency
      },
      goalViability,
      periodization,
      raceCountdowns,
      personalRecords,
      todayPersonalRecords,
      trainingPlanWeeks,
      planCalendarMonths,
      seasonSummary,
      activitiesTotalCount: recentActivities.length,
      recentActivities
    });
  } catch (error) {
    console.error("Intervals API Error:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Erro ao consultar a API do Intervals.icu"
    });
  }
}
