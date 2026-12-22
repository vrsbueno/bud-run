// Motor de corrida: enriquecimento de atividades, zonas, eficiência aeróbica,
// viabilidade Riegel das metas, periodização de 16 semanas e rodízio/vida útil de tênis (P1.3 + P1.4).

import { ATHLETE_CONFIG } from "./athleteConfig.js";
import { diffDaysISO, formatDM, formatDMY, getWeekBoundsMonSun } from "./brtDate.js";
import { computeRunRTSS } from "./loadEngine.js";

function untruncateRunName(rawName, plannedName) {
  let name = String(rawName || "Corrida").trim();
  if (plannedName) {
    const cityMatch = name.match(/^([^-]+-\s*)(.+)$/);
    const prefix = cityMatch ? cityMatch[1] : "";
    const core = cityMatch ? cityMatch[2].trim() : name;
    const plan = String(plannedName).trim();
    if (core.length >= 8 && plan.toLowerCase().startsWith(core.toLowerCase()) && plan.length > core.length) {
      name = `${prefix}${plan}`;
    }
  }
  const openCount = (name.match(/\(/g) || []).length;
  const closeCount = (name.match(/\)/g) || []).length;
  if (openCount > closeCount) name += ")";
  return name;
}

export function formatDurationCompact(sec) {
  if (!sec || sec <= 0) return "-";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h${m.toString().padStart(2, "0")}m`;
  return `${m}m${s.toString().padStart(2, "0")}s`;
}

export function formatPaceMinSec(secPerKm) {
  if (!secPerKm || secPerKm <= 0 || !Number.isFinite(secPerKm)) return "-";
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  if (s === 60) return `${m + 1}'00"/km`;
  return `${m}'${s.toString().padStart(2, "0")}"/km`;
}

export function detectSurface(act) {
  const name = act.name || "";
  if (/trail|28\s*praias|trilha/i.test(name) || act.type === "TrailRun") return "Trilha";
  if (act.type === "VirtualRun" || (!act.total_elevation_gain && /esteira|100m|pirâmide|progressiv|rodagem|aquec|interval/i.test(name))) {
    return "Esteira";
  }
  return "Rua";
}

/**
 * Converte atividades brutas do Intervals.icu + histórico em formato enriquecido unificado.
 */
export function normalizeAndEnrichRuns({
  intervalsActivities = [],
  historicalRuns = [],
  scheduledEvents = [],
  shoes = ATHLETE_CONFIG.shoes,
  thresholdPaceSecPerKm = ATHLETE_CONFIG.profile.thresholdPaceSecPerKm
}) {
  const shoeById = new Map(shoes.map((s) => [String(s.id), s.name]));
  const eventsByDate = new Map();
  for (const ev of scheduledEvents) {
    const d = (ev.start_date_local || "").split("T")[0];
    if (d && !eventsByDate.has(d)) eventsByDate.set(d, ev);
  }

  const runs = [];

  for (const a of intervalsActivities) {
    if (!(a.type === "Run" || a.type === "VirtualRun" || a.type === "TrailRun" || a.type === "Corrida")) continue;
    const date = (a.start_date_local || a.start_date || "").split("T")[0];
    if (!date) continue;
    const distKm = a.distance ? Math.round((a.distance / 1000) * 100) / 100 : 0;
    const sec = Number(a.moving_time) || 0;
    const elev = a.total_elevation_gain != null ? Math.round(Number(a.total_elevation_gain)) : 0;
    const paceSec = distKm > 0 && sec > 0 ? sec / distKm : 0;
    const avgHR = a.average_heartrate ? Math.round(Number(a.average_heartrate)) : null;
    const rTSS = computeRunRTSS({ distKm, movingTimeSec: sec, elevationM: elev, thresholdPaceSecPerKm });
    const rawLoad = a.icu_training_load != null ? Number(a.icu_training_load) : null;
    const plannedEv = eventsByDate.get(date) || null;
    const plannedKm = plannedEv?.distance ? Math.round((plannedEv.distance / 1000) * 10) / 10 : null;
    const adherencePct = plannedKm && plannedKm > 0 ? Math.round((distKm / plannedKm) * 100) : null;
    const fullName = untruncateRunName(a.name, plannedEv?.name);

    runs.push({
      id: a.id,
      date,
      dateBR: formatDM(date),
      name: fullName,
      distKm,
      dist: distKm,
      movingTimeSec: sec,
      duration: formatDurationCompact(sec),
      paceSecPerKm: paceSec,
      pace: formatPaceMinSec(paceSec),
      elevationM: elev,
      surface: detectSurface(a),
      avgHR,
      avgHRLabel: avgHR ? `${avgHR} bpm` : "-",
      maxHR: a.max_heartrate ? Math.round(Number(a.max_heartrate)) : null,
      rpe: a.icu_rpe != null ? Number(a.icu_rpe) : null,
      feel: a.feel != null ? Number(a.feel) : null,
      gearId: a.gear_id ? String(a.gear_id) : null,
      shoeName: a.gear_id ? (shoeById.get(String(a.gear_id)) || null) : null,
      defaultShoe: null,
      rawLoad,
      rTSS,
      plannedName: plannedEv ? plannedEv.name : null,
      plannedKm,
      adherencePct,
      source: a.source || "INTERVALS"
    });
  }

  // Atribui automaticamente o tênis sugerido pelo rodízio (Seg–Dom sem repetição) para treinos sem gear_id
  const runsByWeek = new Map();
  for (const r of runs) {
    const mon = getWeekBoundsMonSun(r.date).curMon;
    if (!runsByWeek.has(mon)) runsByWeek.set(mon, []);
    runsByWeek.get(mon).push(r);
  }
  for (const [mon, wkRuns] of runsByWeek.entries()) {
    const sortedWk = [...wkRuns].sort((a, b) => a.date.localeCompare(b.date));
    const used = new Set();
    const weekParity = Math.floor(Date.parse(`${mon}T12:00:00Z`) / (7 * 24 * 60 * 60 * 1000)) % 2;

    const metaList = sortedWk.map((r) => {
      const label = `${r.name} ${r.plannedName || ""}`;
      const dow = new Date(`${r.date}T12:00:00Z`).getUTCDay();
      const isTrail = r.surface === "Trilha" || /trail|28\s*praias|trilha/i.test(label);
      const isRace = /prova|meia maratona|28 praias/i.test(label);
      const isLong = !isRace && !isTrail && (r.distKm >= 11.8 || /long[aã]o|longo/i.test(label));
      const isMondayRegen = dow === 1 && !isRace && !isLong && !isTrail;
      const isQuality = !isRace && !isLong && !isTrail && /100m|100\/100|rampa|interval|tiro|fartlek|progressiv|ritmo|teste|pir[aâ]mide/i.test(label);
      if (r.shoeName) used.add(r.shoeName);
      return { r, isTrail, isRace, isLong, isMondayRegen, isQuality };
    });

    const pick = (candidates, item) => {
      const free = candidates.filter((c) => {
        if (used.has(c)) return false;
        if (c === "Novablast 5 Preto" && item.isLong) return false;
        if (c === "Megablast" && !(item.isRace && !item.isTrail && item.r.distKm > 10)) return false;
        return true;
      });
      const chosen = free.length > 0 ? free[0] : candidates[0];
      used.add(chosen);
      return chosen;
    };

    for (const it of metaList) {
      if (it.r.shoeName) { it.r.defaultShoe = it.r.shoeName; continue; }
      if (it.isTrail) { it.r.defaultShoe = "Trabuco 14"; used.add("Trabuco 14"); }
    }
    for (const it of metaList) {
      if (!it.r.defaultShoe && it.isRace && !it.isTrail && it.r.distKm > 10) {
        it.r.defaultShoe = "Megablast"; used.add("Megablast");
      }
    }
    for (const it of metaList) {
      if (!it.r.defaultShoe && it.isRace && it.r.distKm <= 10) {
        it.r.defaultShoe = pick(["Corre Grafeno 3", "Superblast 2", "Novablast 5 Verde"], it);
      }
    }
    for (const it of metaList) {
      if (!it.r.defaultShoe && it.isLong && it.r.distKm > 12) {
        it.r.defaultShoe = pick(["Superblast 2", "Novablast 5 Verde", "Nimbus 28"], it);
      }
    }
    for (const it of metaList) {
      if (!it.r.defaultShoe && it.isLong && it.r.distKm <= 12) {
        it.r.defaultShoe = pick(["Novablast 5 Verde", "Superblast 2", "Nimbus 28", "Corre Grafeno 3"], it);
      }
    }
    for (const it of metaList) {
      if (!it.r.defaultShoe && it.isMondayRegen) {
        it.r.defaultShoe = pick(["Nimbus 28", "Novablast 5 Preto", "Novablast 5 Verde", "Superblast 2"], it);
      }
    }
    for (const it of metaList) {
      if (!it.r.defaultShoe && it.isQuality) {
        it.r.defaultShoe = pick(["Corre Grafeno 3", "Novablast 5 Preto", "Superblast 2", "Novablast 5 Verde", "Nimbus 28"], it);
      }
    }
    const easyPrefs = weekParity === 0
      ? ["Novablast 5 Preto", "Novablast 5 Verde", "Superblast 2", "Nimbus 28", "Corre Grafeno 3"]
      : ["Novablast 5 Verde", "Novablast 5 Preto", "Superblast 2", "Nimbus 28", "Corre Grafeno 3"];
    for (const it of metaList) {
      if (!it.r.defaultShoe) it.r.defaultShoe = pick(easyPrefs, it);
      if (it.r.date === "2026-12-08") it.r.defaultShoe = "Novablast 5 Verde";
      it.r.shoeName = it.r.defaultShoe;
    }
  }

  for (const h of historicalRuns) {
    const exists = runs.some((r) => r.date === h.date && Math.abs(r.distKm - h.distKm) < 0.15);
    if (exists) continue;
    const paceSec = h.distKm > 0 && h.movingTimeSec > 0 ? h.movingTimeSec / h.distKm : 0;
    const rTSS = computeRunRTSS({
      distKm: h.distKm,
      movingTimeSec: h.movingTimeSec,
      elevationM: h.elevationM || 0,
      thresholdPaceSecPerKm
    });
    runs.push({
      id: `hist-${h.date}-${h.distKm}`,
      date: h.date,
      dateBR: formatDM(h.date),
      name: h.name || "Corrida",
      distKm: h.distKm,
      dist: h.distKm,
      movingTimeSec: h.movingTimeSec,
      duration: formatDurationCompact(h.movingTimeSec),
      paceSecPerKm: paceSec,
      pace: formatPaceMinSec(paceSec),
      elevationM: h.elevationM || 0,
      surface: h.elevationM > 0 ? "Rua" : "Esteira",
      avgHR: null,
      avgHRLabel: "-",
      maxHR: null,
      rpe: null,
      feel: null,
      gearId: null,
      shoeName: "Histórico Samsung",
      rawLoad: null,
      rTSS,
      plannedName: null,
      plannedKm: null,
      adherencePct: null,
      source: h.source || "SAMSUNG_HEALTH_CSV"
    });
  }

  return runs.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Calcula distribuição de intensidade (80/20) e eficiência aeróbica nos longões.
 */
export function computeIntensityAndEfficiency(enrichedRuns = [], todayISO) {
  const recent28 = enrichedRuns.filter((r) => {
    const diff = diffDaysISO(todayISO, r.date);
    return diff >= 0 && diff <= 28 && r.movingTimeSec > 0;
  });

  let lowSec = 0;
  let modSec = 0;
  let highSec = 0;

  for (const r of recent28) {
    const hr = r.avgHR;
    const pace = r.paceSecPerKm;
    if (hr && hr > 0) {
      if (hr <= 149) lowSec += r.movingTimeSec;
      else if (hr <= 162) modSec += r.movingTimeSec;
      else highSec += r.movingTimeSec;
    } else if (pace && pace > 0) {
      if (pace >= 350) lowSec += r.movingTimeSec;
      else if (pace >= 336) modSec += r.movingTimeSec;
      else highSec += r.movingTimeSec;
    }
  }

  const totalSec = lowSec + modSec + highSec;
  const distribution = totalSec > 0
    ? {
        hasData: true,
        lowPct: Math.round((lowSec / totalSec) * 100),
        moderatePct: Math.round((modSec / totalSec) * 100),
        highPct: Math.max(0, 100 - Math.round((lowSec / totalSec) * 100) - Math.round((modSec / totalSec) * 100)),
        totalHours: +(totalSec / 3600).toFixed(1),
        runsCount: recent28.length
      }
    : { hasData: false, lowPct: 0, moderatePct: 0, highPct: 0, totalHours: 0, runsCount: 0 };

  const longRunEfficiency = enrichedRuns
    .filter((r) => r.distKm >= 10 && r.movingTimeSec > 0 && r.avgHR > 0)
    .slice(0, 10)
    .reverse()
    .map((r) => {
      const speedMetersPerMin = (r.distKm * 1000) / (r.movingTimeSec / 60);
      const ef = Math.round((speedMetersPerMin / r.avgHR) * 1000) / 1000;
      return {
        dateISO: r.date,
        dateBR: r.dateBR,
        name: r.name,
        distKm: r.distKm,
        pace: r.pace,
        paceSecPerKm: Math.round(r.paceSecPerKm),
        avgHR: r.avgHR,
        efficiencyFactor: ef
      };
    });

  return { distribution, longRunEfficiency };
}

/**
 * Estima distância (km) e duração (s) reais de um evento planejado do Intervals.icu,
 * incluindo blocos prescritos por tempo (ex.: 15m de rampa) que o Intervals contabiliza como 0 m.
 */
export function estimateScheduledEventMetrics(ev, paceSecPerKm = 360) {
  if (!ev) return { distanceKm: 0, durationSec: 0, hasTimedEstimate: false };
  const steps = ev.workout_doc?.steps;
  if (Array.isArray(steps) && steps.length > 0) {
    let totalKm = 0;
    let totalSec = 0;
    let hasTimedEstimate = false;
    const walkSteps = (list, mult = 1) => {
      for (const s of list) {
        if (Array.isArray(s.steps) && s.steps.length > 0) {
          walkSteps(s.steps, mult * Math.max(1, Number(s.reps) || 1));
          continue;
        }
        const distM = Number(s.distance) || 0;
        const durS = Number(s.duration) || 0;
        if (distM > 0) {
          totalKm += (distM / 1000) * mult;
          totalSec += (durS > 0 ? durS : (distM / 1000) * paceSecPerKm) * mult;
        } else if (durS > 0) {
          const isRecovery = /rec|recupera|descanso|caminh|pausa/i.test(s.text || "");
          if (!isRecovery) {
            totalKm += (durS / paceSecPerKm) * mult;
            hasTimedEstimate = true;
          }
          totalSec += durS * mult;
        }
      }
    };
    walkSteps(steps, 1);
    return {
      distanceKm: Math.round(totalKm * 10) / 10,
      durationSec: Math.round(totalSec),
      hasTimedEstimate
    };
  }

  let distKm = ev.distance ? ev.distance / 1000 : 0;
  let durSec = ev.moving_time ? Number(ev.moving_time) : 0;
  let hasTimedEstimate = false;

  // Fallback textual caso workout_doc não esteja presente (ex.: eventos simplificados)
  if (ev.description) {
    const lines = String(ev.description).split(/\r?\n/);
    for (const line of lines) {
      if (!/^\s*-/.test(line)) continue;
      if (/\d+\s*(?:km|k|mtr)\b/i.test(line)) continue;
      if (/rec|recupera|descanso|caminh|pausa/i.test(line)) continue;
      const mMin = line.match(/\b(\d+)\s*m\b/i);
      if (mMin) {
        const mins = Number(mMin[1]);
        if (mins > 0 && mins <= 120) {
          distKm += (mins * 60) / paceSecPerKm;
          hasTimedEstimate = true;
        }
      }
    }
  }
  return {
    distanceKm: Math.round(distKm * 10) / 10,
    durationSec: Math.round(durSec),
    hasTimedEstimate
  };
}

/**
 * Calcula viabilidade das metas (10 km Sub-53 e Meia Sub-2h00) usando fórmula de Riegel + último longão.
 */
export function evaluateGoalViability(enrichedRuns = []) {
  const pr5kPrimary = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 5)?.primary || null;
  const pr5kSec = pr5kPrimary?.timeSec || 1520;
  const pr5kTimeLabel = pr5kPrimary?.time || formatDurationCompact(pr5kSec);
  const pr5kPaceLabel = pr5kPrimary?.pace || formatPaceMinSec(pr5kSec / 5);
  const pr10kSec = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 10)?.primary?.timeSec || 3387;
  const pr15kSec = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 15)?.primary?.timeSec || 5124;

  // Riegel: T2 = T1 * (D2/D1)^1.06
  const pred10kFrom5k = Math.round(pr5kSec * Math.pow(10 / 5, 1.06));
  const predHalfFrom15k = Math.round(pr15kSec * Math.pow(21.0975 / 15, 1.06));
  const latestLongRun = enrichedRuns.find((r) => r.distKm >= 14) || null;

  return {
    tenK: {
      targetLabel: "10 km em 31/12/2026 — Meta Sub 53:00 (< 5'18\"/km)",
      targetPace: "5'18\" /km",
      practicalWatchPace: "5'14\" /km",
      best5kPace: pr5kPaceLabel,
      best10kCurrent: `${formatDurationCompact(pr10kSec)} (${formatPaceMinSec(pr10kSec / 10)})`,
      riegelProjection: `${formatDurationCompact(pred10kFrom5k)} (${formatPaceMinSec(pred10kFrom5k / 10)})`,
      verdict: pred10kFrom5k <= 3180 ? "Viável no ritmo atual (margem curta)" : "Exige polimento + ritmo forte",
      practicalNote: `Pelo seu melhor 5 km de rua (${pr5kTimeLabel} • ${pr5kPaceLabel}), a projeção matemática para 10 km é ~${formatDurationCompact(pred10kFrom5k)} (${formatPaceMinSec(pred10kFrom5k / 10)}). Como o GPS em prova de rua costuma marcar ~10,1 km, mire 5'14"/km no relógio para garantir o Sub-53 com margem.`
    },
    halfMarathon: {
      targetLabel: "Meia Maratona de SP em 04/04/2027 — Meta Sub 2h00 (< 5'41\"/km)",
      targetPace: "5'41\" /km",
      best15kPace: `1:25:24 (${formatPaceMinSec(pr15kSec / 15)})`,
      latestLongRunLabel: latestLongRun
        ? `${latestLongRun.distKm.toFixed(1)} km em ${latestLongRun.pace}${latestLongRun.avgHR ? ` • FC ${latestLongRun.avgHR} bpm` : ""} (${latestLongRun.dateBR})`
        : "Sem longão recente >= 14 km",
      riegelProjection: `${formatDurationCompact(predHalfFrom15k)} (${formatPaceMinSec(predHalfFrom15k / 21.0975)})`,
      verdict: predHalfFrom15k <= 7400 ? "No caminho certo (16 semanas pela frente)" : "Construir mais volume Z2",
      practicalNote: `Seu recorde nos 15 km já está em 5'42"/km (apenas 1"/km do ritmo da Meia). Com 16 semanas de progressão gradual até 21 km, o Sub-2h00 é totalmente alcançável.`
    }
  };
}

/**
 * Identifica a fase atual dentro da periodização de 16 semanas até 04/04/2027.
 */
export function getCurrentPeriodizationPhase(todayISO) {
  const phases = ATHLETE_CONFIG.periodization16Weeks.map((p) => {
    let status = "upcoming";
    if (todayISO > p.endISO) status = "completed";
    else if (todayISO >= p.startISO && todayISO <= p.endISO) status = "active";
    return { ...p, status };
  });

  const active = phases.find((p) => p.status === "active") || phases[0];
  const weekNum = Math.max(1, Math.min(16, Math.floor(diffDaysISO(todayISO, "2026-12-14") / 7) + 1));
  return {
    currentWeekOf16: todayISO < "2026-12-14" ? 0 : weekNum,
    activePhase: active,
    phases
  };
}

/**
 * Rodízio semanal de tênis (Seg–Dom sem repetição) integrando km acumulados e vida útil.
 */
export function buildWeeklyShoeRotation(weekEvents, weekStartISO, weekEndISO, todayStr, isNextWeek = false, shoeMileageMap = {}) {
  const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const runs = (Array.isArray(weekEvents) ? weekEvents : [])
    .filter((e) => {
      const dStr = (e.start_date_local || "").split("T")[0];
      return dStr >= weekStartISO && dStr <= weekEndISO;
    })
    .sort((a, b) => (a.start_date_local || "").localeCompare(b.start_date_local || ""));

  const uniqueByDate = [];
  const seenDates = new Set();
  for (const ev of runs) {
    const dStr = ev.start_date_local.split("T")[0];
    if (seenDates.has(dStr)) continue;
    seenDates.add(dStr);
    const dt = new Date(`${dStr}T12:00:00Z`);
    const dow = dt.getUTCDay();
    const name = ev.name || "Treino";
    const est = estimateScheduledEventMetrics(ev);
    const distKm = est.distanceKm > 0
      ? est.distanceKm
      : (ev.distance && ev.distance > 0
          ? +(ev.distance / 1000).toFixed(1)
          : ((name.match(/(\d+(?:[.,]\d+)?)\s*k/i) || [])[1] ? parseFloat(name.match(/(\d+(?:[.,]\d+)?)\s*k/i)[1].replace(",", ".")) : 6));
    const isTrail = /trail|28\s*praias|trilha/i.test(name);
    const isRace = /prova|corrida\s*\d|race|meia maratona|28 praias/i.test(name);
    const isLong = !isRace && !isTrail && /long[aã]o|longo/i.test(name);
    const isMondayRegen = dow === 1 && !isRace && !isLong && !isTrail;
    const isQuality = !isRace && !isLong && !isTrail && /100m|100\/100|rampa|interval|tiro|fartlek|progressiv|ritmo|teste|pir[aâ]mide/i.test(name);

    uniqueByDate.push({
      dateISO: dStr,
      dateBR: formatDM(dStr),
      dayShort: dayNames[dow],
      dow,
      name,
      distKm,
      isTrail,
      isRace,
      isLong,
      isMondayRegen,
      isQuality,
      shoe: null,
      reason: ""
    });
  }

  const shoeMaxByName = new Map(ATHLETE_CONFIG.shoes.map((s) => [s.name, s.maxKm]));
  const getWearRatio = (name) => {
    const km = Number(shoeMileageMap[name] || 0);
    const max = shoeMaxByName.get(name) || 600;
    return km / max;
  };

  const used = new Set();
  const pickBestAvailable = (candidates, item) => {
    const free = candidates.filter((c) => {
      if (used.has(c)) return false;
      if (c === "Novablast 5 Preto" && item.isLong) return false;
      if (c === "Megablast" && !(item.isRace && !item.isTrail && item.distKm > 10)) return false;
      return true;
    });
    if (free.length === 0) return candidates[0];
    // Se o preferido principal estiver >= 90% da vida útil, prioriza alternativa livre com menor desgaste
    const primary = free[0];
    if (getWearRatio(primary) >= 0.9 && free.length > 1) {
      const fresher = [...free].sort((a, b) => getWearRatio(a) - getWearRatio(b))[0];
      used.add(fresher);
      return fresher;
    }
    used.add(primary);
    return primary;
  };

  for (const it of uniqueByDate) {
    if (it.isTrail) {
      it.shoe = "Trabuco 14";
      it.reason = "Trail / Trilha — uso específico";
      used.add("Trabuco 14");
    }
  }
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isRace && !it.isTrail && it.distKm > 10) {
      it.shoe = "Megablast";
      it.reason = `Prova de asfalto > 10 km (${it.distKm} km) — uso exclusivo`;
      used.add("Megablast");
    }
  }
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isRace && it.distKm <= 10) {
      it.shoe = pickBestAvailable(["Corre Grafeno 3", "Superblast 2", "Novablast 5 Verde"], it);
      it.reason = `Prova até 10 km (${it.distKm} km)`;
    }
  }
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isLong && it.distKm > 12) {
      it.shoe = pickBestAvailable(["Superblast 2", "Novablast 5 Verde", "Nimbus 28"], it);
      it.reason = `Longão > 12 km (${it.distKm} km)`;
    }
  }
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isLong && it.distKm <= 12) {
      it.shoe = pickBestAvailable(["Novablast 5 Verde", "Superblast 2", "Nimbus 28", "Corre Grafeno 3"], it);
      it.reason = `Longão até 12 km (${it.distKm} km)`;
    }
  }
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isMondayRegen) {
      it.shoe = pickBestAvailable(["Nimbus 28", "Novablast 5 Preto", "Novablast 5 Verde", "Superblast 2"], it);
      it.reason = "Regenerativo de segunda-feira";
    }
  }
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isQuality) {
      it.shoe = pickBestAvailable(["Corre Grafeno 3", "Novablast 5 Preto", "Superblast 2", "Novablast 5 Verde", "Nimbus 28"], it);
      it.reason = "Treino de ritmo / tiros / rampa";
    }
  }

  const startDt = new Date(`${weekStartISO}T12:00:00Z`);
  const weekParity = Math.floor(startDt.getTime() / (7 * 24 * 60 * 60 * 1000)) % 2;
  const easyPrefs = weekParity === 0
    ? ["Novablast 5 Preto", "Novablast 5 Verde", "Superblast 2", "Nimbus 28", "Corre Grafeno 3"]
    : ["Novablast 5 Verde", "Novablast 5 Preto", "Superblast 2", "Nimbus 28", "Corre Grafeno 3"];

  for (const it of uniqueByDate) {
    if (!it.shoe) {
      it.shoe = pickBestAvailable(easyPrefs, it);
      it.reason = "Rodagem leve da semana";
    }
  }

  const todayItem = uniqueByDate.find((it) => it.dateISO === todayStr);
  const nextItem = uniqueByDate.find((it) => it.dateISO > todayStr) || uniqueByDate[0] || null;
  const targetHighlight = todayItem || nextItem;

  return {
    weekLabel: `${formatDM(weekStartISO)} a ${formatDM(weekEndISO)}`,
    isNextWeek,
    highlight: targetHighlight
      ? {
          isToday: !!todayItem,
          label: todayItem ? "Para o Treino de Hoje" : `Próximo Treino (${targetHighlight.dayShort} • ${targetHighlight.dateBR})`,
          dateBR: targetHighlight.dateBR,
          dayShort: targetHighlight.dayShort,
          workoutName: targetHighlight.name,
          shoe: targetHighlight.shoe,
          reason: targetHighlight.reason
        }
      : null,
    schedule: uniqueByDate.map((it) => ({
      dateISO: it.dateISO,
      dateBR: it.dateBR,
      dayShort: it.dayShort,
      workoutName: it.name,
      distKm: it.distKm,
      shoe: it.shoe,
      reason: it.reason,
      isToday: it.dateISO === todayStr
    })),
    rules: ATHLETE_CONFIG.shoes.map((s) => ({
      id: s.id,
      name: s.name,
      rule: s.rule,
      initialKm: s.initialKm,
      warnKm: s.warnKm,
      maxKm: s.maxKm,
      missingFromPrint: Boolean(s.missingFromPrint)
    }))
  };
}

/**
 * Calcula a quilometragem acumulada de cada tênis a partir da base do Strava (13/12/2026)
 * somando automaticamente treinos posteriores e recalculando trocas manuais de pares.
 */
export function computeShoeAccumulatedKm({
  shoes = ATHLETE_CONFIG.shoes,
  runs = [],
  overridesMap = {},
  missingInitialOverrides = {},
  snapshotDateISO = ATHLETE_CONFIG.shoeSnapshotDateISO
}) {
  const kmMap = new Map();
  for (const s of shoes) {
    const initVal = s.missingFromPrint && missingInitialOverrides[s.name] != null
      ? Number(missingInitialOverrides[s.name])
      : Number(s.initialKm || 0);
    kmMap.set(s.name, Number.isFinite(initVal) ? initVal : 0);
  }

  for (const r of runs) {
    if (!r || !r.date || String(r.id || "").startsWith("hist-")) continue;
    // Corridas até 13/12/2026 estão consolidadas na base do Strava e travadas
    if (r.date <= snapshotDateISO) continue;
    const dist = Number(r.distKm || 0);
    if (dist <= 0) continue;
    const defShoe = r.defaultShoe || r.shoeName;
    const chosenShoe = overridesMap[r.id] || defShoe;
    if (chosenShoe && kmMap.has(chosenShoe)) {
      kmMap.set(chosenShoe, kmMap.get(chosenShoe) + dist);
    }
  }

  return shoes.map((s) => {
    const totalKm = Math.round((kmMap.get(s.name) || 0) * 10) / 10;
    const maxKm = s.maxKm || 600;
    const warnKm = s.warnKm || Math.round(maxKm * 0.8);
    const pct = Math.min(100, Math.round((totalKm / maxKm) * 100));
    const status = totalKm >= maxKm ? "danger" : (totalKm >= warnKm ? "warn" : "ok");
    const needsInitialInput = Boolean(s.missingFromPrint && missingInitialOverrides[s.name] == null);
    return {
      ...s,
      totalKm,
      warnKm,
      maxKm,
      pct,
      status,
      needsInitialInput
    };
  });
}

function fmtPrTime(sec, distKm) {
  const s = Math.max(1, Math.round(sec));
  if (distKm <= 1.05) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}'${String(rem).padStart(2, "0")}"`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
    : `${m}:${String(rem).padStart(2, "0")}`;
}

function fmtPrPace(secPerKm) {
  const s = Math.max(1, Math.round(secPerKm));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}'${String(rem).padStart(2, "0")}" /km`;
}

export function computeBestSegmentsFromStreams(timeArr, distArr, targetDistancesKm = [1, 3, 5, 10, 15, 21.0975]) {
  if (!Array.isArray(timeArr) || !Array.isArray(distArr) || timeArr.length < 2 || distArr.length < 2) {
    return [];
  }
  const results = [];
  for (const distKm of targetDistancesKm) {
    const targetM = distKm * 1000;
    if ((distArr[distArr.length - 1] || 0) - (distArr[0] || 0) < targetM) continue;
    let bestSec = Infinity;
    let j = 0;
    for (let i = 0; i < distArr.length; i++) {
      while (j < distArr.length && distArr[j] - distArr[i] < targetM) j++;
      if (j >= distArr.length) break;
      const d0 = distArr[j - 1] - distArr[i];
      const d1 = distArr[j] - distArr[i];
      const t0 = timeArr[j - 1] - timeArr[i];
      const t1 = timeArr[j] - timeArr[i];
      const frac = d1 > d0 ? (targetM - d0) / (d1 - d0) : 0;
      const dt = t0 + frac * (t1 - t0);
      if (dt > 0 && dt < bestSec) bestSec = dt;
    }
    if (Number.isFinite(bestSec)) {
      const timeSec = Math.round(bestSec);
      const paceSecPerKm = Math.round(timeSec / distKm);
      results.push({
        distanceKm: distKm,
        timeSec,
        paceSecPerKm,
        time: fmtPrTime(timeSec, distKm),
        pace: fmtPrPace(paceSecPerKm)
      });
    }
  }
  return results;
}

export function mergePersonalRecordsWithOverrides(basePRs = [], dbRecords = []) {
  return (basePRs || []).map((item) => {
    const matches = (dbRecords || []).filter((r) => Math.abs(Number(r.distanceKm) - Number(item.distanceKm)) < 0.05);
    if (matches.length === 0) return item;

    if (item.isTarget) {
      const sorted = [...matches].sort((a, b) => a.timeSec - b.timeSec);
      const best = sorted[0];
      const other = sorted.find((m) => m.surface !== best.surface);
      return {
        dist: item.dist,
        distanceKm: item.distanceKm,
        primary: {
          type: best.surface,
          time: best.time,
          pace: best.pace,
          paceSecPerKm: best.paceSecPerKm,
          timeSec: best.timeSec,
          date: best.date,
          source: best.source
        },
        secondary: other
          ? {
              type: other.surface,
              time: other.time,
              pace: other.pace,
              paceSecPerKm: other.paceSecPerKm,
              timeSec: other.timeSec,
              date: other.date,
              source: other.source,
              hasData: true
            }
          : {
              type: best.surface === "Rua (GPS)" ? "Esteira" : "Rua (GPS)",
              time: "Sem registro",
              pace: "-",
              paceSecPerKm: null,
              timeSec: null,
              date: "-",
              hasData: false
            }
      };
    }

    const slots = [
      item.primary ? { ...item.primary, hasData: item.primary.timeSec != null } : null,
      item.secondary ? { ...item.secondary } : null
    ].filter(Boolean);

    for (const rec of matches) {
      const idx = slots.findIndex((s) => s.type === rec.surface);
      if (idx >= 0) {
        const cur = slots[idx];
        if (!cur.hasData || !cur.timeSec || rec.timeSec < cur.timeSec) {
          slots[idx] = {
            type: rec.surface,
            time: rec.time,
            pace: rec.pace,
            paceSecPerKm: rec.paceSecPerKm,
            timeSec: rec.timeSec,
            date: rec.date,
            source: rec.source,
            hasData: true
          };
        }
      }
    }

    const withTime = slots.filter((s) => s.hasData && s.timeSec != null).sort((a, b) => a.timeSec - b.timeSec);
    const withoutTime = slots.filter((s) => !s.hasData || s.timeSec == null);
    const ordered = [...withTime, ...withoutTime];
    return {
      ...item,
      primary: ordered[0] || item.primary,
      secondary: ordered[1] || item.secondary
    };
  });
}

/**
 * Retorna os recordes pessoais batidos exatamente na data de hoje (record_date === DD/MM/AAAA em BRT).
 * Determinístico: sem localStorage, desaparece automaticamente no dia seguinte em qualquer dispositivo.
 */
export function extractTodayPersonalRecords(personalRecords = [], todayISO) {
  if (!todayISO || !Array.isArray(personalRecords)) return [];
  const todayDMY = formatDMY(todayISO);
  const hits = [];
  for (const item of personalRecords) {
    if (!item || item.isTarget) continue;
    const distLabel = item.dist === "Meia Maratona"
      ? "Meia Maratona"
      : `${String(item.dist || "").replace(/^Melhor\s+/i, "").trim()}`;
    for (const slot of [item.primary, item.secondary]) {
      if (!slot || slot.hasData === false || !slot.time) continue;
      if (String(slot.date || "").trim() === todayDMY) {
        const shortSurface = /esteira/i.test(slot.type || "") ? "Esteira" : "Rua";
        hits.push({
          dist: distLabel,
          distanceKm: item.distanceKm || null,
          surface: shortSurface,
          time: slot.time,
          pace: slot.pace || null,
          date: slot.date
        });
      }
    }
  }
  return hits;
}

