// Vercel Serverless Function: /api/data.js
// Integrates with Intervals.icu to fetch readiness, workouts, recent activities (last week + current week),
// monthly/weekly volumes (Mon-Sun with 01/11 in Oct and 30/11 rolled to Dec), 6-month historical volume, and PRs.

export const DECEMBER_2026_FALLBACK = [
  {
    name: "Rodagem 6k Leve",
    start_date_local: "2026-11-30T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2160,
    description: "Rodagem\n- Rodagem 6km"
  },
  {
    name: "2k Aquec + 4k Leve",
    start_date_local: "2026-12-01T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2160,
    description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nRodagem\n- Rodagem 4km"
  },
  {
    name: "100m/100m (20 voltas)",
    start_date_local: "2026-12-03T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2160,
    description: "Warmup\n- Aquecimento 2km\n\n20x\n- Forte 100mtr\n- Trote leve 100mtr"
  },
  {
    name: "Prova 7km",
    start_date_local: "2026-12-06T07:00:00",
    type: "Run",
    distance: 7000,
    moving_time: 2340,
    description: "Prova\n- Prova 7km"
  },
  {
    name: "Rodagem 6k Leve",
    start_date_local: "2026-12-07T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2160,
    description: "Rodagem\n- Rodagem 6km"
  },
  {
    name: "2k Aquec + 4k Progressivo",
    start_date_local: "2026-12-08T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2100,
    description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nProgressivo\n- Progressivo 4km"
  },
  {
    name: "2k Aquec + 15' Rampa 200m + 3k Leve",
    start_date_local: "2026-12-10T06:30:00",
    type: "Run",
    distance: 7000,
    moving_time: 2700,
    description: "Obs: Fazer educativos de rampa e tiros de 200m em rampa durante 15'.\n\nWarmup\n- Aquecimento 2km\n\nRampa\n- Rampa 200m 15m\n\nRodagem\n- Rodagem 3km"
  },
  {
    name: "Longão 15km",
    start_date_local: "2026-12-12T06:30:00",
    type: "Run",
    distance: 15000,
    moving_time: 5400,
    description: "Longão\n- Longão 15km"
  },
  {
    name: "Rodagem 6k Leve",
    start_date_local: "2026-12-14T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2160,
    description: "Rodagem\n- Rodagem 6km"
  },
  {
    name: "2k Aquec + 5k Leve",
    start_date_local: "2026-12-15T06:30:00",
    type: "Run",
    distance: 7000,
    moving_time: 2520,
    description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nRodagem\n- Rodagem 5km"
  },
  {
    name: "2k Aquec + 20' Rampa 200m + 2x2k (rec 3')",
    start_date_local: "2026-12-17T06:30:00",
    type: "Run",
    distance: 8500,
    moving_time: 3300,
    description: "Obs: Fazer educativos de rampa e tiros de 200m em rampa durante 20'.\n\nWarmup\n- Aquecimento 2km\n\nRampa\n- Rampa 200m 20m\n\n2x\n- Tiro 2km\n- Recuperação 3m"
  },
  {
    name: "Longão 18km",
    start_date_local: "2026-12-19T06:30:00",
    type: "Run",
    distance: 18000,
    moving_time: 6480,
    description: "Longão\n- Longão 18km"
  },
  {
    name: "Rodagem 6k Leve",
    start_date_local: "2026-12-21T06:30:00",
    type: "Run",
    distance: 6000,
    moving_time: 2160,
    description: "Rodagem\n- Rodagem 6km"
  },
  {
    name: "2k Aquec + 5k Progressivo",
    start_date_local: "2026-12-22T06:30:00",
    type: "Run",
    distance: 7000,
    moving_time: 2460,
    description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nProgressivo\n- Progressivo 5km"
  },
  {
    name: "2k Aquec + 15' Rampa 200m + 3k Leve",
    start_date_local: "2026-12-24T06:30:00",
    type: "Run",
    distance: 7000,
    moving_time: 2700,
    description: "Obs: Fazer educativos de rampa e tiros de 200m em rampa durante 15'.\n\nWarmup\n- Aquecimento 2km\n\nRampa\n- Rampa 200m 15m\n\nRodagem\n- Rodagem 3km"
  },
  {
    name: "Longão 12km",
    start_date_local: "2026-12-26T06:30:00",
    type: "Run",
    distance: 12000,
    moving_time: 4320,
    description: "Longão\n- Longão 12km"
  },
  {
    name: "Rodagem 4k Leve",
    start_date_local: "2026-12-28T06:30:00",
    type: "Run",
    distance: 4000,
    moving_time: 1440,
    description: "Rodagem\n- Rodagem 4km"
  },
  {
    name: "100m/100m (16 voltas)",
    start_date_local: "2026-12-29T06:30:00",
    type: "Run",
    distance: 5200,
    moving_time: 1920,
    description: "Warmup\n- Aquecimento 2km\n\n16x\n- Forte 100mtr\n- Trote leve 100mtr"
  },
  {
    name: "Prova 10km",
    start_date_local: "2026-12-31T07:00:00",
    type: "Run",
    distance: 10000,
    moving_time: 3300,
    description: "Prova\n- Prova 10km"
  }
];

export const SHOE_COLLECTION_RULES = [
  { name: "Superblast 2", rule: "Longões acima de 12 km e qualquer treino" },
  { name: "Megablast", rule: "SOMENTE provas de asfalto acima de 10 km" },
  { name: "Trabuco 14", rule: "Provas e treinos de Trail (ex.: Desafio 28 Praias)" },
  { name: "Nimbus 28", rule: "Regenerativos de segunda-feira e qualquer treino" },
  { name: "Corre 3 Grafeno", rule: "Provas até 10 km e qualquer treino" },
  { name: "Novablast 5 Verde", rule: "Longões até 12 km e qualquer treino" },
  { name: "Novablast 5 Preto", rule: "Qualquer treino da semana (não usar em longões)" }
];

function extractDistKm(ev) {
  if (ev.distance && ev.distance > 0) return +(ev.distance / 1000).toFixed(1);
  const m = (ev.name || "").match(/(\d+(?:[.,]\d+)?)\s*k/i);
  return m ? parseFloat(m[1].replace(",", ".")) : 6;
}

export function buildWeeklyShoeRotation(weekEvents, weekStartISO, weekEndISO, todayStr, isNextWeek = false) {
  const pad = (n) => n.toString().padStart(2, "0");
  const fmtDM = (iso) => {
    const p = iso.split("-");
    return `${p[2]}/${p[1]}`;
  };
  const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const runs = (Array.isArray(weekEvents) ? weekEvents : [])
    .filter((e) => {
      const dStr = (e.start_date_local || "").split("T")[0];
      return dStr >= weekStartISO && dStr <= weekEndISO;
    })
    .sort((a, b) => (a.start_date_local || "").localeCompare(b.start_date_local || ""));

  // Deduplicate by date (prefer first workout of date)
  const uniqueByDate = [];
  const seenDates = new Set();
  for (const ev of runs) {
    const dStr = ev.start_date_local.split("T")[0];
    if (seenDates.has(dStr)) continue;
    seenDates.add(dStr);
    const dt = new Date(`${dStr}T12:00:00`);
    const dow = dt.getDay();
    const name = ev.name || "Treino";
    const distKm = extractDistKm(ev);
    const isTrail = /trail|28\s*praias|trilha/i.test(name);
    const isRace = /prova|corrida\s*\d|race|meia maratona|28 praias/i.test(name);
    const isLong = !isRace && !isTrail && /long[aã]o|longo/i.test(name);
    const isMondayRegen = dow === 1 && !isRace && !isLong && !isTrail;
    const isQuality = !isRace && !isLong && !isTrail && /100m|100\/100|rampa|interval|tiro|fartlek|progressiv|ritmo|teste|pir[aâ]mide/i.test(name);

    uniqueByDate.push({
      dateISO: dStr,
      dateBR: fmtDM(dStr),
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

  // Week parity for alternating easy run preferences (Preto vs Verde)
  const startDt = new Date(`${weekStartISO}T12:00:00`);
  const weekParity = Math.floor(startDt.getTime() / (7 * 24 * 60 * 60 * 1000)) % 2;

  const used = new Set();
  const pickFirstFree = (candidates, item) => {
    for (const c of candidates) {
      if (used.has(c)) continue;
      if (c === "Novablast 5 Preto" && item.isLong) continue;
      if (c === "Megablast" && !(item.isRace && !item.isTrail && item.distKm > 10)) continue;
      used.add(c);
      return c;
    }
    return candidates[0];
  };

  // Priority 0: Trail runs / races -> Trabuco 14 (EXCLUSIVE)
  for (const it of uniqueByDate) {
    if (it.isTrail) {
      it.shoe = "Trabuco 14";
      it.reason = "Trail / Trilha — uso específico";
      used.add("Trabuco 14");
    }
  }

  // Priority 1: Road races > 10km -> Megablast (EXCLUSIVE)
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isRace && !it.isTrail && it.distKm > 10) {
      it.shoe = "Megablast";
      it.reason = `Prova de asfalto > 10 km (${it.distKm} km) — uso exclusivo`;
      used.add("Megablast");
    }
  }

  // Priority 2: Races <= 10km -> Corre 3 Grafeno
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isRace && it.distKm <= 10) {
      it.shoe = pickFirstFree(["Corre 3 Grafeno", "Superblast 2", "Novablast 5 Verde"], it);
      it.reason = `Prova até 10 km (${it.distKm} km)`;
    }
  }

  // Priority 3: Long runs > 12km -> Superblast 2
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isLong && it.distKm > 12) {
      it.shoe = pickFirstFree(["Superblast 2", "Novablast 5 Verde", "Nimbus 28"], it);
      it.reason = `Longão > 12 km (${it.distKm} km)`;
    }
  }

  // Priority 4: Long runs <= 12km -> Novablast 5 Verde (never Preto)
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isLong && it.distKm <= 12) {
      it.shoe = pickFirstFree(["Novablast 5 Verde", "Superblast 2", "Nimbus 28", "Corre 3 Grafeno"], it);
      it.reason = `Longão até 12 km (${it.distKm} km)`;
    }
  }

  // Priority 5: Monday regeneratives -> Nimbus 28
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isMondayRegen) {
      it.shoe = pickFirstFree(["Nimbus 28", "Novablast 5 Preto", "Novablast 5 Verde", "Superblast 2"], it);
      it.reason = "Regenerativo de segunda-feira";
    }
  }

  // Priority 6: Quality sessions (tiros/rampa/progressivo/fartlek/ritmo)
  for (const it of uniqueByDate) {
    if (!it.shoe && it.isQuality) {
      it.shoe = pickFirstFree(
        ["Corre 3 Grafeno", "Novablast 5 Preto", "Superblast 2", "Novablast 5 Verde", "Nimbus 28"],
        it
      );
      it.reason = "Treino de ritmo / tiros / rampa";
    }
  }

  // Priority 7: Remaining easy runs (alternate Verde / Preto by week parity)
  const easyPrefs = weekParity === 0
    ? ["Novablast 5 Preto", "Novablast 5 Verde", "Superblast 2", "Nimbus 28", "Corre 3 Grafeno"]
    : ["Novablast 5 Verde", "Novablast 5 Preto", "Superblast 2", "Nimbus 28", "Corre 3 Grafeno"];

  for (const it of uniqueByDate) {
    if (!it.shoe) {
      it.shoe = pickFirstFree(easyPrefs, it);
      it.reason = "Rodagem leve da semana";
    }
  }

  // Determine highlight item (today's run, or next upcoming run >= todayStr)
  const todayItem = uniqueByDate.find((it) => it.dateISO === todayStr);
  const nextItem = uniqueByDate.find((it) => it.dateISO > todayStr) || uniqueByDate[0] || null;
  const targetHighlight = todayItem || nextItem;

  return {
    weekLabel: `${fmtDM(weekStartISO)} a ${fmtDM(weekEndISO)}`,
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
    rules: SHOE_COLLECTION_RULES
  };
}

export function calculateSegDomWeeks(year, month, runList) {
  const pad = n => n.toString().padStart(2, "0");
  const toDisplay = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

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
    // Se a semana inicia nos dias 30 ou 31 e for Segunda-feira (como 30/11), pertence à semana 1 do mês seguinte
    if (curDate.getMonth() === month - 1 && curDate.getDate() >= 30 && curDate.getDay() === 1) {
      break;
    }

    const wStart = new Date(curDate);
    const dow = wStart.getDay();
    const daysToSun = (7 - dow) % 7;
    const wEnd = new Date(wStart.getTime() + daysToSun * 24 * 60 * 60 * 1000);

    const startISO = toISO(wStart);
    const endISO = toISO(wEnd);

    const weekRuns = runList.filter(r => r.date >= startISO && r.date <= endISO);
    const totalKm = weekRuns.reduce((sum, r) => sum + r.dist, 0);

    weeks.push({
      label: `Semana ${weekNum} (${toDisplay(wStart)} a ${toDisplay(wEnd)})`,
      km: totalKm.toFixed(1) + " km",
      rawKm: Math.round(totalKm * 10) / 10,
      count: weekRuns.length
    });

    curDate = new Date(wEnd.getTime() + 24 * 60 * 60 * 1000);
    weekNum++;
  }

  const totalMonthKm = weeks.reduce((sum, w) => sum + w.rawKm, 0);
  const monthNames = ["", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

  return {
    month: `${monthNames[month]} / ${year}`,
    totalKm: totalMonthKm.toFixed(1) + " km",
    weeks
  };
}

export default async function handler(req, res) {
  // Configs
  const ATHLETE_ID = process.env.INTERVALS_ATHLETE_ID || "i779517";
  const API_KEY = process.env.INTERVALS_API_KEY;
  if (!API_KEY) {
    return res.status(500).json({
      success: false,
      error: "INTERVALS_API_KEY não configurada"
    });
  }
  const AUTH_HEADER = "Basic " + Buffer.from(`API_KEY:${API_KEY}`).toString("base64");

  // Timezone BR (America/Sao_Paulo: UTC-3)
  const now = new Date();
  const brDateStr = now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }); // "DD/MM/YYYY"
  const brTimeStr = now.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const [dBr, mBr, yBr] = brDateStr.split("/");
  const todayStr = `${yBr}-${mBr}-${dBr}`; // "YYYY-MM-DD"

  // Week windows (Seg-Dom) calculated upfront for both API query and rotation
  const toISODate = dt => dt.toISOString().split("T")[0];
  const todayDateObj = new Date(`${todayStr}T12:00:00`);
  const dayOfWeek = todayDateObj.getDay();
  const diffToCurrentMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const curMonday = new Date(todayDateObj.getTime() + diffToCurrentMonday * 24 * 60 * 60 * 1000);
  const curSunday = new Date(curMonday.getTime() + 6 * 24 * 60 * 60 * 1000);
  const nextMonday = new Date(curMonday.getTime() + 7 * 24 * 60 * 60 * 1000);
  const nextSunday = new Date(curSunday.getTime() + 7 * 24 * 60 * 60 * 1000);
  const lastMonday = new Date(curMonday.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastSunday = new Date(curMonday.getTime() - 1 * 24 * 60 * 60 * 1000);

  const curMonStr = toISODate(curMonday);
  const curSunStr = toISODate(curSunday);
  const nextMonStr = toISODate(nextMonday);
  const nextSunStr = toISODate(nextSunday);
  const lastMonStr = toISODate(lastMonday);
  const lastSunStr = toISODate(lastSunday);

  // Date ranges
  const past60Days = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
  const oldestPastStr = past60Days.toISOString().split("T")[0];
  const past210Days = new Date(now.getTime() - 210 * 24 * 60 * 60 * 1000);
  const oldestActivitiesStr = past210Days.toISOString().split("T")[0];

  try {
    // 1. Fetch Wellness (Resting HR, TSB, CTL, ATL)
    const wellnessPromise = fetch(
      `https://intervals.icu/api/v1/athlete/${ATHLETE_ID}/wellness?oldest=${oldestPastStr}&newest=${todayStr}`,
      { headers: { Authorization: AUTH_HEADER } }
    ).then((r) => (r.ok ? r.json() : []));

    // 2. Fetch Activities (Past 210 days to support 6-month dynamic rolling history)
    const activitiesPromise = fetch(
      `https://intervals.icu/api/v1/athlete/${ATHLETE_ID}/activities?oldest=${oldestActivitiesStr}&newest=${todayStr}`,
      { headers: { Authorization: AUTH_HEADER } }
    ).then((r) => (r.ok ? r.json() : []));

    // 3. Fetch Scheduled Events/Workouts (Current week + Next week)
    const eventsPromise = fetch(
      `https://intervals.icu/api/v1/athlete/${ATHLETE_ID}/events?oldest=${curMonStr}&newest=${nextSunStr}`,
      { headers: { Authorization: AUTH_HEADER } }
    ).then((r) => (r.ok ? r.json() : []));

    const [wellnessData, activitiesData, rawEventsData] = await Promise.all([
      wellnessPromise,
      activitiesPromise,
      eventsPromise,
    ]);

    // Merge live Intervals.icu events with December 2026 fallback (for dates not yet uploaded)
    const liveEvents = Array.isArray(rawEventsData) ? rawEventsData : [];
    const liveEventDates = new Set(
      liveEvents
        .filter((e) => e.start_date_local && (!e.category || e.category === "WORKOUT"))
        .map((e) => e.start_date_local.split("T")[0])
    );
    const fallbackEvents = DECEMBER_2026_FALLBACK.filter((fb) => {
      const d = fb.start_date_local.split("T")[0];
      return d >= curMonStr && d <= nextSunStr && !liveEventDates.has(d);
    });
    const eventsData = [...liveEvents, ...fallbackEvents];

    // Parse latest wellness entry
    const wellnessArr = Array.isArray(wellnessData) ? wellnessData : [];
    const latestWellness = wellnessArr.length > 0 ? wellnessArr[wellnessArr.length - 1] : {};

    // Find latest valid restingHR (avoid fallback when today hasn't synced yet)
    const validHRRows = wellnessArr.filter((w) => w.restingHR != null && w.restingHR > 0);
    const latestHRRow = validHRRows.length > 0 ? validHRRows[validHRRows.length - 1] : null;
    const restingHR = latestHRRow ? latestHRRow.restingHR : 50;

    const recent7HR = validHRRows.slice(-7);
    const restingHRAvg = recent7HR.length > 0
      ? Math.round(recent7HR.reduce((s, w) => s + w.restingHR, 0) / recent7HR.length)
      : restingHR;

    let restingHRRef = "";
    if (latestHRRow && latestHRRow.id && latestHRRow.id !== todayStr) {
      const p = latestHRRow.id.split("-");
      restingHRRef = ` • ref. ${p[2]}/${p[1]}`;
    }
    const hrDiff = restingHR - restingHRAvg;
    const restingHROk = hrDiff < 5;
    const restingHRSub = latestHRRow
      ? (restingHROk
          ? `✓ Estável (média ${restingHRAvg} bpm)${restingHRRef}`
          : `⚠ +${hrDiff} bpm vs média (${restingHRAvg})${restingHRRef}`)
      : "Sem leitura recente do Garmin";

    const ctl = Math.round((latestWellness.ctl || 0) * 10) / 10;
    const atl = Math.round((latestWellness.atl || 0) * 10) / 10;
    const tsb = Math.round(((latestWellness.tsb != null ? latestWellness.tsb : (ctl - atl))) * 10) / 10;

    // Determine readiness form status
    let formStatus = "Ótimo";
    let formBadge = "good";
    let formNote = "Pronto para treinos intensos";
    if (tsb < -20) {
      formStatus = "Sobrecarga Alta";
      formBadge = "alert";
      formNote = "Cuidado com risco de fadiga excessiva";
    } else if (tsb < -10) {
      formStatus = "Zona de Treino";
      formBadge = "good";
      formNote = "Estímulo ideal de sobrecarga";
    } else if (tsb >= -10 && tsb <= 5) {
      formStatus = "Neutro / Equilibrado";
      formBadge = "good";
      formNote = "Boa recuperação e adaptação";
    } else if (tsb > 5) {
      formStatus = "Muito Descansado";
      formBadge = "fresh";
      formNote = "Polimento / Recuperação completa";
    }

    // Determine today's workout
    const todayEvents = Array.isArray(eventsData) 
      ? eventsData.filter((e) => e.start_date_local && e.start_date_local.startsWith(todayStr))
      : [];
    
    let todayWorkout = {
      name: "Descanso Ativo ou Regenerativo",
      description: "Sem treinos de alta intensidade agendados para hoje na planilha.",
      warmup: null,
      distance: "-",
      duration: "-"
    };

    if (todayEvents.length > 0) {
      const ev = todayEvents[0];
      let warmupText = null;

      if (ev.workout_doc && Array.isArray(ev.workout_doc.steps)) {
        const wStep = ev.workout_doc.steps.find(s => s.warmup || (s.text && s.text.toLowerCase().includes("aquec")));
        if (wStep) {
          const wDist = wStep.distance ? (wStep.distance >= 1000 ? (wStep.distance / 1000).toFixed(0) + "km" : wStep.distance + "m") : null;
          const wDur = wStep.duration ? Math.round(wStep.duration / 60) + " min" : null;
          warmupText = `Aquecimento: ${wDist || wDur || "Incluso"}`;
        }
      }

      if (!warmupText && ev.description) {
        const m = ev.description.match(/(?:-|\b)Aquecimento\s*([0-9.,]+\s*(?:km|k|m|min)?)/i);
        if (m) {
          warmupText = `Aquecimento: ${m[1]}`;
        }
      }

      todayWorkout = {
        name: ev.name || "Treino Agendado",
        description: ev.description ? ev.description.split("\n")[0] : "Consulte a planilha para detalhes.",
        warmup: warmupText,
        distance: ev.distance ? (ev.distance / 1000).toFixed(1) + " km" : "-",
        duration: ev.moving_time ? Math.round(ev.moving_time / 60) + " min" : "-"
      };
    }

    // --- CORRIDAS CONSOLIDADAS (HISTÓRICO + INTERVALS) ---
    const baseOctRuns = [
      { date: "2026-10-05", dist: 7.06, time: "42m17s", name: "Corrida noturna", avgHR: "-" },
      { date: "2026-10-08", dist: 7.51, time: "44m15s", name: "Corrida noturna", avgHR: "-" },
      { date: "2026-10-10", dist: 11.02, time: "1h01m", name: "Corrida matinal", avgHR: "-" },
      { date: "2026-10-13", dist: 1.30, time: "07m59s", name: "Corrida noturna", avgHR: "-" },
      { date: "2026-10-17", dist: 14.00, time: "2h14m", name: "Desafio 28 Praias 14K", avgHR: "-" },
      { date: "2026-10-19", dist: 6.34, time: "44m42s", name: "Corrida noturna", avgHR: "-" },
      { date: "2026-10-24", dist: 12.00, time: "1h11m", name: "Corrida matinal", avgHR: "-" },
      { date: "2026-10-26", dist: 7.32, time: "43m39s", name: "Corrida noturna", avgHR: "-" },
      { date: "2026-10-29", dist: 3.05, time: "19m09s", name: "Corrida noturna", avgHR: "-" },
      { date: "2026-10-31", dist: 15.01, time: "1h26m", name: "Longo", avgHR: "-" },
    ];

    const dynamicRuns = (Array.isArray(activitiesData) ? activitiesData : [])
      .filter((a) => a.type === "Run" || a.type === "VirtualRun" || a.type === "Corrida")
      .map((a) => {
        const paceSecs = a.distance > 0 && a.moving_time > 0 ? (a.moving_time / (a.distance / 1000)) : 0;
        const pMin = Math.floor(paceSecs / 60);
        const pSec = Math.floor(paceSecs % 60);
        const paceFormatted = paceSecs > 0 ? `${pMin}'${pSec.toString().padStart(2, "0")}"/km` : "-";
        const dateStr = (a.start_date_local || a.start_date).split("T")[0];

        return {
          id: a.id,
          date: dateStr,
          name: a.name || "Corrida",
          dist: a.distance ? a.distance / 1000 : 0,
          time: a.moving_time ? formatDuration(a.moving_time) : "-",
          pace: paceFormatted,
          avgHR: a.average_heartrate ? Math.round(a.average_heartrate) + " bpm" : "-"
        };
      });

    const allRecentRuns = [...baseOctRuns];
    dynamicRuns.forEach(dr => {
      const exists = allRecentRuns.some(ar => ar.date === dr.date && Math.abs(ar.dist - dr.dist) < 0.1);
      if (!exists) {
        allRecentRuns.push(dr);
      }
    });

    function formatDuration(sec) {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = Math.floor(sec % 60);
      if (h > 0) return `${h}h${m.toString().padStart(2, "0")}m`;
      return `${m}m${s.toString().padStart(2, "0")}s`;
    }

    // --- FILTRAGEM: ATIVIDADES DA SEMANA PASSADA E DA SEMANA ATUAL ---
    const toDisplayDate = iso => {
      const p = iso.split("-");
      return `${p[2]}/${p[1]}`;
    };
    const activitiesSubtitle = `Semana Passada (${toDisplayDate(lastMonStr)} a ${toDisplayDate(lastSunStr)}) & Semana Atual (${toDisplayDate(curMonStr)} a ${toDisplayDate(curSunStr)})`;

    const recentActivities = allRecentRuns
      .filter(r => r.date >= lastMonStr && r.date <= curSunStr)
      .sort((a,b) => b.date.localeCompare(a.date))
      .map(r => {
        const parts = r.date.split("-");
        const isCurrentWeek = r.date >= curMonStr;
        return {
          date: `${parts[2]}/${parts[1]}`,
          name: r.name,
          distance: r.dist.toFixed(2) + " km",
          duration: r.time,
          avgHR: r.avgHR || "-",
          weekGroup: isCurrentWeek ? "Semana Atual" : "Semana Passada"
        };
      });

    const curYearNum = parseInt(yBr, 10);
    const curMonthNum = parseInt(mBr, 10);
    const prevMonthNum = curMonthNum === 1 ? 12 : curMonthNum - 1;
    const prevYearNum = curMonthNum === 1 ? curYearNum - 1 : curYearNum;

    const volumeStats = {
      previousMonth: calculateSegDomWeeks(prevYearNum, prevMonthNum, allRecentRuns),
      currentMonth: calculateSegDomWeeks(curYearNum, curMonthNum, allRecentRuns)
    };

    // --- HISTÓRICO DE CARGAS DE TREINO (ÚLTIMOS 6 MESES FECHADOS DINÂMICOS) ---
    const HISTORICAL_MONTH_TOTALS = {
      "2026-05": { rawKm: 94.9, count: 19 },
      "2026-06": { rawKm: 98.8, count: 18 },
      "2026-07": { rawKm: 97.3, count: 22 },
      "2026-08": { rawKm: 87.6, count: 16 },
      "2026-09": { rawKm: 124.1, count: 16 },
      "2026-10": { rawKm: 84.6, count: 10 }
    };
    const SHORT_MONTHS = ["", "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const sixMonthsHistory = [];
    for (let offset = 6; offset >= 1; offset--) {
      let m = curMonthNum - offset;
      let y = curYearNum;
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      const key = `${y}-${m.toString().padStart(2, "0")}`;
      const label = `${SHORT_MONTHS[m]}/${y.toString().slice(-2)}`;
      if (HISTORICAL_MONTH_TOTALS[key]) {
        const h = HISTORICAL_MONTH_TOTALS[key];
        sixMonthsHistory.push({ month: label, km: h.rawKm.toFixed(1) + " km", rawKm: h.rawKm, count: h.count });
      } else {
        const calc = calculateSegDomWeeks(y, m, allRecentRuns);
        const rawKm = Math.round(calc.weeks.reduce((s, w) => s + w.rawKm, 0) * 10) / 10;
        const count = calc.weeks.reduce((s, w) => s + w.count, 0);
        sixMonthsHistory.push({ month: label, km: rawKm.toFixed(1) + " km", rawKm, count });
      }
    }

    // --- RECORDES PESSOAIS: RUA (GPS) vs ESTEIRA UNIFICADOS POR DISTÂNCIA ---
    const personalRecords = [
      {
        dist: "Melhor 1 km",
        primary: { type: "Rua (GPS)", time: "4'40\"", pace: "4'40\" /km", date: "08/11/2026" },
        secondary: { type: "Esteira", time: "4'32\"", pace: "4'32\" /km", date: "10/08/2026", hasData: true }
      },
      {
        dist: "Melhor 5 km",
        primary: { type: "Rua (GPS)", time: "25:21", pace: "5'04\" /km", date: "08/11/2026" },
        secondary: { type: "Esteira", time: "26:15", pace: "5'15\" /km", date: "08/10/2026", hasData: true }
      },
      {
        dist: "Melhor 10 km",
        primary: { type: "Rua (GPS)", time: "55:29", pace: "5'33\" /km", date: "19/09/2026" },
        secondary: { type: "Esteira", time: "56:53", pace: "5'41\" /km", date: "05/09/2026", hasData: true }
      },
      {
        dist: "Melhor 15 km",
        primary: { type: "Rua (GPS)", time: "1:25:24", pace: "5'42\" /km", date: "21/11/2026" },
        secondary: { type: "Esteira", time: "Sem registro", pace: "-", date: "-", hasData: false }
      },
      {
        dist: "Meia Maratona",
        isTarget: true,
        title: "Prova-Alvo",
        targetMeta: "Meta: Sub 2h00",
        targetPace: "Ritmo: (< 5'41\")",
        date: "04/04/2027 • SP"
      }
    ];

    // --- CONTAGEM REGRESSIVA DE PROVAS-ALVO ---
    const TARGET_RACES = [
      { dateISO: "2026-12-06", dateBR: "06/12/2026", name: "Prova 7 km", distanceKm: 7, goal: "Pace alvo ~5'00\"–5'05\"/km", badge: "Ciclo Dezembro", shoe: "Corre 3 Grafeno" },
      { dateISO: "2026-12-31", dateBR: "31/12/2026", name: "Prova 10 km", distanceKm: 10, goal: "Sub 53min • Fechamento 2026", badge: "Meta 10K", shoe: "Corre 3 Grafeno" },
      { dateISO: "2027-04-04", dateBR: "04/04/2027", name: "Meia Maratona de SP (21,1 km)", distanceKm: 21.1, goal: "Meta: Sub 2h00 (< 5'41\"/km)", badge: "Prova-Alvo A", shoe: "Megablast" },
      { dateISO: "2027-04-24", dateBR: "24/04/2027", name: "Desafio 28 Praias (28 km)", distanceKm: 28, goal: "Completar forte e íntegro", badge: "Trail 28K", shoe: "Trabuco 14" }
    ];
    const todayNoonMs = Date.parse(`${todayStr}T12:00:00Z`);
    const raceCountdowns = TARGET_RACES
      .map((r) => {
        const daysLeft = Math.round((Date.parse(`${r.dateISO}T12:00:00Z`) - todayNoonMs) / 86400000);
        return {
          ...r,
          daysLeft,
          weeksLeft: +(daysLeft / 7).toFixed(1),
          isToday: daysLeft === 0,
          isTomorrow: daysLeft === 1
        };
      })
      .filter((r) => r.daysLeft >= 0);

    // --- MOTOR DE PROTOCOLO DO DIA (TREINO + NUTRIÇÃO + GÉIS) ---
    const tomorrowObj = new Date(todayDateObj.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowStr = toISODate(tomorrowObj);
    const tomorrowEvent = Array.isArray(eventsData)
      ? eventsData.find(e => e.start_date_local && e.start_date_local.startsWith(tomorrowStr))
      : null;
    const tomorrowDistKm = tomorrowEvent && tomorrowEvent.distance ? +(tomorrowEvent.distance / 1000).toFixed(1) : null;
    const todayDistKm = todayWorkout.distance && todayWorkout.distance !== "-"
      ? parseFloat(todayWorkout.distance.replace(" km", ""))
      : 0;

    const isQualityRun = /interval|tiro|fartlek|ritmo|teste|pirâmide|100m/i.test(todayWorkout.name || "");
    const hasPeakLongRun = (Array.isArray(eventsData) ? eventsData : []).some((e) => {
      const d = e.start_date_local ? e.start_date_local.split("T")[0] : "";
      if (d < curMonStr || d > curSunStr) return false;
      const distKm = e.distance ? e.distance / 1000 : 0;
      return distKm >= 17 || /17\s*km|18\s*km|19\s*km|20\s*km|21\s*km|28\s*km/i.test(e.name || "");
    });
    const peakWeekAlert = hasPeakLongRun
      ? "Semana de pico (Longão ≥ 17 km): se sentir fadiga ou queda de rendimento, reforce +30g de carbo (café: cuscuz 50g ➡️ 60g • almoço: arroz 200g ➡️ 230g)."
      : null;

    const todayRaceInfo = raceCountdowns.find((r) => r.isToday)
      || (/prova/i.test(todayWorkout.name || "") ? { name: todayWorkout.name, distanceKm: todayDistKm || 10, shoe: /trail|28\s*praias|trilha/i.test(todayWorkout.name || "") ? "Trabuco 14" : (todayDistKm > 10 ? "Megablast" : "Corre 3 Grafeno") } : null);
    const tomorrowRaceInfo = raceCountdowns.find((r) => r.isTomorrow)
      || (tomorrowEvent && /prova/i.test(tomorrowEvent.name || "") ? { name: tomorrowEvent.name, distanceKm: tomorrowDistKm || 10 } : null);

    function makeDoubleDayProtocol(specificWorkoutName, specificDistKm, specificQuality) {
      const intraRunItem = "1x Bananinha Tradicional c/ açúcar (30g • 23g carbo / 94 kcal) + 350ml água";
      const alerts = [
        `Musculação (17h30–19h15) ➡️ Esteira (${specificWorkoutName}): coma a Bananinha Tradicional (c/ açúcar) às 19h00–19h05 (10–15 min antes da esteira) para absorção rápida sem pico precoce.`,
        "Use inclinação 0,5% a 1,0% na esteira para proteger tíbia (canelite) e joelho (condromalácia).",
        "Géis Z2+ e VO2 ficam reservados para os Longões de Sábado (economia + proteção do sono)."
      ];
      if (peakWeekAlert) alerts.push(peakWeekAlert);
      return {
        key: "double",
        dayLabel: "Dia de Treino Duplo (Musculação + Esteira)",
        badge: specificQuality ? "Treino de Qualidade" : "Rodagem Aeróbica",
        targets: {
          kcal: "~2.380 kcal",
          carbs: "~270 g",
          protein: "~160 g",
          water: "3,5 L"
        },
        alerts,
        meals: [
          { time: "07h30", title: "Café da Manhã", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (ou ~65g pão de sal / 1 pão 50g + 1/2 pct Magic Toast) • muçarela + ricota • 80g mamão + 120g melão + fibras + 30g iogurte • 6g creatina + UC2", highlight: true },
          { time: "12h30", title: "Almoço", detail: "140g frango • 200g arroz • 50g feijão • Ômega 3 + Betaína/Pepsina + D3/K2", highlight: true },
          { time: "16h45", title: "Pré-Musculação", detail: "Base fixa: 300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • Évora PW + 1 complemento abaixo", highlight: true },
          { time: "19h00", title: "Intra-Sessão (10–15 min antes da esteira)", detail: intraRunItem, highlight: true },
          {
            time: "20h45",
            title: "Jantar + Sobremesa",
            detail: "120g coxão mole • 150–180g carbo leve • salada + refri zero • 80g iogurte + 30g Whey • chá",
            note: "Quer 1 pct Magic Toast à noite c/ Whey? Reduza o cuscuz da manhã de 50g ➡️ 30g (seco) ou troque por 1 pão de sal (50g).",
            highlight: true
          }
        ],
        gels: [
          { moment: "19h00–19h05 (10–15 min antes da esteira)", item: "Bananinha Tradicional c/ açúcar (30g)", note: "23g carbo rápido (19g açúcares • 94 kcal • 167mg potássio) • fixa Seg/Ter/Qui (géis ficam para Sábado)" }
        ],
        alternatives: [
          {
            title: "Carboidratos do Jantar (escolha 1 opção)",
            items: [
              "Arroz branco (150–170g cozido)",
              "Batata inglesa (220–250g)",
              "Mandioquinha / Baroa (180–200g)",
              "Batata-doce ou Mandioca (150–180g)",
              "Cuscuz (50g seco)",
              "Nhame ou Abóbora cabotiá (180g)"
            ]
          },
          {
            title: "Complemento Pré-Musculação (16h45 — mantém base fixa)",
            items: [
              "A: 1 pct inteiro Magic Toast (6 unid.) + 1 col. sopa (20g) Doce de Leite Zero Junco",
              "B: 1 pct inteiro Magic Toast (6 unid.) com 1 col. sobremesa (13g) geleia caseira",
              "C: 1 col. sopa (20g) Doce de Leite Zero + 1 Bananinha Tradicional c/ açúcar (30g)",
              "D: 1 Paçoquita (15g) + 1 col. sopa (20g) Doce de Leite Zero (ou pura c/ a banana)"
            ]
          },
          {
            title: "Intra-Sessão Fixo (19h00–19h05)",
            items: [
              "Intra fixo (Seg/Ter/Qui): 1x Bananinha Tradicional c/ açúcar (30g • 10–15 min antes da esteira)"
            ]
          },
          {
            title: "Se pesou no FDS (Ajuste Seg/Ter — sem cortar pré-treino)",
            items: [
              "Café: cuscuz 50g ➡️ 35g (seco) • Almoço: arroz 200g ➡️ 150g",
              "Jantar: carbo 150–180g ➡️ 100–120g • Água: 3,5L",
              "Mantenha 100% intactos: proteína, pré (16h45) e intra (19h00)"
            ]
          }
        ]
      };
    }

    function makeWednesdayProtocol() {
      return {
        key: "wednesday",
        dayLabel: "Quarta-feira • Força de Pernas (Sem Corrida)",
        badge: "Proteção Patelar & Recuperação",
        targets: {
          kcal: "~2.115 kcal",
          carbs: "~207 g",
          protein: "~160 g",
          water: "3,0 L"
        },
        alerts: [
          "Treino de pernas mantendo 2–3 repetições na reserva (evite falha para não travar a corrida de quinta).",
          "Foco preventivo na condromalácia: priorize glúteo médio/máximo e isometria sem dor patelar.",
          "Sem esteira hoje: reduza o arroz do almoço (170g) e o carbo do jantar (130g) mantendo a proteína alta."
        ],
        meals: [
          { time: "07h30", title: "Café da Manhã", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (ou ~65g pão de sal / 1 pão 50g + 1/2 pct Magic Toast) • muçarela + ricota • 80g mamão + 120g melão + fibras + 30g iogurte • 6g creatina + UC2", highlight: false },
          { time: "12h30", title: "Almoço", detail: "140g frango • 170g arroz • 50g feijão • Ômega 3 + Betaína/Pepsina + D3/K2", highlight: true },
          { time: "16h45", title: "Pré-Treino Pernas", detail: "Base fixa: 300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • Évora PW + 1 complemento abaixo", highlight: false },
          {
            time: "20h30",
            title: "Jantar + Sobremesa",
            detail: "120g coxão mole • 130g carbo leve • salada + refri zero • 80g iogurte + 30g Whey • chá",
            note: "Quer 1 pct Magic Toast à noite c/ Whey? Reduza o cuscuz da manhã de 50g ➡️ 30g (seco) ou troque por 1 pão de sal (50g).",
            highlight: true
          }
        ],
        gels: [],
        alternatives: [
          {
            title: "Carboidratos do Jantar (130g–160g, escolha 1)",
            items: [
              "Arroz branco (130g cozido)",
              "Batata inglesa (180–200g)",
              "Mandioquinha ou Nhame (150g)",
              "Cuscuz (40g seco)"
            ]
          },
          {
            title: "Complemento Pré-Treino Pernas (16h45 — mantém base fixa)",
            items: [
              "A: 1 pct inteiro Magic Toast (6 unid.) + 1 col. sopa (20g) Doce de Leite Zero Junco",
              "B: 1 pct inteiro Magic Toast (6 unid.) com 1 col. sobremesa (13g) geleia caseira",
              "C: 1 Bananinha Tradicional c/ açúcar (30g • 23g carbo / 94 kcal)",
              "D: 1 Paçoquita (15g) (pura c/ a banana ou + 1 col. sopa / 20g Doce de Leite Zero)"
            ]
          }
        ]
      };
    }

    function makeFridayProtocol() {
      const satInfo = tomorrowRaceInfo
        ? `Domingo tem ${tomorrowRaceInfo.name}: sexta já entra no ajuste progressivo de glicogênio.`
        : tomorrowEvent
        ? `Amanhã: ${tomorrowEvent.name}${tomorrowDistKm ? ` (${tomorrowDistKm} km)` : ""}.`
        : "Amanhã é dia de Longão na rua (08h30–09h00).";
      const alerts = [
        `${satInfo} O objetivo hoje é encher o tanque de glicogênio sem desconforto gástrico.`,
        "Jantar livre estratégico: 4 esfihas abertas (carne/frango) ou 100g macarrão (cru) com atum e molho.",
        "Sobremesa: mantenha 80g iogurte + 30g Whey (sem Magic Toast à noite)."
      ];
      if (peakWeekAlert) alerts.push(peakWeekAlert.replace("arroz 200g ➡️ 230g", "arroz 170g ➡️ 200g"));
      return {
        key: "friday",
        dayLabel: "Sexta-feira • Descanso de Corrida + Pré-Longão",
        badge: "Carb-Loading Leve",
        targets: {
          kcal: "~2.315 kcal",
          carbs: "~262 g+",
          protein: "~160 g",
          water: "3,0 L"
        },
        alerts,
        meals: [
          { time: "07h30", title: "Café da Manhã", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (ou ~65g pão de sal / 1 pão 50g + 1/2 pct Magic Toast) • muçarela + ricota • 80g mamão + 120g melão + fibras + 30g iogurte • 6g creatina + UC2", highlight: false },
          { time: "12h30", title: "Almoço", detail: "140g frango • 170g arroz • 50g feijão • Ômega 3 + Betaína/Pepsina + D3/K2", highlight: false },
          { time: "16h45", title: "Lanche da Tarde", detail: "Base fixa: 300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela + 1 complemento abaixo", highlight: false },
          { time: "20h30", title: "Jantar Pré-Longão + Sobremesa", detail: "4 esfihas abertas (carne/frango) OU 100g macarrão (cru) com 1 lata de atum e molho • refri zero • 80g iogurte + 30g Whey • chá", highlight: true }
        ],
        gels: [],
        alternatives: [
          {
            title: "Complemento Lanche da Tarde (16h45 — mantém base fixa)",
            items: [
              "A: 1 pct inteiro Magic Toast (6 unid.) + 1 col. sopa (20g) Doce de Leite Zero Junco",
              "B: 1 pct inteiro Magic Toast (6 unid.) com 1 col. sobremesa (13g) geleia caseira",
              "C: 1 col. sopa (20g) Doce de Leite Zero + 1 Bananinha Tradicional c/ açúcar (30g)",
              "D: 1 Paçoquita (15g) + 1 col. sopa (20g) Doce de Leite Zero (ou pura c/ a banana)"
            ]
          },
          {
            title: "Opções de Jantar Carb-Loading (Sexta)",
            items: [
              "4 esfihas abertas (carne e frango)",
              "100g macarrão (cru) com 1 lata de atum e molho (120g cru se longão ≥ 18 km)",
              "Ou prato reforçado: 220g arroz + 140g frango"
            ]
          }
        ]
      };
    }

    function makeSaturdayProtocol(distKm) {
      const d = distKm && distKm > 0 ? distKm : 16;
      const isLongPlus = d >= 15;
      const isHalfOrMore = d >= 18;
      const gelSteps = isHalfOrMore
        ? [
            { moment: "35 min de corrida", item: "1x VO2 C30 Banana", note: "31g carbo • 0mg cafeína" },
            { moment: "1h05–1h10 de corrida", item: "1x Z2+ Energy Lime", note: "25g carbo • 200mg sódio • 100mg cafeína" },
            { moment: "1h40 (últimos km)", item: "1x Z2+ Iced Coffee", note: "25g carbo • 200mg sódio • 150mg cafeína" }
          ]
        : isLongPlus
        ? [
            { moment: "35–40 min de corrida", item: "1x VO2 C30 Banana", note: "31g carbo • 0mg cafeína" },
            { moment: "1h05–1h10 de corrida", item: "1x Z2+ Energy Lime", note: "25g carbo • 200mg sódio • 100mg cafeína" }
          ]
        : [
            { moment: "40 min (se precisar)", item: "1x VO2 C30 Banana ou Bananinha Tradicional c/ açúcar", note: "23–31g carbo rápido • opcional abaixo de 14 km" }
          ];

      return {
        key: "saturday",
        dayLabel: `Sábado • Longão na Rua (${d.toFixed(1)} km)`,
        badge: isLongPlus ? "Longão + Protocolo de Géis" : "Rodagem na Rua",
        targets: {
          kcal: "Livre Controlado",
          carbs: "~75–80g pré",
          protein: "~150 g",
          water: "500–650 ml/h"
        },
        alerts: [
          "07h00 em ponto: tome 5g a 10g de pó de beterraba junto com o café (pico de vasodilatação às 08h30–09h00).",
          isLongPlus
            ? "Treino ≥ 15 km: mantenha apenas 1 pct Magic Toast e reforce com +1 col. sopa (20g) de geleia ou +1 col. sobremesa (14g) de mel."
            : "Tome 2 a 3 goles de água após cada gel para acelerar a absorção.",
          "Pós-treino e resto do fim de semana livres com bom senso: mantenha proteína e não exagere nas gorduras."
        ],
        meals: [
          { time: "07h00", title: "Café Pré-Longão (90–120 min antes)", detail: `200ml café • 100g banana prata + ${isLongPlus ? "1 col. sopa (21g)" : "1 col. sobremesa (14g)"} de mel • 1 Paçoquita • 1 pct Magic Toast com ${isLongPlus ? "1 col. sopa cheia (20g) + 1 col. chá (7g)" : "1 col. sopa (20g)"} de geleia caseira • 5–10g pó de beterraba • 6g creatina + UC2`, highlight: true },
          { time: "08h30–09h00", title: "Durante o Longão (Intra)", detail: isLongPlus ? "Géis nos horários abaixo + 500ml de água ao longo do percurso" : "350 a 500ml de água em pequenos goles", highlight: true },
          { time: "Pós-Treino", title: "Almoço & Fim de Semana", detail: "Livre controlado: priorize boa fonte de proteína + carboidrato para recuperar o longão", highlight: false }
        ],
        gels: gelSteps,
        alternatives: [
          {
            title: "Reforço Pré-Longão (07h00, sem precisar de 2 pcts Magic Toast)",
            items: [
              "1 col. sopa (20g) geleia caseira = substitui 1 pct inteiro de Magic Toast",
              "1 col. sopa (21g) mel = ~17g carbo (ou 1 col. sobremesa / 14g = ~11g carbo)",
              "2 col. sopa (40g) Doce de Leite Zero Junco = alternativa ao mel/geleia",
              "Ou +1 Bananinha Tradicional c/ açúcar (30g • 23g carbo)"
            ]
          },
          {
            title: "Ordem dos Géis no Longão",
            items: [
              "1º Gel (~35–40 min): VO2 C30 Banana (0mg cafeína)",
              "2º Gel (~1h05–1h10): Z2+ Energy Lime (100mg caf + 200mg Na)",
              "3º Gel (~1h40, se ≥18 km): Z2+ Iced Coffee (150mg caf + 200mg Na)"
            ]
          },
          {
            title: "Se for pesar na comida no FDS",
            items: [
              "Melhor janela: almoço de Sábado pós-longão (músculos absorvem melhor)",
              "Vai jantar pesado? Faça o almoço limpo (só proteína magra + salada)",
              "Se exagerar: ajuste Seg/Ter reduzindo só cuscuz (35g), arroz (150g) e carbo do jantar (110g)"
            ]
          }
        ]
      };
    }

    function makeSundayProtocol() {
      return {
        key: "sunday",
        dayLabel: "Domingo • Descanso Total & Recuperação",
        badge: "Regeneração",
        targets: {
          kcal: "Livre Controlado",
          carbs: "Moderado",
          protein: "~150 g",
          water: "3,0 L"
        },
        alerts: [
          "Dia de descanso completo para absorver o volume do longão de sábado.",
          "Refeições livres com bom senso: mantenha boa ingestão de proteína e 3L de água.",
          "À noite, evite exageros pesados para acordar leve na segunda-feira."
        ],
        meals: [
          { time: "Manhã", title: "Café da Manhã", detail: "Livre controlado • manter 6g creatina + UC2 + shot matinal se desejar", highlight: false },
          { time: "Almoço / Jantar", title: "Refeições do Dia", detail: "Livres com bom senso (bater proteína e evitar excessos calóricos)", highlight: false }
        ],
        gels: [],
        alternatives: [
          {
            title: "Se for pesar na comida hoje (Domingo)",
            items: [
              "Vai jantar pesado? Almoce limpo (proteína magra + salada, sem carbo/gordura extra)",
              "Beba 3,5L de água + caminhada leve (30–40 min) se almoçar pesado",
              "Se exagerar: ajuste Seg/Ter reduzindo só cuscuz (35g), arroz (150g) e carbo do jantar (110g)"
            ]
          }
        ]
      };
    }

    function makeRaceEveProtocol(raceInfo) {
      const rName = raceInfo ? raceInfo.name : "Prova";
      return {
        key: "race_eve",
        dayLabel: `Sábado • Véspera de Prova (${rName})`,
        badge: "Carb-Loading & Descanso",
        targets: {
          kcal: "~2.350 kcal",
          carbs: "~280 g",
          protein: "~150 g",
          water: "3,5 L"
        },
        alerts: [
          `Sem corrida intensa hoje: deixe as pernas 100% frescas para ${rName} amanhã.`,
          "Priorize carboidratos de fácil digestão (arroz/macarrão) e evite frituras, gorduras pesadas e excesso de fibras à noite.",
          "Separe o kit completo antes de dormir: tênis da prova, número de peito, relógio carregado e gel (se prova > 10 km)."
        ],
        meals: [
          { time: "Manhã", title: "Café da Manhã", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (ou ~65g pão de sal) • frutas • 6g creatina + UC2", highlight: false },
          { time: "12h30", title: "Almoço Pré-Prova", detail: "140g frango • 200g arroz • 50g feijão • Ômega 3 + D3/K2 (proteína fixa e digestão leve)", highlight: true },
          { time: "16h30", title: "Lanche da Tarde", detail: "300ml leite/café • 100g banana prata c/ canela • 1 pct Magic Toast + 20g geleia caseira ou Doce de Leite Zero", highlight: false },
          { time: "20h00", title: "Jantar Carb-Loading + Sobremesa", detail: "100–120g macarrão (cru) com atum/frango e molho leve OU 220g arroz + 120g carne magra • 80g iogurte + 30g Whey • dormir cedo", highlight: true }
        ],
        gels: [],
        alternatives: [
          {
            title: "Checklist da Véspera",
            items: [
              "Hidratação fracionada ao longo do dia (3,5L água)",
              "Conferir carga do Garmin e configurar alerta de ritmo alvo",
              "Zero bebidas alcoólicas e evitar alimentos desconhecidos"
            ]
          }
        ]
      };
    }

    function makeRaceDayProtocol(raceName, raceDistKm, raceShoe) {
      const isOver10k = (raceDistKm || 0) > 10;
      const raceGels = isOver10k
        ? [
            { moment: "35 min de prova", item: "1x VO2 C30 Banana", note: "31g carbo • 0mg cafeína" },
            { moment: "1h05 de prova", item: "1x Z2+ Energy Lime", note: "25g carbo • 200mg sódio • 100mg cafeína" }
          ]
        : [
            { moment: "10–15 min antes da largada (opcional)", item: "1x Bananinha Tradicional c/ açúcar (30g) ou 1/2 VO2 C30", note: "23g carbo rápido • energia imediata + água na largada" }
          ];
      return {
        key: "race_day",
        dayLabel: `Dia de Prova • ${raceName}${raceDistKm ? ` (${raceDistKm} km)` : ""}`,
        badge: raceShoe ? `Prova • ${raceShoe}` : "Modo Competição",
        targets: {
          kcal: "Foco Performance",
          carbs: "~70–90g pré",
          protein: "~150 g",
          water: "Hidratação Pós"
        },
        alerts: [
          `Dia de ${raceName}! Tome café 75–90 min antes da largada apenas com alimentos já testados nos longões.`,
          "Pó de beterraba (5–10g) junto do café ~90 min antes ajuda na vasodilatação e percepção de esforço.",
          isOver10k
            ? "Leve os géis no bolso/cinto e tome 2–3 goles de água nos postos após cada gel."
            : "Em provas até 10 km, largue controlado no 1º km para evitar quebra no terço final."
        ],
        meals: [
          { time: "90 min antes", title: "Café Pré-Prova", detail: "200ml café • 100g banana prata + 1 col. sopa (21g) mel • 1 pct Magic Toast + 1 col. sopa (20g) geleia caseira • 1 Paçoquita • 5–10g pó de beterraba • 6g creatina + UC2", highlight: true },
          { time: "Durante a Prova", title: "Estratégia Intra-Prova", detail: isOver10k ? "Protocolo de géis + água nos postos de hidratação" : "Pequenos goles de água nos postos; ritmo progressivo", highlight: true },
          { time: "Pós-Prova", title: "Almoço de Recuperação", detail: "Livre comemorativo com boa proteína + carboidrato para repor glicogênio e sódio", highlight: false }
        ],
        gels: raceGels,
        alternatives: [
          {
            title: "Protocolo Pós-Prova",
            items: [
              "Reponha 500–800ml de água/isotônico nas primeiras 2h após cruzar a linha",
              "Almoço livre merecido priorizando carne/frango + carboidratos",
              "Caminhada leve à tarde acelera a remoção de lactato"
            ]
          }
        ]
      };
    }

    let todayProtocol;
    if (todayRaceInfo) {
      const rShoe = (todayWorkout.recommendedShoe && todayWorkout.recommendedShoe.shoe) || todayRaceInfo.shoe;
      todayProtocol = makeRaceDayProtocol(todayRaceInfo.name, todayRaceInfo.distanceKm, rShoe);
    } else if (dayOfWeek === 6 && todayEvents.length === 0 && tomorrowRaceInfo) {
      todayProtocol = makeRaceEveProtocol(tomorrowRaceInfo);
    } else if (dayOfWeek === 6) {
      todayProtocol = makeSaturdayProtocol(todayDistKm);
    } else if (dayOfWeek === 5) {
      todayProtocol = makeFridayProtocol();
    } else if (dayOfWeek === 3) {
      todayProtocol = makeWednesdayProtocol();
    } else if (dayOfWeek === 0) {
      todayProtocol = makeSundayProtocol();
    } else {
      todayProtocol = makeDoubleDayProtocol(todayWorkout.name, todayDistKm, isQualityRun);
    }

    const dailyProtocol = {
      today: todayProtocol,
      presets: {
        today: todayProtocol,
        double: makeDoubleDayProtocol(
          (dayOfWeek === 1 || dayOfWeek === 2 || dayOfWeek === 4) ? todayWorkout.name : "Treino de Esteira",
          todayDistKm || 6,
          dayOfWeek === 2 || dayOfWeek === 4 || isQualityRun
        ),
        wednesday: makeWednesdayProtocol(),
        friday: makeFridayProtocol(),
        saturday: makeSaturdayProtocol(dayOfWeek === 6 ? todayDistKm : (tomorrowDistKm || 16))
      }
    };

    // --- RODÍZIO SEMANAL DE TÊNIS (SEM REPETIÇÃO NA MESMA SEMANA) ---
    const useNextWeekForShoes = dayOfWeek === 0 && todayEvents.length === 0;
    const shoeWeekStart = useNextWeekForShoes ? nextMonStr : curMonStr;
    const shoeWeekEnd = useNextWeekForShoes ? nextSunStr : curSunStr;
    const shoeRotation = buildWeeklyShoeRotation(eventsData, shoeWeekStart, shoeWeekEnd, todayStr, useNextWeekForShoes);

    const todayShoeItem = todayEvents.length > 0
      ? shoeRotation.schedule.find((s) => s.dateISO === todayStr)
      : null;
    todayWorkout.recommendedShoe = todayShoeItem
      ? { shoe: todayShoeItem.shoe, reason: todayShoeItem.reason }
      : null;

    // AI Coach recommendation dynamic rule-engine
    let coachAdvice = "";
    if (todayRaceInfo) {
      coachAdvice = `Dia de **${todayRaceInfo.name}**! (TSB: ${tsb > 0 ? "+" : ""}${tsb}, FC Repouso: ${restingHR} bpm). Execute o café pré-prova 90 min antes, respeite o pace inicial planejado e confie no bloco construído.`;
    } else if (dayOfWeek === 6 && todayEvents.length === 0 && tomorrowRaceInfo) {
      coachAdvice = `Véspera de **${tomorrowRaceInfo.name}** (TSB: ${tsb > 0 ? "+" : ""}${tsb}, FC Repouso: ${restingHR} bpm). Sem corrida pesada hoje: capriche na hidratação, faça o carb-loading leve no jantar e durma cedo.`;
    } else if (tsb >= -10 && tsb <= 5) {
      coachAdvice = `Equilíbrio fisiológico estável hoje (TSB: ${tsb > 0 ? "+" : ""}${tsb}, FC Repouso: ${restingHR} bpm). ${dayOfWeek === 5 ? "Sem corrida hoje: foque no carb-loading leve do jantar para o longão de amanhã." : `Prontidão ótima para cumprir **${todayWorkout.name}**.`} ${todayWorkout.warmup ? `Inclua o **${todayWorkout.warmup}** antes da parte principal.` : ""}`;
    } else if (tsb < -15) {
      coachAdvice = `Atenção à fadiga aguda acumulada (TSB: ${tsb}). Segure o pace na zona confortável, garanta o intra-treino e capricho na hidratação (3,5L).`;
    } else {
      coachAdvice = `Sistema cardiovascular descansado (FC Repouso: ${restingHR} bpm). Excelente janela para manter consistência no treino e nos ajustes de carboidrato.`;
    }

    // Cache control for performance (5 min browser cache, 10 min edge cache)
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.setHeader("Content-Type", "application/json");

    return res.status(200).json({
      success: true,
      updatedAt: brTimeStr,
      date: now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" }),
      athlete: {
        name: "Victor Rafael",
        id: ATHLETE_ID
      },
      readiness: {
        restingHR,
        restingHRSub,
        restingHROk,
        ctl,
        atl,
        tsb,
        formStatus,
        formBadge,
        formNote
      },
      raceCountdowns,
      todayWorkout,
      shoeRotation,
      dailyProtocol,
      volumeStats,
      sixMonthsHistory,
      coachAdvice,
      personalRecords,
      activitiesSubtitle,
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
