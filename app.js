import { getNowBRT, formatDM, formatDMY, getWeekBoundsMonSun, addDaysISO } from "/lib/brtDate.js";
import { evaluateReadiness, normalizeAlcoholCategory, formatAlcoholLabel } from "/lib/readinessEngine.js";
import { computeShoeAccumulatedKm } from "/lib/runningEngine.js";
import { paginateActivities } from "/lib/planCalendar.js";
import { buildRaceWorkout, extractGridGeometryFromOperatorList, parsePdfTextItemsToPlan } from "/lib/pdfPlanParser.js";
import { bindChartTooltips, buildBarChartHTML, buildLineChartHTML } from "/lib/charts.js?v=2";

const KEYS = {
  apiCache: "bud_run_api_cache_v6",
  privacy: "bud_run_privacy_v1",
  pin: "bud_run_pin_v1",
  checkins: "bud_run_checkins_v1",
  shoeOverrides: "bud_run_shoe_overrides_v1"
};

function fmtDec(val, digits = 1) {
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(digits).replace(".", ",") : "-";
}

function formatZoneSpeedRange(z) {
  if (!z || !z.minPaceSec || !z.maxPaceSec) return "-";
  const lowKmh = (60 / (z.maxPaceSec / 60)).toFixed(1).replace(".", ",");
  const highKmh = (60 / (z.minPaceSec / 60)).toFixed(1).replace(".", ",");
  return `${lowKmh}–${highKmh} km/h`;
}

function getWorkoutPaceZoneAdvice(workoutName, zones = [], semaphore = "green") {
  const name = String(workoutName || "");
  if (!name || /descanso/i.test(name)) return null;
  const byZ = Object.fromEntries((zones || []).map((z) => [z.zone, z]));
  const z1 = byZ.Z1 || { zone: "Z1", paceRange: "6'25\"–7'00\" /km", minPaceSec: 385, maxPaceSec: 420, hrRange: "< 140 bpm" };
  const z2 = byZ.Z2 || { zone: "Z2", paceRange: "5'50\"–6'25\" /km", minPaceSec: 350, maxPaceSec: 384, hrRange: "140–149 bpm" };
  const z3 = byZ.Z3 || { zone: "Z3", paceRange: "5'36\"–5'50\" /km", minPaceSec: 336, maxPaceSec: 349, hrRange: "150–162 bpm" };
  const z4 = byZ.Z4 || { zone: "Z4", paceRange: "5'18\"–5'36\" /km", minPaceSec: 318, maxPaceSec: 335, hrRange: "163–176 bpm" };
  const z5 = byZ.Z5 || { zone: "Z5", paceRange: "4'40\"–5'17\" /km", minPaceSec: 280, maxPaceSec: 317, hrRange: "177–195 bpm" };

  const spd = (z) => formatZoneSpeedRange(z);

  if (/28\s*praias|trail/i.test(name)) {
    return `Z2–Z3 (${z2.hrRange} / ${z3.hrRange}) — controle por FC nas subidas`;
  }
  if (/meia|21/i.test(name)) {
    return `${z3.zone} Ritmo Meia (${z3.paceRange} • ${spd(z3)} • ${z3.hrRange})`;
  }
  if (/prova/i.test(name) && /10\s*k/i.test(name)) {
    return `${z4.zone} Meta 10K (${z4.paceRange} • ${spd(z4)} • ${z4.hrRange})`;
  }
  if (/tiro|rampa|pir[aâ]mide|fartlek|interval|100m|200m|400m|rec\s*\d/i.test(name)) {
    if (semaphore === "yellow" || semaphore === "red") {
      return `Segure hoje em ${z1.zone}–${z2.zone} (${z2.paceRange} • ${spd(z2)} • ${z2.hrRange})`;
    }
    return `Aquec. ${z2.zone} (${z2.paceRange} • ${spd(z2)}) • Tiros ${z4.zone}–${z5.zone} (${z5.paceRange} • ${spd(z5)} • ${z5.hrRange})`;
  }
  if (/progressivo|ritmo|tempo/i.test(name)) {
    return `${z2.zone}→${z4.zone} (${z2.paceRange} [${spd(z2)}] fechando em ${z4.paceRange} [${spd(z4)}])`;
  }
  if (/long[aã]o/i.test(name)) {
    return `${z2.zone} Aeróbico (${z2.paceRange} • ${spd(z2)} • ${z2.hrRange})`;
  }
  if (/regenerat|6k\s*leve|solto/i.test(name)) {
    return `${z1.zone} Regenerativo (${z1.paceRange} • ${spd(z1)} • ${z1.hrRange})`;
  }
  return `${z1.zone}–${z2.zone} (${z2.paceRange} • ${spd(z2)} • ${z2.hrRange})`;
}

function getDefaultGymSeries() {
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short" }).format(new Date());
  if (wd === "Tue" || wd === "Fri") return "B";
  if (wd === "Wed") return "C";
  return "A";
}

let appState = {
  data: null,
  latestReadiness: null,
  pmcMode: "calibrated",
  protoPreset: "today",
  gymSeries: getDefaultGymSeries(),
  planView: "list",
  activitiesPage: 1,
  activitiesOnlyPRs: false,
  monthlyHistoryPage: 0
};

function readLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseMealStartMinutes(timeStr) {
  const m = String(timeStr || "").match(/(\d{1,2})h(\d{2})?/i);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + (m[2] ? parseInt(m[2], 10) : 0);
}

// --- RENDER: TOPO EXECUTIVO (MAX 3 LINHAS CURTAS POR CARD) ---
function renderExecutiveTop(data) {
  const todayISO = data.todayISO || getNowBRT().todayISO;
  const checkins = readLS(KEYS.checkins, []);
  const checkinToday = checkins.find((c) => c.dateISO === todayISO) || null;
  const checkinYesterday = checkins.find((c) => c.dateISO === addDaysISO(todayISO, -1)) || null;

  // Reavalia prontidão combinando API + check-in de hoje + cafeína/álcool de ontem + treino concluído hoje
  const readiness = evaluateReadiness({
    todayISO,
    wellnessArr: (data.charts?.wellnessSeries || []).map((w) => ({
      id: w.dateISO,
      restingHR: w.restingHR,
      hrv: w.hrv,
      sleepSecs: w.sleepHours ? w.sleepHours * 3600 : null
    })),
    loadSummary: data.loadSummary?.calibrated || {},
    volumeAlerts: data.volumeStats?.progressionAlerts || [],
    todayWorkout: data.todayWorkout,
    tomorrowWorkout: data.tomorrowWorkout || data.nextWorkout,
    completedTodayRun: data.completedTodayRun || null,
    checkinToday,
    checkinYesterday,
    profileRhrFallback: data.athlete?.restingHrProfileBpm || 54
  });
  appState.latestReadiness = readiness;

  // Card 1: Prontidão (3 linhas curtas + badge discreto de check-in pendente)
  const cardR = document.getElementById("cardReadiness");
  cardR.className = `exec-card sem-${readiness.semaphore}`;
  const semIcons = { green: "🟢 Liberado", yellow: "🟡 Atenção", red: "🔴 Segura hoje" };
  const badgeEl = document.getElementById("readinessBadge");
  badgeEl.className = `sem-badge ${readiness.semaphore}`;
  badgeEl.textContent = readiness.isCompletedToday ? "✅ Concluído" : (semIcons[readiness.semaphore] || "Atenção");
  const pendingChkEl = document.getElementById("checkinPendingBadge");
  if (pendingChkEl) {
    pendingChkEl.style.display = checkinToday ? "none" : "inline-flex";
  }

  const w = data.todayWorkout || {};
  const zones = data.athleteConfig?.trainingZones || [];
  const todayZoneTip = getWorkoutPaceZoneAdvice(w.name, zones, readiness.semaphore);
  const nextZoneTip = data.nextWorkout ? getWorkoutPaceZoneAdvice(data.nextWorkout.name, zones, "green") : null;

  document.getElementById("readinessVerdict").textContent = readiness.verdictSimple;
  document.getElementById("readinessAction").textContent = readiness.shortAction || readiness.actionRecommendation;
  const rWarnEl = document.getElementById("readinessWarn");
  if (readiness.topAttention) {
    rWarnEl.style.display = "block";
    rWarnEl.textContent = readiness.topAttention;
  } else {
    rWarnEl.style.display = "none";
  }

  const cal = data.loadSummary?.calibrated || {};
  const raw = data.loadSummary?.rawIntervals || {};
  const rhrDetail = readiness.rhrIsToday
    ? `${readiness.rhrToday} bpm hoje (${readiness.rhrRefDateBR}, habitual ${readiness.rhrBaseline} bpm)`
    : (readiness.lastKnownRhr
        ? `${readiness.lastKnownRhr.value} bpm em ${readiness.lastKnownRhr.dateBR} (habitual ${readiness.rhrBaseline} bpm)`
        : `Sem histórico recente (habitual ${readiness.rhrBaseline} bpm)`);
  document.getElementById("readinessTechDetails").innerHTML = `
    <strong>Batimento em repouso:</strong> <span class="sensitive-val">${esc(rhrDetail)}</span><br>
    <strong>Recomendação:</strong> ${esc(readiness.actionRecommendation)}<br>
    <strong>Carga por ritmo:</strong> Base 42d ${fmtDec(cal.ctl)}, Cansaço 7d ${fmtDec(cal.atl)}, Saldo ${cal.tsb > 0 ? "+" : ""}${fmtDec(cal.tsb)}, Relação ${cal.acwr != null ? fmtDec(cal.acwr, 2) : "-"}<br>
    <strong>Bruto Intervals:</strong> Base ${fmtDec(raw.ctl ?? 0)}, Cansaço ${fmtDec(raw.atl ?? 0)}, Saldo ${fmtDec(raw.tsb ?? 0)}<br>
    <strong>Cálculo de carga:</strong> Média móvel exponencial de 42 dias (base) e 7 dias (cansaço)<br>
    <strong>Fuso:</strong> America/Sao_Paulo (UTC-3)
  `;

  // Card 2: Treino & Foco (3 linhas curtas)
  const phase = data.periodization?.activePhase;
  const phaseTagEl = document.getElementById("workoutPhaseTag");
  if (data.periodization?.currentWeekOf16 > 0) {
    phaseTagEl.textContent = `Ciclo ${data.periodization.currentWeekOf16}/16`;
    const tip = `Semana ${data.periodization.currentWeekOf16} de 16 do ciclo para a Meia Maratona de SP (04/04/2027) — Fase: ${phase?.phase || phase?.label || "-"}.`;
    phaseTagEl.classList.add("has-tooltip");
    phaseTagEl.setAttribute("data-tip", tip);
    phaseTagEl.setAttribute("title", tip);
  } else {
    phaseTagEl.textContent = `${phase?.label || "Pré-ciclo"}`;
    const tip = `Período preparatório antes das 16 semanas da Meia Maratona de SP (04/04/2027).`;
    phaseTagEl.classList.add("has-tooltip");
    phaseTagEl.setAttribute("data-tip", tip);
    phaseTagEl.setAttribute("title", tip);
  }
  const doneToday = data.completedTodayRun || null;
  const tmw = data.tomorrowWorkout || null;
  const curWeeks = data.volumeStats?.currentMonth?.weeks || [];
  const nextWeeks = data.volumeStats?.nextMonth?.weeks || [];
  const allW = [...curWeeks, ...nextWeeks];
  const activeW = allW.find((wk) => wk.status === "in_progress") || curWeeks[curWeeks.length - 1];
  const plannedNextW = allW.find((wk) => wk.status === "planned");

  const todayPRs = Array.isArray(data.todayPersonalRecords) ? data.todayPersonalRecords : [];
  const todayPRBadgeHtml = todayPRs.length > 0
    ? `<div style="margin-top:6px;padding:4px 8px;border-radius:6px;background:rgba(251,191,36,0.12);border:1px solid rgba(251,191,36,0.38);color:var(--gold);font-size:11.5px;font-weight:700;">🏆 ${todayPRs.length === 1 ? "Novo RP hoje" : "Novos RPs hoje"}: ${todayPRs.map((p) => `${esc(p.dist)} em ${esc(p.time)} (${esc(p.surface)})`).join(" • ")}</div>`
    : "";

  if (doneToday) {
    const hrTxt = doneToday.avgHR ? ` (FC ${doneToday.avgHR} bpm)` : "";
    document.getElementById("workoutName").textContent = `✅ Concluído hoje: ${doneToday.distance} em ${doneToday.pace}${hrTxt}`;
    const tmwShoe = tmw?.recommendedShoe?.shoe
      ? ` • Tênis: ${tmw.recommendedShoe.shoe}`
      : "";
    const tmwLine = tmw && !/descanso/i.test(tmw.name || "")
      ? `Amanhã (${esc(tmw.dateBR)}): ${esc(tmw.name)}${tmw.distance && tmw.distance !== "-" ? ` (${esc(tmw.distance)})` : ""}${esc(tmwShoe)}.`
      : (data.nextWorkout
          ? `Amanhã: descanso de corrida • Próximo (${esc(data.nextWorkout.dateBR)}): ${esc(data.nextWorkout.name)}.`
          : "Amanhã: descanso programado de corrida.");
    document.getElementById("workoutAction").innerHTML = `${tmwLine}${todayPRBadgeHtml}`;
  } else {
    document.getElementById("workoutName").textContent = w.name || "Descanso de Corrida";
    const shoeText = w.recommendedShoe
      ? ` • Tênis: ${w.recommendedShoe.shoe}`
      : (data.shoeRotation?.highlight ? ` • Próx. (${data.shoeRotation.highlight.dayShort}): ${data.shoeRotation.highlight.shoe}` : "");
    const isRest = /descanso/i.test(w.name || "");
    document.getElementById("workoutAction").innerHTML = (isRest
      ? (data.nextWorkout
          ? `Amanhã (${esc(data.nextWorkout.dateBR)}): ${esc(data.nextWorkout.name)}${esc(shoeText)}.${nextZoneTip ? `<div style="margin-top:4px;font-size:11.5px;color:var(--primary);">🎯 Pace/Zona: ${esc(nextZoneTip)}</div>` : ""}`
          : "Descanso programado de corrida.")
      : `${esc(w.distance || "-")} (${esc(w.duration || "-")})${w.warmup ? ` • ${esc(w.warmup)}` : ""}${esc(shoeText)}.${todayZoneTip ? `<div style="margin-top:4px;font-size:11.5px;color:var(--primary);">🎯 Pace/Zona: ${esc(todayZoneTip)}</div>` : ""}`) + todayPRBadgeHtml;
  }

  const alerts = data.volumeStats?.progressionAlerts || [];
  const wWarnEl = document.getElementById("workoutWarn");
  wWarnEl.style.display = "none";

  document.getElementById("workoutTechDetails").innerHTML = `
    <strong>Treino de hoje:</strong> ${esc(w.description || "-")}<br>
    <strong>Semana atual do mês:</strong> ${activeW ? `${fmtDec(activeW.rawKm)} / ${fmtDec(activeW.plannedKm)} km (${activeW.count}/${activeW.plannedCount} treinos)` : "-"}<br>
    <strong>Próxima semana (plan.):</strong> ${plannedNextW ? `${fmtDec(plannedNextW.plannedKm)} km (${plannedNextW.plannedCount} treinos • Longão ${fmtDec(plannedNextW.plannedLongRunKm)} km)` : "-"}<br>
    <strong>Fase (${esc(phase?.label || "-")}):</strong> ${esc(phase?.focus || "-")}
  `;

  // Card 3: Meta Nutricional (3 linhas curtas)
  const todayProto = data.dailyProtocol?.today;
  const ws = data.dailyProtocol?.weeklySummary;
  if (todayProto?.targets) {
    const t = todayProto.targets;
    document.getElementById("nutriDayBadge").textContent = todayProto.badge || "Meta do Dia";
    document.getElementById("nutriKcalVal").textContent = `${t.kcal} • ${t.water}`;
    document.getElementById("nutriAction").textContent = `${t.carbs} carbo • ${t.protein} proteína • ${t.fat} gordura • ${t.creatineG}g creatina no café.`;
    const nWarnEl = document.getElementById("nutriWarn");
    if (ws && !ws.isDeficit) {
      nWarnEl.style.display = "block";
      nWarnEl.textContent = `Atenção: média semanal em ${ws.avgDailyKcal} kcal/dia (perto da manutenção).`;
    } else {
      nWarnEl.style.display = "none";
    }
    document.getElementById("nutriTechDetails").innerHTML = `
      <strong>Por kg (${data.athlete?.weightKg || 75} kg):</strong> ${t.carbsPerKg} C • ${t.proteinPerKg} P • ${t.fatPerKg} G<br>
      <strong>Conta exata:</strong> 4×${t.proteinG} + 4×${t.carbsG} + 9×${t.fatG} = <strong>${t.rawKcal} kcal</strong><br>
      <strong>Média semanal (Seg–Dom):</strong> ${ws ? `${ws.avgDailyKcal} kcal/dia (saldo ${ws.dailyNetBalanceKcal} kcal/dia vs ${ws.estimatedTdeeKcal})` : "-"}<br>
      <strong>Proteínas fixas:</strong> 140g frango (almoço) + 120g coxão mole (jantar).
    `;
  }

  // Banner de alertas de volume
  const banner = document.getElementById("volumeAlertsBanner");
  if (alerts.length > 0) {
    banner.style.display = "block";
    document.getElementById("volumeAlertsList").innerHTML = alerts.map((a) => `<li>• ${esc(a.message)}</li>`).join("");
  } else {
    banner.style.display = "none";
  }
}

// --- RENDER: GRÁFICOS SVG (P1.2 — MAX 2 VISÍVEIS, RESTO EXPANSÍVEL) ---
function renderChartsPanel(data) {
  const charts = data.charts || {};
  const pmcSeries = appState.pmcMode === "raw" ? (charts.pmcRaw90d || []) : (charts.pmc90d || []);
  const pmcLatest = pmcSeries[pmcSeries.length - 1] || {};
  const r = appState.latestReadiness;
  const intro = "Linha verde: condicionamento de base. Linha laranja: cansaço recente. Saldo: diferença entre os dois.";
  const pmcPlain = r
    ? `${intro} Veredito de hoje: ${r.verdictSimple}. ${r.shortAction || r.actionRecommendation}`
    : `${intro} Acompanhe a evolução da carga ao longo das semanas.`;

  const pmcHtml = buildLineChartHTML({
    id: "pmcChart",
    title: appState.pmcMode === "raw" ? "Carga (Bruto Intervals)" : "Carga: Base × Cansaço (90d)",
    plainSummary: pmcPlain,
    series: [
      { name: "Base (verde)", color: "#10b981", points: pmcSeries.map((d) => ({ label: d.dateBR, value: d.ctl })) },
      { name: "Cansaço (laranja)", color: "#f59e0b", points: pmcSeries.map((d) => ({ label: d.dateBR, value: d.atl })) },
      { name: "Saldo (azul)", color: "#38bdf8", points: pmcSeries.map((d) => ({ label: d.dateBR, value: d.tsb })) }
    ],
    refLine: { value: 0, label: "Saldo neutro (0)", color: "#64748b" }
  });

  const well = charts.wellnessSeries || [];
  const rhrPts = well.filter((w) => w.restingHR != null);
  const rhrBaseline = appState.latestReadiness?.rhrBaseline || data.readiness?.rhrBaseline || 54;
  const rhrHtml = buildLineChartHTML({
    id: "rhrChart",
    title: "Batimento de Repouso (últimos 60d) vs Habitual",
    plainSummary: rhrPts.length > 0
      ? `Habitual: ${rhrBaseline} bpm. Acima de +5 bpm (${rhrBaseline + 5} bpm) pede atenção.`
      : "Sem leituras recentes de batimento de repouso.",
    series: [{ name: "Batimento (bpm)", color: "#ef4444", points: well.map((w) => ({ label: w.dateBR, value: w.restingHR })) }],
    refLine: { value: rhrBaseline + 5, label: `Alerta +5 bpm (${rhrBaseline + 5})`, color: "#f59e0b" },
    unit: " bpm",
    emptyState: "Sem leituras registradas neste período."
  });

  const localCheckins = readLS(KEYS.checkins, []);
  const sleepMap = new Map();
  localCheckins.forEach((c) => { if (c.sleepHours > 0) sleepMap.set(c.dateISO, { dateBR: formatDM(c.dateISO), val: Number(c.sleepHours) }); });
  const sleepArr = Array.from(sleepMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => ({ label: v.dateBR, value: v.val }));

  const sleepHtml = buildLineChartHTML({
    id: "sleepChart",
    title: "Sono (Check-in Rápido)",
    plainSummary: sleepArr.length > 0 ? "Registros do seu Check-in 15s (meta 7h)." : "Sem registros no Check-in 15s ainda.",
    series: [{ name: "Horas dormidas", color: "#38bdf8", points: sleepArr }],
    refLine: { value: 7, label: "Meta 7h", color: "#10b981" },
    unit: "h",
    emptyState: "Preencha as horas de sono no Check-in 15s quando quiser acompanhar a série."
  });

  const weekBars = (charts.weeklyPlannedVsDone || []).map((w) => ({
    label: w.label,
    shortLabel: w.shortLabel,
    planned: w.plannedKm,
    actual: w.rawKm,
    status: w.status,
    tip: w.adherencePct != null && w.status !== "planned" ? `${w.adherencePct}% aderência` : ""
  }));
  const weekBarHtml = buildBarChartHTML({
    id: "weeklyBarChart",
    title: "Volume Semanal: Planejado × Realizado (km)",
    plainSummary: "Semanas futuras aparecem marcadas como planejadas.",
    bars: weekBars
  });

  const ie = charts.intensityAndEfficiency || {};
  const dist = ie.distribution || {};
  const efSeries = ie.longRunEfficiency || [];
  const efHtml = buildLineChartHTML({
    id: "efChart",
    title: `Eficiência nos Longões (≥10 km) • Zonas 28d: ${dist.hasData ? `${dist.lowPct}% leve / ${dist.moderatePct}% mod / ${dist.highPct}% forte` : "-"}`,
    plainSummary: dist.hasData
      ? `Últimos 28d (${dist.totalHours}h em ${dist.runsCount} corridas): ${dist.lowPct}% Z1–Z2 (alvo 80/20).`
      : "Sem corridas >= 10 km com FC para calcular eficiência.",
    series: [{
      name: "Velocidade/FC",
      color: "#10b981",
      points: efSeries.map((e) => ({ label: e.dateBR, value: e.efficiencyFactor, tip: `${e.efficiencyFactor} (${e.distKm} km @ ${e.pace}, FC ${e.avgHR} bpm)` }))
    }],
    emptyState: "Requer corridas >= 10 km com monitor cardíaco."
  });

  const grid = document.getElementById("chartsGrid");
  grid.innerHTML = pmcHtml + weekBarHtml;
  bindChartTooltips(grid);

  const extraGrid = document.getElementById("extraChartsGrid");
  if (extraGrid) {
    // Card sem dados é omitido: oculta Batimento de Repouso se não houver nenhuma leitura nos últimos 60d
    const extraCharts = [];
    if (rhrPts.length > 0) extraCharts.push(rhrHtml);
    extraCharts.push(efHtml, sleepHtml);
    extraGrid.innerHTML = extraCharts.join("");
    bindChartTooltips(extraGrid);
    const moreSummary = document.querySelector("#moreChartsDetails > summary");
    if (moreSummary) {
      moreSummary.textContent = rhrPts.length > 0
        ? "📊 Ver outros gráficos (Batimento de Repouso, Eficiência nos Longões e Sono)"
        : "📊 Ver outros gráficos (Eficiência nos Longões e Sono)";
    }
  }
}

// --- RENDER: PROTOCOLO NUTRICIONAL (P0.4 + P0.5) ---
function renderProtocol(proto, isTodayPreset = false) {
  if (!proto) return;
  document.querySelectorAll("#protoPills .tab-pill").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-preset") === appState.protoPreset);
  });
  const todayBtn = document.getElementById("protoPillToday");
  if (todayBtn) {
    const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const todayISO = appState.data?.todayISO || getNowBRT().todayISO;
    const dow = new Date(`${todayISO}T12:00:00Z`).getUTCDay();
    todayBtn.textContent = `Hoje (${dayNames[dow]})`;
  }
  document.getElementById("protoBadge").textContent = proto.badge || "Hoje";
  document.getElementById("protoDayLabel").textContent = proto.dayLabel || "";

  if (proto.targets) {
    const t = proto.targets;
    document.getElementById("macroKcal").textContent = t.kcal;
    document.getElementById("macroKcalSub").textContent = `4×${t.proteinG} + 4×${t.carbsG} + 9×${t.fatG}`;
    document.getElementById("macroCarbs").textContent = t.carbs;
    document.getElementById("macroCarbsKg").textContent = t.carbsPerKg;
    document.getElementById("macroProt").textContent = t.protein;
    document.getElementById("macroProtKg").textContent = t.proteinPerKg;
    document.getElementById("macroFat").textContent = t.fat;
    document.getElementById("macroFatKg").textContent = t.fatPerKg;
    document.getElementById("macroWater").textContent = t.water;
    document.getElementById("macroCreatine").textContent = `Creatina ${t.creatineG} g/dia (café)`;
  }

  const dt = proto.dailyTotals;
  const dtStrip = document.getElementById("dailyTotalsStrip");
  if (dt && dtStrip) {
    dtStrip.innerHTML = `
      <div class="daily-total-pill"><strong>🥛 Leite no dia</strong>${esc(dt.milk)}</div>
      <div class="daily-total-pill"><strong>☕ Cafeína estimada</strong>${esc(dt.caffeine)}</div>
      <div class="daily-total-pill"><strong>🥤 Whey Protein</strong>${esc(dt.whey)}</div>
      <div class="daily-total-pill"><strong>⚡ Creatina</strong>${esc(dt.creatine)}</div>
    `;
  }

  document.getElementById("protoAlertsTitle").textContent = proto.alertsTitle || "⚡ Pontos-Chave";
  document.getElementById("protoAlertsList").innerHTML = (proto.alerts || []).map((a) => `<li>${esc(a)}</li>`).join("");

  const meals = proto.meals || [];
  let nextIdx = -1;
  let nextLabel = "Próxima";
  if (isTodayPreset && meals.length > 0) {
    const nowMins = getNowBRT().minutesOfDay;
    for (let i = 0; i < meals.length; i++) {
      const mMins = parseMealStartMinutes(meals[i].time);
      if (mMins !== null && mMins >= nowMins - 30) {
        nextIdx = i;
        if (Math.abs(mMins - nowMins) <= 20) nextLabel = "Agora";
        break;
      }
    }
  }

  document.getElementById("protoMealList").innerHTML = meals.map((m, idx) => {
    const isNext = idx === nextIdx;
    return `
      <div class="meal-row${m.highlight ? " is-key" : ""}${isNext ? " is-next" : ""}">
        <div class="meal-time">${esc(m.time)}</div>
        <div>
          <div class="meal-title-row">
            <div class="meal-title-wrap">
              <div class="meal-title">${esc(m.title)}</div>
              ${m.macros ? `<span class="meal-macro-badge">${esc(m.macros)}</span>` : ""}
            </div>
            ${isNext ? `<span class="meal-next-badge">${nextLabel}</span>` : ""}
          </div>
          <div class="meal-detail">${esc(m.detail)}</div>
        </div>
      </div>
    `;
  }).join("");

  const gelBox = document.getElementById("protoGelBox");
  if (proto.gels && proto.gels.length > 0) {
    gelBox.style.display = "block";
    const im = proto.intraMetrics;
    document.getElementById("protoGelTitle").textContent = im
      ? `🔋 Intra-Treino: ${im.totalCarbsG} g carbo (${im.carbsGPerHour} g/h) • ${im.totalSodiumMg} mg sódio (${im.sodiumMgPerHour} mg/h)`
      : "🔋 Intra-Treino";
    document.getElementById("protoGelList").innerHTML = proto.gels.map((g) => `
      <div class="gel-step">
        <div><strong>${esc(g.moment)}:</strong> <span style="color:var(--accent); font-weight:700;">${esc(g.item)}</span></div>
        <div style="color:var(--muted); font-size:11px;">${esc(g.note)}</div>
      </div>
    `).join("") + (im ? `<div style="font-size:11px; color:#cbd5e1; margin-top:6px;">${esc(im.note)}</div>` : "");
  } else {
    gelBox.style.display = "none";
  }

  const altDetails = document.getElementById("protoAltDetails");
  const ws = appState.data?.dailyProtocol?.weeklySummary;
  if ((proto.alternatives && proto.alternatives.length > 0) || ws) {
    altDetails.style.display = "block";
    document.getElementById("protoAltGrid").innerHTML = (proto.alternatives || []).map((gr) => `
      <div class="alt-box">
        <div class="alt-title">🔄 ${esc(gr.title)}</div>
        <div class="alt-chips">${(gr.items || []).map((it) => `<span class="alt-chip">${esc(it)}</span>`).join("")}</div>
      </div>
    `).join("");

    if (ws) {
      document.getElementById("weeklyNutritionBox").innerHTML = `
        <div class="info-box">
          <h4>📅 Média Semanal Real (Seg–Dom • ${esc(ws.weekWindowLabel)})</h4>
          <p style="font-size:12px; color:#e2e8f0; margin-bottom:8px;">${esc(ws.practicalVerdict)}</p>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Dia</th><th>Kcal</th><th>Carbo</th><th>Prot.</th><th>Gord.</th></tr></thead>
              <tbody>
                ${ws.days.map((d) => `<tr><td>${esc(d.day)}</td><td>${d.kcal}</td><td>${d.carbsG} g</td><td>${d.proteinG} g</td><td>${d.fatG} g</td></tr>`).join("")}
                <tr style="font-weight:800; color:var(--accent);">
                  <td>Média / dia</td><td>${ws.avgDailyKcal} kcal</td><td>${ws.avgCarbsG} g (${ws.avgCarbsPerKg} g/kg)</td><td>${ws.avgProteinG} g (${ws.avgProteinPerKg} g/kg)</td><td>${ws.avgFatG} g</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
    }
  } else {
    altDetails.style.display = "none";
  }
}

// --- RENDER: CORRIDA, METAS, RECORDES, ATIVIDADES & VOLUME (P1.3) ---
function renderRunningSection(data) {
  const gv = data.goalViability || {};
  document.getElementById("goalViabilityGrid").innerHTML = [gv.tenK, gv.halfMarathon].filter(Boolean).map((g) => `
    <div class="info-box">
      <h4>🎯 ${esc(g.targetLabel)}</h4>
      <div class="tag-row" style="margin-bottom:6px;">
        <span class="tag-chip green">${esc(g.verdict)}</span>
        <span class="tag-chip">Projeção Riegel: ${esc(g.riegelProjection)}</span>
        ${g.practicalWatchPace ? `<span class="tag-chip">Relógio (margem GPS): ${esc(g.practicalWatchPace)}</span>` : ""}
      </div>
      <p style="font-size:12px; color:#cbd5e1; line-height:1.45;">${esc(g.practicalNote)}</p>
      ${g.latestLongRunLabel ? `<div style="font-size:11px; color:var(--primary); margin-top:5px;">Último longão: ${esc(g.latestLongRunLabel)}</div>` : ""}
    </div>
  `).join("");

  const per = data.periodization || {};
  document.getElementById("periodizationBox").innerHTML = `
    <h4>🗓️ Periodização de 16 Semanas até a Meia Maratona de SP (04/04/2027)</h4>
    <div class="two-col-grid">
      ${(per.phases || []).map((p) => `
        <div style="padding:8px; border-radius:8px; background:rgba(15,23,42,0.55); border:1px solid ${p.status === "active" ? "rgba(16,185,129,0.55)" : "rgba(51,65,85,0.6)"};">
          <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:800; color:${p.status === "active" ? "var(--accent)" : "var(--muted)"};">
            <span>${esc(p.label)} • ${esc(p.weeklyKmTarget)}</span>
            <span>${p.status === "active" ? "FASE ATUAL" : `${formatDMY(p.startISO)} a ${formatDMY(p.endISO)}`}</span>
          </div>
          <div style="font-size:10.5px; color:var(--primary); margin-top:2px;">${formatDMY(p.startISO)} a ${formatDMY(p.endISO)}</div>
          <div style="font-size:12px; font-weight:700; color:#fff; margin:3px 0;">${esc(p.phase)}</div>
          <div style="font-size:11px; color:#cbd5e1;">${esc(p.focus)}</div>
        </div>
      `).join("")}
    </div>
  `;

  document.getElementById("raceCountdownGrid").innerHTML = (data.raceCountdowns || []).map((r) => `
    <div class="countdown-card${r.daysLeft <= 14 ? " soon" : ""}">
      <div>
        <div class="countdown-top">
          <span class="countdown-badge">${esc(r.badge)}</span>
          <span style="font-size:11px; color:var(--muted);">${esc(r.dateBR)}</span>
        </div>
        <div style="font-size:14px; font-weight:800; color:#fff; margin-top:6px;">${esc(r.name)}</div>
        <div class="countdown-days">${r.isToday ? "HOJE!" : `${r.daysLeft} <span>dias (${r.weeksLeft} sem)</span>`}</div>
      </div>
      <div style="font-size:11px; color:#cbd5e1;">🎯 ${esc(r.goal)}<br><span style="color:var(--gold);">👟 ${esc(r.shoe)}</span><br><span style="color:var(--muted);font-size:10px;">Fonte: ${esc(r.source || "Atleta")}</span></div>
    </div>
  `).join("");

  document.getElementById("prGridContainer").innerHTML = (data.personalRecords || []).map((item) => {
    if (item.isTarget) {
      return `
        <div class="pr-card target">
          <div>
            <div class="dist">${esc(item.dist)}</div>
            <div class="time" style="color:var(--primary);">${esc(item.title)}</div>
            <div class="pace">${esc(item.targetMeta)}</div>
            <div class="pace">${esc(item.targetPace)}</div>
            <div class="date">🎯 ${esc(item.date)}</div>
            ${item.note ? `<div style="font-size:10px;color:var(--muted);margin-top:4px;">${esc(item.note)}</div>` : ""}
          </div>
        </div>
      `;
    }
    const secLabel = item.secondary?.type === "Esteira" ? "⚡ Esteira" : `📍 ${esc(item.secondary?.type || "Rua (GPS)")}`;
    const split = item.secondary?.hasData
      ? `<div class="pr-split-header"><span class="pr-split-title">${secLabel}</span><span class="pr-split-time">${esc(item.secondary.time)}</span></div><div style="color:var(--primary);font-size:11px;">Ritmo: ${esc(item.secondary.pace)}</div><div style="color:var(--muted);font-size:10px;">${esc(item.secondary.date)} • ${esc(item.secondary.source || "Strava")}</div>`
      : `<div class="pr-split-header"><span class="pr-split-title">${secLabel}</span></div><div style="font-size:11px;color:var(--muted);font-style:italic;">Sem registro</div>${item.secondary?.source ? `<div style="font-size:9.5px;color:var(--muted);margin-top:2px;">${esc(item.secondary.source)}</div>` : ""}`;
    return `
      <div class="pr-card">
        <div>
          <div class="dist">${esc(item.dist)}</div>
          <div class="time">${esc(item.primary.time)}</div>
          <div class="pace">Ritmo: ${esc(item.primary.pace)}</div>
          <div class="date">📍 ${esc(item.primary.type)} • ${esc(item.primary.date)}<br><span style="font-size:9.5px;">Fonte: ${esc(item.primary.source || "Intervals.icu / Strava")}</span></div>
        </div>
        <div class="pr-split-box">${split}</div>
      </div>
    `;
  }).join("");

  // Tabela de Atividades completa e paginada (30 por página, ordem mais recente -> mais antiga + filtro Ver RPs)
  const allActs = data.recentActivities || [];
  const acts = appState.activitiesOnlyPRs
    ? allActs.filter((a) => Array.isArray(a.prBadges) && a.prBadges.length > 0)
    : allActs;
  const shoeNames = (data.shoeCatalogWithWear || []).map((s) => s.name);
  const overrides = readLS(KEYS.shoeOverrides, {});
  const lockCutoffISO = data.shoeSnapshotDateISO || "2026-12-13";
  const pageData = paginateActivities(acts, appState.activitiesPage, 30);
  appState.activitiesPage = pageData.page;

  const totalBadgeEl = document.getElementById("activitiesTotalBadge");
  if (totalBadgeEl) {
    if (appState.activitiesOnlyPRs) {
      totalBadgeEl.textContent = `${pageData.totalItems} ${pageData.totalItems === 1 ? "atividade com RP" : "atividades com RP"}`;
    } else {
      totalBadgeEl.textContent = `${pageData.totalItems} ${pageData.totalItems === 1 ? "atividade" : "atividades"}`;
    }
  }
  const prFilterBtn = document.getElementById("activitiesFilterPrBtn");
  if (prFilterBtn) {
    prFilterBtn.classList.toggle("active", appState.activitiesOnlyPRs);
  }

  const renderPaginationControls = (containerId) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (pageData.totalPages <= 1) {
      el.innerHTML = "";
      return;
    }
    el.innerHTML = `
      <button type="button" class="btn-secondary act-page-prev" ${!pageData.hasPrev ? "disabled" : ""}>← Anterior</button>
      <span class="pagination-info">Página ${pageData.page} de ${pageData.totalPages}</span>
      <button type="button" class="btn-secondary act-page-next" ${!pageData.hasNext ? "disabled" : ""}>Próxima →</button>
    `;
    el.querySelector(".act-page-prev")?.addEventListener("click", () => {
      if (appState.activitiesPage > 1) {
        appState.activitiesPage -= 1;
        renderRunningSection(data);
      }
    });
    el.querySelector(".act-page-next")?.addEventListener("click", () => {
      if (appState.activitiesPage < pageData.totalPages) {
        appState.activitiesPage += 1;
        renderRunningSection(data);
      }
    });
  };
  renderPaginationControls("activitiesPaginationTop");
  renderPaginationControls("activitiesPaginationBottom");

  document.getElementById("activitiesTableBody").innerHTML = pageData.items.length > 0
    ? pageData.items.map((a) => {
      const isLocked = !a.dateISO || a.dateISO <= lockCutoffISO || String(a.id).startsWith("hist-");
      const selectedShoe = isLocked ? (a.defaultShoe || shoeNames[0]) : (overrides[a.id] || a.defaultShoe || shoeNames[0]);
      const shoeCell = isLocked
        ? `<span>${esc(selectedShoe)}</span>`
        : `<span>${esc(selectedShoe)}</span><button type="button" class="edit-inline-btn edit-shoe-btn" data-act-id="${esc(a.id)}" title="Alterar tênis usado">✏️</button>`;
      const prBadgesHtml = (a.prBadges || []).map((b) => `<span class="pr-trophy-pill" title="Recorde Pessoal (${esc(b.surface)}): ${esc(b.time)}">🏆 RP ${esc(b.dist)}</span>`).join("");
      const weekCls = a.weekGroup === "Semana Atual"
        ? "badge-current"
        : (a.weekGroup === "Semana Passada" ? "badge-prev-week" : "badge-last");
      const surfaceCls = /esteira/i.test(a.surface || "") ? "is-treadmill" : "is-street";
      return `
        <tr>
          <td><span class="badge-week ${weekCls}">${esc(a.weekGroupShort || a.weekGroup)}</span></td>
          <td>${esc(a.date)}</td>
          <td><strong>${esc(a.name)}</strong><span class="surface-pill ${surfaceCls}">${esc(a.surface)}</span>${prBadgesHtml}</td>
          <td>${esc(a.duration)}</td>
          <td>${esc(a.distance)}</td>
          <td>${shoeCell}</td>
          <td>${esc(a.elevation)}</td>
          <td><span class="pace-pill">${esc(a.pace)}</span></td>
        </tr>
      `;
    }).join("")
    : `<tr><td colspan="8" style="text-align:center;color:var(--muted);">Sem atividades registradas.</td></tr>`;

  document.querySelectorAll(".edit-shoe-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const actId = btn.getAttribute("data-act-id");
      const act = acts.find((x) => String(x.id) === String(actId));
      if (!act) return;
      const curShoe = overrides[act.id] || act.defaultShoe || shoeNames[0];
      const opts = shoeNames.map((sn) => `<option value="${esc(sn)}"${sn === curShoe ? " selected" : ""}>${esc(sn)}</option>`).join("");
      openConfirmEditModal({
        title: `👟 Alterar Tênis — ${act.name} (${act.date})`,
        fieldsHtml: `
          <div class="form-field">
            <label>Escolha o tênis usado neste treino (${act.distance})</label>
            <select id="modalShoeSelect">${opts}</select>
          </div>
        `,
        getConfirmData: () => {
          const nextShoe = document.getElementById("modalShoeSelect").value;
          return {
            changed: nextShoe !== curShoe,
            summaryText: `Confirmar alteração do tênis em <strong>${esc(act.name)}</strong> (${esc(act.date)}) de <strong>${esc(curShoe)}</strong> para <strong>${esc(nextShoe)}</strong>? Os km acumulados dos dois pares serão recalculados.`,
            value: nextShoe
          };
        },
        onConfirm: (nextShoe) => {
          const nextOverrides = readLS(KEYS.shoeOverrides, {});
          nextOverrides[act.id] = nextShoe;
          writeLS(KEYS.shoeOverrides, nextOverrides);
          renderRunningSection(data);
          renderShoesSection(data);
          postRemoteSync({ shoeOverride: { activityId: act.id, shoeName: nextShoe } });
        }
      });
    });
  });

  // Volume semanal com escala comum entre meses
  const allMonthWeeks = [
    ...(data.volumeStats?.previousMonth?.weeks || []),
    ...(data.volumeStats?.currentMonth?.weeks || []),
    ...(data.volumeStats?.nextMonth?.weeks || [])
  ];
  const sharedWeekScaleMax = Math.max(25, ...allMonthWeeks.map((w) => Math.max(w.rawKm || 0, w.plannedKm || 0)));

  const renderMonthBox = (prefix, mData) => {
    if (!mData) return;
    const isEmptyFuture = mData.rawTotalKm === 0 && mData.totalPlannedKm === 0;
    if (prefix === "next") {
      const nextCard = document.getElementById("nextMonthCard");
      if (nextCard) nextCard.style.display = isEmptyFuture ? "none" : "block";
      if (isEmptyFuture) return;
    }
    document.getElementById(`${prefix}MonthName`).textContent = mData.month;
    document.getElementById(`${prefix}MonthTotal`).textContent = mData.rawTotalKm > 0
      ? mData.totalKm
      : (mData.totalPlannedKm > 0 ? `${fmtDec(mData.totalPlannedKm)} km (plan.)` : "Sem planilha");
    if (isEmptyFuture) {
      document.getElementById(`${prefix}MonthWeeks`).innerHTML = `<div style="font-size:12px; color:var(--muted); padding:6px 0;">Planilha ainda não cadastrada.</div>`;
      return;
    }
    document.getElementById(`${prefix}MonthWeeks`).innerHTML = mData.weeks.map((w) => {
      const isPlannedBar = w.status === "planned" || (w.status === "in_progress" && w.rawKm === 0 && w.plannedKm > 0);
      const val = isPlannedBar ? w.plannedKm : w.rawKm;
      const pct = Math.min(100, Math.round((val / sharedWeekScaleMax) * 100));
      return `
        <div class="week-row">
          <div class="week-name">${esc(w.label)}</div>
          <div class="week-bar-container"><div class="week-bar-fill${isPlannedBar ? " is-planned" : ""}" style="width:${pct}%;"></div></div>
          <div class="week-val">${esc(w.km)}</div>
        </div>
      `;
    }).join("");
  };
  renderMonthBox("prev", data.volumeStats?.previousMonth);
  renderMonthBox("curr", data.volumeStats?.currentMonth);
  renderMonthBox("next", data.volumeStats?.nextMonth);

  // Histórico mensal com escala comum + navegação de 6 em 6 meses até o 1º registro
  const allMonths = Array.isArray(data.monthlyHistoryAll) && data.monthlyHistoryAll.length > 0
    ? data.monthlyHistoryAll
    : (data.sixMonthsHistory || []);
  const totalPagesMonths = Math.max(1, Math.ceil(allMonths.length / 6));
  appState.monthlyHistoryPage = Math.max(0, Math.min(totalPagesMonths - 1, appState.monthlyHistoryPage));
  const endIdx = Math.max(0, allMonths.length - appState.monthlyHistoryPage * 6);
  const startIdx = Math.max(0, endIdx - 6);
  const hist = allMonths.slice(startIdx, endIdx);

  const mTitleEl = document.getElementById("monthlyHistoryTitle");
  if (mTitleEl && hist.length > 0) {
    const firstLbl = hist[0].month.replace(" (Parcial)", "");
    const lastLbl = hist[hist.length - 1].month.replace(" (Parcial)", "");
    mTitleEl.textContent = `📊 Volume Mensal (${firstLbl} – ${lastLbl})`;
  }
  const mPrevBtn = document.getElementById("monthlyPrevBtn");
  const mNextBtn = document.getElementById("monthlyNextBtn");
  if (mPrevBtn) mPrevBtn.disabled = appState.monthlyHistoryPage >= totalPagesMonths - 1;
  if (mNextBtn) mNextBtn.disabled = appState.monthlyHistoryPage <= 0;

  const maxMonthKm = Math.max(100, ...allMonths.map((h) => h.rawKm || 0));
  document.getElementById("sixMonthsGrid").innerHTML = hist.map((h) => {
    const pct = (h.rawKm || 0) > 0 ? Math.max(6, Math.min(100, Math.round(((h.rawKm || 0) / maxMonthKm) * 100))) : 2;
    const isPeak = (h.rawKm || 0) > 0 && (h.rawKm || 0) >= maxMonthKm * 0.9;
    return `
      <div class="history-item${h.isPartial ? " is-partial" : ""}">
        <div class="history-bar-wrap"><div class="history-bar-fill${isPeak ? " is-peak" : ""}" style="height:${pct}%;"></div></div>
        <div style="font-size:11px;font-weight:700;color:var(--muted);">${esc(h.month)}</div>
        <div style="font-size:14px;font-weight:800;color:var(--primary);">${esc(h.km)}</div>
        <div style="font-size:10px;color:var(--muted);">${h.count} ${h.count === 1 ? "treino" : "treinos"}${h.isPartial && h.plannedRemainingKm > 0 ? ` (+${fmtDec(h.plannedRemainingKm)} km plan.)` : ""}</div>
      </div>
    `;
  }).join("");

  // Zonas
  const zones = data.athleteConfig?.trainingZones || [];
  document.getElementById("zonesTable").innerHTML = `
    <thead><tr><th>Zona</th><th>Ritmo</th><th>Velocidade (Esteira)</th><th>FC</th><th>Objetivo</th></tr></thead>
    <tbody>${zones.map((z) => `<tr><td><strong>${esc(z.zone)} • ${esc(z.name)}</strong></td><td>${esc(z.paceRange)}</td><td><strong>${esc(formatZoneSpeedRange(z))}</strong></td><td>${esc(z.hrRange)}</td><td>${esc(z.purpose)}</td></tr>`).join("")}</tbody>
  `;

  // Resumo da Temporada (bloco recolhido em Volume Semanal & Zonas — Pacote D)
  const season = data.seasonSummary;
  const seasonBox = document.getElementById("seasonSummaryBox");
  const seasonTitle = document.getElementById("seasonSummaryTitle");
  if (season && seasonBox) {
    if (seasonTitle) {
      seasonTitle.textContent = `🗓️ Resumo da Temporada ${season.year} (${fmtDec(season.totalKm)} km • ${season.runsCount} corridas • Heatmap)`;
    }
    const kmMap = season.dailyKmMap || {};
    const jan1 = `${season.year}-01-01`;
    const dec31 = `${season.year}-12-31`;
    const jan1Dow = new Date(`${jan1}T12:00:00Z`).getUTCDay();
    const startOffset = jan1Dow === 0 ? -6 : 1 - jan1Dow;
    let cur = addDaysISO(jan1, startOffset);
    const weeksCols = [];
    let guard = 0;
    while (cur <= dec31 && guard < 56) {
      const col = [];
      for (let d = 0; d < 7; d++) {
        const inYear = cur.startsWith(`${season.year}-`);
        const km = inYear ? Number(kmMap[cur] || 0) : 0;
        const lvl = !inYear ? -1 : (km <= 0 ? 0 : (km < 5 ? 1 : (km < 10 ? 2 : (km < 15 ? 3 : 4))));
        const tip = inYear
          ? `${formatDMY(cur)} • ${km > 0 ? `${fmtDec(km, 2)} km` : "Descanso"}`
          : "";
        col.push({ dateISO: cur, lvl, tip });
        cur = addDaysISO(cur, 1);
      }
      weeksCols.push(col);
      guard++;
    }
    const monthLabels = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const streakTxt = season.activeWeekStreak
      ? `${season.activeWeekStreak.current} sem atual (recorde: ${season.activeWeekStreak.longest} sem)`
      : "-";

    seasonBox.innerHTML = `
      <div class="season-kpi-grid">
        <div class="season-kpi">
          <div class="season-kpi-label">Km em ${season.year}</div>
          <div class="season-kpi-val">${fmtDec(season.totalKm)} km</div>
          <div class="season-kpi-sub">${season.runsCount} corridas • ${season.activeDaysCount} dias ativos</div>
        </div>
        <div class="season-kpi">
          <div class="season-kpi-label">Maior Semana</div>
          <div class="season-kpi-val">${season.bestWeek ? `${fmtDec(season.bestWeek.km)} km` : "-"}</div>
          <div class="season-kpi-sub">${season.bestWeek ? `${esc(season.bestWeek.label)} (${season.bestWeek.runsCount} treinos)` : "-"}</div>
        </div>
        <div class="season-kpi">
          <div class="season-kpi-label">Corrida Mais Longa</div>
          <div class="season-kpi-val">${season.longestRun ? `${fmtDec(season.longestRun.distKm, 2)} km` : "-"}</div>
          <div class="season-kpi-sub">${season.longestRun ? `${esc(season.longestRun.dateBR)} • ${esc(season.longestRun.pace)}` : "-"}</div>
        </div>
        <div class="season-kpi">
          <div class="season-kpi-label">Semanas Ativas Seguidas</div>
          <div class="season-kpi-val">${season.activeWeekStreak?.longest || 0} sem</div>
          <div class="season-kpi-sub">${esc(streakTxt)}</div>
        </div>
      </div>
      <div class="season-heatmap-wrap">
        <div class="season-heatmap-months">${monthLabels.map((m) => `<span>${m}</span>`).join("")}</div>
        <div class="season-heatmap-grid">
          ${weeksCols.map((col) => `<div class="season-heatmap-col">${col.map((cell) => `<span class="hm-cell lvl-${cell.lvl}"${cell.tip ? ` title="${esc(cell.tip)}"` : ""}></span>`).join("")}</div>`).join("")}
        </div>
        <div class="season-heatmap-legend">
          <span>Menos</span>
          <span class="hm-cell lvl-0"></span>
          <span class="hm-cell lvl-1" title="< 5 km"></span>
          <span class="hm-cell lvl-2" title="5–10 km"></span>
          <span class="hm-cell lvl-3" title="10–15 km"></span>
          <span class="hm-cell lvl-4" title=">= 15 km"></span>
          <span>Mais (≥ 15 km)</span>
        </div>
      </div>
    `;
  }

  // Planilha de Treinos Viva (planejado x realizado + alternador Lista Semanal | Grade do Mês)
  const planWeeks = data.trainingPlanWeeks || [];
  const planMonths = data.planCalendarMonths || [];
  const planEl = document.getElementById("trainingPlanContent");
  const cyclePillEl = document.getElementById("planCyclePill");
  if (cyclePillEl) {
    const halfRace = (data.raceCountdowns || []).find((r) => /meia/i.test(r.name || ""));
    const wkNum = data.periodization?.currentWeekOf16 || 0;
    const wkPart = wkNum > 0 ? `Ciclo ${wkNum}/16` : (data.periodization?.activePhase?.label || "Ciclo 16 sem");
    const halfPart = halfRace ? ` • faltam ${fmtDec(halfRace.weeksLeft)} sem p/ Meia de SP (${halfRace.dateBR})` : "";
    cyclePillEl.textContent = `🎯 ${wkPart}${halfPart}`;
  }

  const isMobileViewport = window.matchMedia && window.matchMedia("(max-width: 720px)").matches;
  const activePlanView = isMobileViewport ? "list" : (appState.planView || "list");
  document.querySelectorAll("#planViewToggle .tab-pill").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-planview") === activePlanView);
  });

  if (planEl) {
    const todayISO = data.todayISO || getNowBRT().todayISO;
    const allWorkouts = planWeeks.flatMap((wk) => wk.workouts || []);
    const highlightWorkout = allWorkouts.find((wo) => wo.dateISO === todayISO)
      || allWorkouts.find((wo) => wo.dateISO > todayISO)
      || null;
    const highlightIsToday = Boolean(highlightWorkout && highlightWorkout.dateISO === todayISO);

    const renderExecBadge = (wo) => {
      const ex = wo.execution;
      if (!ex) return "";
      const multiTag = ex.runCount > 1 ? ` (${ex.runCount} reg.)` : "";
      if (ex.status === "done") {
        return `<span class="plan-exec-badge is-done">✅ Feito: ${esc(ex.distanceLabel)} (${esc(ex.pace)})${multiTag}</span>`;
      }
      if (ex.status === "relocated") {
        return `<span class="plan-exec-badge is-relocated">↪ Feito em ${esc(ex.actualDayShort)} ${esc(ex.actualDateBR)}: ${esc(ex.distanceLabel)} (${esc(ex.pace)})${multiTag}</span>`;
      }
      if (ex.status === "missed") {
        return `<span class="plan-exec-badge is-missed">Não registrado</span>`;
      }
      return "";
    };

    if (activePlanView === "grid" && planMonths.length > 0) {
      const headers = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
      planEl.innerHTML = planMonths.map((mo) => `
        <div class="info-box" style="margin-bottom:12px;">
          <h4 style="margin-bottom:8px;">📅 ${esc(mo.label)}</h4>
          <div class="plan-cal-grid">
            ${headers.map((h) => `<div class="plan-cal-head">${h}</div>`).join("")}
            ${(mo.days || []).map((cell) => {
              const cls = [
                "plan-cal-cell",
                !cell.inMonth ? "is-outside" : "",
                cell.isToday ? "is-today" : "",
                cell.actual ? "has-actual" : ""
              ].filter(Boolean).join(" ");
              const plannedHtml = cell.planned
                ? `<div class="plan-cal-planned">${esc(cell.planned.name)}${cell.planned.distKm > 0 ? ` <span>(${fmtDec(cell.planned.distKm)} km)</span>` : ""}</div>`
                : "";
              const actualHtml = cell.actual
                ? `<div class="plan-cal-actual">${cell.actual.isUnplannedDay ? "🏃 Realizado" : "✅ Feito"}: ${esc(cell.actual.distanceLabel)} (${esc(cell.actual.pace)})</div>`
                : (cell.planned?.relocatedTo
                    ? `<div class="plan-cal-reloc">↪ Feito em ${esc(cell.planned.relocatedTo)}</div>`
                    : (cell.planned && cell.isPast ? `<div class="plan-cal-missed">Não registrado</div>` : ""));
              return `
                <div class="${cls}">
                  <div class="plan-cal-day"><span>${cell.dayNum}</span>${cell.isToday ? `<span class="plan-status-badge is-today">Hoje</span>` : ""}</div>
                  ${plannedHtml}
                  ${actualHtml}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `).join("");
    } else {
      planEl.innerHTML = planWeeks.length === 0
        ? `<div class="empty-state"><strong>Sem treinos planejados</strong>Nenhum treino futuro encontrado no calendário do Intervals.icu.</div>`
        : planWeeks.map((wk) => `
            <div class="info-box" style="margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                <h4 style="margin:0;">${esc(wk.label)}${wk.isCurrent ? ` <span class="badge-week badge-current" style="margin-left:6px;">Atual</span>` : ""}</h4>
                <span class="tag-chip">${wk.workouts.length > 0 ? `${wk.completedKm > 0 ? `${fmtDec(wk.completedKm)} / ` : ""}${fmtDec(wk.totalKm)} km • ${wk.workouts.length} treinos` : "Sem planilha"}</span>
              </div>
              ${wk.workouts.length === 0
                ? `<div style="font-size:12px;color:var(--muted);padding:4px 0;">Sem treinos planejados no Intervals.icu para esta semana.</div>`
                : `<div class="table-wrap"><table class="data-table">
                    <thead><tr><th>Dia</th><th>Treino</th><th>Distância</th><th>Ritmo-alvo &amp; Zona</th></tr></thead>
                    <tbody>
                      ${wk.workouts.map((wo) => {
                        const zTip = getWorkoutPaceZoneAdvice(wo.name, zones, "green") || "-";
                        const isHighlighted = highlightWorkout && wo.dateISO === highlightWorkout.dateISO && wo.name === highlightWorkout.name;
                        const isPast = Boolean(wo.dateISO && wo.dateISO < todayISO);
                        const rowClass = isHighlighted
                          ? (highlightIsToday ? "plan-row-today" : "plan-row-next")
                          : (isPast ? "plan-row-past" : "");
                        const badgeHtml = isHighlighted
                          ? `<span class="plan-status-badge ${highlightIsToday ? "is-today" : "is-next"}">${highlightIsToday ? "Hoje" : "Próximo"}</span>`
                          : "";
                        const execBadgeHtml = renderExecBadge(wo);
                        return `
                          <tr class="${rowClass}">
                            <td style="white-space:nowrap;"><strong>${esc(wo.dayShort)}</strong> • ${esc(wo.dateBR)}</td>
                            <td>
                              <div class="plan-workout-head"><strong>${esc(wo.name)}</strong>${badgeHtml}</div>
                              ${execBadgeHtml ? `<div style="margin-top:3px;">${execBadgeHtml}</div>` : ""}
                              ${wo.description ? `<div style="font-size:11px;color:var(--muted);margin-top:2px;">${esc(wo.description)}</div>` : ""}
                            </td>
                            <td style="white-space:nowrap;">${wo.distKm > 0 ? `${fmtDec(wo.distKm)} km` : "-"}</td>
                            <td style="font-size:11.5px;color:var(--primary);">${esc(zTip)}</td>
                          </tr>
                        `;
                      }).join("")}
                    </tbody>
                  </table></div>`
              }
              ${(wk.extraRuns || []).length > 0
                ? `<div style="font-size:11px;color:var(--muted);margin-top:6px;">🏃 Corrida(s) em dia fora da planilha nesta semana: ${wk.extraRuns.map((er) => `<strong>${esc(er.dayShort)} ${esc(er.dateBR)}</strong> (${esc(er.distanceLabel)} • ${esc(er.pace)})`).join(" • ")}</div>`
                : ""}
            </div>
          `).join("");
    }
  }
}

// --- RENDER: TÊNIS & VIDA ÚTIL (P1.4) ---
function renderShoesSection(data) {
  const rot = data.shoeRotation || {};
  document.getElementById("shoeWeekBadge").textContent = `${rot.isNextWeek ? "Próxima Semana: " : "Semana: "}${rot.weekLabel || "-"}`;
  document.getElementById("shoeHighlightBox").innerHTML = rot.highlight
    ? `<strong>${esc(rot.highlight.label)}:</strong> 👟 ${esc(rot.highlight.shoe)} para <strong>${esc(rot.highlight.workoutName)}</strong> (${esc(rot.highlight.reason)})`
    : "Sem treinos de corrida na janela.";

  const zones = data.athleteConfig?.trainingZones || [];
  document.getElementById("shoeScheduleGrid").innerHTML = (rot.schedule || []).map((it) => {
    const zTip = getWorkoutPaceZoneAdvice(it.workoutName, zones, "green");
    return `
    <div class="shoe-item${it.isToday ? " is-today" : ""}">
      <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted);font-weight:700;">
        <span>${esc(it.dayShort)} • ${esc(it.dateBR)}</span>
        <span>${it.isToday ? "HOJE" : `${fmtDec(it.distKm)} km`}</span>
      </div>
      <div style="font-size:11px;color:#cbd5e1;margin:3px 0;">${esc(it.workoutName)}</div>
      <div style="font-size:13px;font-weight:800;color:#fff;">👟 ${esc(it.shoe)}</div>
      <div style="font-size:10px;color:var(--primary);">${esc(it.reason)}</div>
      ${zTip ? `<div style="font-size:10px;color:var(--accent);margin-top:3px;">🎯 ${esc(zTip)}</div>` : ""}
    </div>
  `;
  }).join("");

  const overridesMap = readLS(KEYS.shoeOverrides, {});
  const computedShoes = computeShoeAccumulatedKm({
    shoes: data.shoeCatalogWithWear || [],
    runs: data.allTrackedRuns || data.recentActivities || [],
    overridesMap,
    snapshotDateISO: data.shoeSnapshotDateISO || "2026-12-13"
  });

  document.getElementById("shoeWearGrid").innerHTML = computedShoes.map((s) => {
    const cls = s.status === "danger" ? "danger" : (s.status === "warn" ? "warn" : "");
    const kmStr = s.totalKm.toFixed(1).replace(".", ",");
    const alertBadge = s.status === "danger"
      ? `<span class="tag-chip warn" style="margin-top:4px;">Limite atingido (${s.maxKm} km)</span>`
      : (s.status === "warn" ? `<span class="tag-chip warn" style="margin-top:4px;">Perto da troca (alerta ${s.warnKm} km)</span>` : "");
    return `
      <div class="shoe-item">
        <div style="font-size:13px;font-weight:800;color:#fff;">${esc(s.name)}</div>
        <div style="font-size:10px;color:var(--muted);margin-top:2px;">${esc(s.rule)}</div>
        <div class="wear-bar-track"><div class="wear-bar-fill ${cls}" style="width:${s.pct}%;"></div></div>
        <div style="font-size:11px;color:${s.status !== "ok" ? "var(--warning)" : "#cbd5e1"};">
          ${kmStr} / ${s.maxKm} km (${s.pct}% • alerta ${s.warnKm} km)
        </div>
        ${alertBadge}
      </div>
    `;
  }).join("");
}

// --- RENDER: MUSCULAÇÃO A/B/C (SOMENTE FICHA DO QUE FAZER EM CADA DIA) ---
function renderGymSection(data) {
  const gym = data.athleteConfig?.gym;
  if (!gym) return;
  document.getElementById("metaGym").textContent = `Atualizado em ${data.athleteConfig.updatedLabel} • A-B-C-A-B`;

  const renderSheet = (seriesKey) => {
    appState.gymSeries = seriesKey;
    document.querySelectorAll("#gymSeriesPills .tab-pill").forEach((b) => b.classList.toggle("active", b.getAttribute("data-series") === seriesKey));
    const w = gym.workouts[seriesKey] || gym.workouts.A;
    document.getElementById("gymSheetContent").innerHTML = `
      <div class="info-box">
        <h4>${esc(w.title)}</h4>
        ${w.note ? `<p style="font-size:12px; color:var(--gold); margin-bottom:8px;">💡 ${esc(w.note)}</p>` : ""}
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Exercício</th><th>Séries / Reps</th></tr></thead>
            <tbody>
              ${w.exercises.map((ex) => `<tr><td><strong>${esc(ex.name)}</strong></td><td>${esc(ex.target)}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
        ${w.conditionalBlock ? `
          <div style="margin-top:10px;padding:10px;border:1px dashed rgba(251,191,36,0.45);border-radius:8px;background:rgba(245,158,11,0.06);">
            <div style="font-size:11.5px;font-weight:800;color:var(--gold);margin-bottom:6px;">${esc(w.conditionalBlock.title)}</div>
            <table class="data-table">
              <tbody>${w.conditionalBlock.exercises.map((e) => `<tr><td>${esc(e.name)}</td><td>${esc(e.target)}</td></tr>`).join("")}</tbody>
            </table>
          </div>
        ` : ""}
      </div>
    `;
  };
  renderSheet(appState.gymSeries);
  document.querySelectorAll("#gymSeriesPills .tab-pill").forEach((btn) => {
    btn.onclick = () => renderSheet(btn.getAttribute("data-series"));
  });
}

// --- RENDER: CHECK-IN DIÁRIO, SUPLEMENTAÇÃO FIXA & ESTRATÉGIA GLOBAL ---
function renderHealthSection(data) {
  const checkins = readLS(KEYS.checkins, []);
  const morningCheckins = checkins.filter((c) =>
    c.sleepHours != null || c.fatigue != null || c.soreness != null || c.patellarPain != null || c.tibialPain != null || c.illness != null
  );
  const supps = data.athleteConfig?.supplements || [];
  const p = data.athleteConfig?.profile || {};

  document.getElementById("checkinSummaryBox").innerHTML = `
    <div class="info-box">
      <h4>📋 Histórico Recente do Check-in Rápido</h4>
      ${morningCheckins.length === 0 ? `<div class="empty-state"><strong>Sem check-ins ainda</strong>Use o botão "📋 Check-in 15s" no topo para registrar sono, fadiga (1–5), dor muscular, patela, tíbia, sintomas, cafeína e álcool.</div>` : `
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Data</th><th>Sono</th><th>Fadiga / Musc.</th><th>Patela / Tíbia</th><th>Sintomas</th><th>Cafeína / Álcool (ontem)</th></tr></thead>
          <tbody>
            ${morningCheckins.slice(-7).reverse().map((c) => {
              const yest = checkins.find((x) => x.dateISO === addDaysISO(c.dateISO, -1));
              const caf = yest?.caffeineMg != null ? yest.caffeineMg : c.caffeineMg;
              const yestHasAlc = Boolean(yest && (yest.alcoholCategory != null || yest.alcoholDoses != null));
              const curHasAlc = Boolean(c.alcoholCategory != null || c.alcoholDoses != null);
              const alcText = yestHasAlc
                ? formatAlcoholLabel(normalizeAlcoholCategory(yest.alcoholCategory, yest.alcoholDoses))
                : curHasAlc
                  ? formatAlcoholLabel(normalizeAlcoholCategory(c.alcoholCategory, c.alcoholDoses))
                  : "-";
              return `
              <tr>
                <td>${formatDM(c.dateISO)}</td>
                <td>${c.sleepHours ?? "-"}h</td>
                <td>${c.fatigue ?? "-"}/5 • ${c.soreness ?? "-"}/5</td>
                <td>${c.patellarPain ?? 0}/10 • ${c.tibialPain ?? 0}/10</td>
                <td>${c.illness ? "Sim" : "Não"}</td>
                <td>${caf != null ? `${caf} mg` : "-"} / ${esc(alcText)}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table></div>
      `}
    </div>
  `;

  document.getElementById("fixedSupplementsBox").innerHTML = `
    <div class="info-box">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">
        <h4 style="margin:0;">💊 Suplementação do Protocolo</h4>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Suplemento</th><th>Dose</th><th>Horário</th></tr></thead>
          <tbody>
            ${supps.map((s) => `
              <tr>
                <td><strong>${esc(s.product)}</strong></td>
                <td>${esc(s.dose)}</td>
                <td style="font-size:11px;color:#cbd5e1;">${esc(s.frequency)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("globalStrategyBox").innerHTML = `
    <div class="info-box">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">
        <h4 style="margin:0;">🧭 Estratégia Global: Treinos + Nutrição</h4>
        <span class="tag-chip">${p.weightKg || 75} kg • ${p.heightM || 1.69} m • ~${p.bodyFatPct || 17}% BF</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Área</th><th>Diretriz do Protocolo</th></tr></thead>
          <tbody>
            <tr><td><strong>Provas-Alvo</strong></td><td>Prova 10 km (31/12/2026 • Sub-53 / 5'14"/km no relógio), Meia Maratona de SP (04/04/2027 • Sub 2h00 / &lt; 5'41"/km) e Desafio 28 Praias (24/04/2027 • Trail 28 km).</td></tr>
            <tr><td><strong>Musculação (A-B-C-A-B)</strong></td><td>Seg/Qui (Série A), Ter/Sex (Série B — abdômen na sexta só sem longão no sábado) e Qua (Série C Pernas, sem corrida).</td></tr>
            <tr><td><strong>Corrida &amp; Proteção</strong></td><td>Esteira nos dias úteis com inclinação 0,5%–1,0% e rodízio de 7 tênis sem repetição na semana (foco em patela e tíbia).</td></tr>
            <tr><td><strong>Proteína &amp; Leite</strong></td><td>160 g/dia fixos (140g frango no almoço + 120g coxão mole no jantar + 30g Whey à noite) e 600 ml de leite semidesnatado nos dias úteis.</td></tr>
            <tr><td><strong>Metas Diárias Travadas</strong></td><td>Seg/Ter/Qui: 2.425 kcal (300g C) • Qua: 2.065 kcal (210g C) • Sex: até 3.000 kcal (410g C, escala pelo longão) • Sáb: até 2.855 kcal (385g C, escala pelo longão) • Dom: plano 1.925 kcal (teto 2.255 kcal) • 160g proteína/dia.</td></tr>
            <tr><td><strong>Suplementos Diários</strong></td><td>6 g de Creatina + UC-II (40 mg) no café; Vitamina D3 5.000 UI/K2 + Ômega-3 no almoço.</td></tr>
            <tr><td><strong>Hidratação</strong></td><td>3,2 a 3,5 L de água por dia (+ 500–650 ml/h e géis Z2+ nos longões).</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// --- RENDER PRINCIPAL ---
function applyDashboardData(data, { fromCache = false } = {}) {
  if (!data) return;
  appState.data = data;
  document.body.dataset.hasCache = "1";

  // Sincroniza check-ins e trocas de tênis vindos no payload único de /api/data (sem 2ª requisição)
  if (!fromCache && data.remoteSync?.configured) {
    if (Array.isArray(data.remoteSync.checkins)) {
      const mergedCheckins = mergeCheckinLists(readLS(KEYS.checkins, []), data.remoteSync.checkins);
      writeLS(KEYS.checkins, mergedCheckins);
    }
    if (data.remoteSync.shoeOverrides && typeof data.remoteSync.shoeOverrides === "object") {
      const mergedOverrides = { ...readLS(KEYS.shoeOverrides, {}), ...data.remoteSync.shoeOverrides };
      writeLS(KEYS.shoeOverrides, mergedOverrides);
    }
  }

  const syncText = document.getElementById("syncText");
  const syncStatus = document.getElementById("syncStatus");
  if (fromCache) {
    syncText.textContent = `Cache (${data.updatedAt || "-"}) • Atualizando...`;
    syncStatus.classList.add("is-stale");
  } else {
    syncText.textContent = data.syncMeta?.partialFailure
      ? `Parcial às ${data.updatedAt} (BRT)`
      : `Sincronizado às ${data.updatedAt} (BRT)`;
    syncStatus.classList.toggle("is-stale", Boolean(data.syncMeta?.partialFailure));
  }

  document.getElementById("headerSubtitle").textContent = `${data.athlete?.name || "Victor Rafael"} • ${data.date || "Horário de Brasília"}`;
  document.getElementById("metaConfigHoje").textContent = `Parâmetros atualizados em ${data.athleteConfig?.updatedLabel || "-"}`;
  document.getElementById("metaRunning").textContent = `Zonas e metas atualizadas em ${data.athleteConfig?.updatedLabel || "-"}`;

  renderExecutiveTop(data);
  renderChartsPanel(data);
  const protoSelected = data.dailyProtocol?.presets?.[appState.protoPreset] || data.dailyProtocol?.today;
  renderProtocol(protoSelected, appState.protoPreset === "today");
  renderRunningSection(data);
  renderShoesSection(data);
  renderGymSection(data);
  renderHealthSection(data);
}

function mergeCheckinLists(localArr = [], remoteArr = []) {
  const byDate = new Map();
  for (const item of localArr || []) {
    if (item?.dateISO) byDate.set(item.dateISO, { ...item });
  }
  for (const item of remoteArr || []) {
    if (!item?.dateISO) continue;
    const prev = byDate.get(item.dateISO) || {};
    byDate.set(item.dateISO, { ...prev, ...item });
  }
  return Array.from(byDate.values()).sort((a, b) => String(a.dateISO).localeCompare(String(b.dateISO)));
}

let pendingPinAction = null;

function openWritePinModal(errMsg = "") {
  const modal = document.getElementById("pinModal");
  const input = document.getElementById("pinInput");
  const errEl = document.getElementById("pinErrorMsg");
  if (!modal) return;
  if (errEl) {
    errEl.textContent = errMsg || "";
    errEl.style.display = errMsg ? "block" : "none";
  }
  if (input) input.value = "";
  modal.classList.add("open");
  setTimeout(() => input?.focus(), 40);
}

async function postAuthorizedJson(url, payload, { retryAfterPin = true } = {}) {
  const pin = readLS(KEYS.pin, "");
  const headers = { "Content-Type": "application/json" };
  if (pin) headers["x-bud-pin"] = pin;
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  if (res.status === 401 && retryAfterPin) {
    return new Promise((resolve) => {
      pendingPinAction = async () => {
        const nextRes = await postAuthorizedJson(url, payload, { retryAfterPin: false });
        if (nextRes?.status === 401) {
          openWritePinModal("PIN incorreto. Tente novamente.");
          return false;
        }
        resolve(nextRes);
        return true;
      };
      openWritePinModal(pin ? "PIN incorreto. Informe o PIN correto para gravar:" : "");
    });
  }
  let json = null;
  try { json = await res.json(); } catch {}
  return { ok: res.ok, status: res.status, json };
}

async function postRemoteSync(payload) {
  try {
    const out = await postAuthorizedJson("/api/checkins", payload);
    if (!out?.ok || !out.json) return null;
    const json = out.json;
    if (json?.configured && Array.isArray(json.checkins)) {
      const merged = mergeCheckinLists(readLS(KEYS.checkins, []), json.checkins);
      writeLS(KEYS.checkins, merged);
    }
    if (json?.configured && json.shoeOverrides) {
      writeLS(KEYS.shoeOverrides, { ...readLS(KEYS.shoeOverrides, {}), ...json.shoeOverrides });
    }
    if (appState.data) {
      writeLS(KEYS.apiCache, {
        ...appState.data,
        remoteSync: {
          configured: Boolean(json?.configured),
          checkins: readLS(KEYS.checkins, []),
          shoeOverrides: readLS(KEYS.shoeOverrides, {})
        }
      });
    }
    return json;
  } catch (err) {
    console.warn("Falha ao sincronizar com Supabase:", err);
    return null;
  }
}

async function loadDashboardData({ force = false } = {}) {
  const btn = document.getElementById("refreshBtn");
  const syncText = document.getElementById("syncText");
  if (btn) btn.classList.add("spinning");

  if (!force && document.body.dataset.hasCache !== "1") {
    const cached = readLS(KEYS.apiCache, null);
    if (cached && cached.success) applyDashboardData(cached, { fromCache: true });
  } else if (syncText) {
    syncText.textContent = "Atualizando...";
  }

  try {
    const url = force ? `/api/data?t=${Date.now()}` : "/api/data";
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !data.success) throw new Error(data?.error || "Falha na API");
    writeLS(KEYS.apiCache, data);
    applyDashboardData(data, { fromCache: false });
  } catch (err) {
    console.warn("Erro ao sincronizar:", err);
    document.getElementById("syncStatus").classList.add("is-stale");
    if (syncText) {
      syncText.textContent = document.body.dataset.hasCache === "1"
        ? `Sem rede • usando cache de ${appState.data?.syncMeta?.syncedAtBRT || "anterior"}`
        : "Falha ao conectar ao Intervals.icu • clique ↻";
    }
  } finally {
    if (btn) btn.classList.remove("spinning");
  }
}

function openConfirmEditModal({ title, fieldsHtml, getConfirmData, onConfirm }) {
  const modal = document.getElementById("actionModal");
  const titleEl = document.getElementById("actionModalTitle");
  const bodyEl = document.getElementById("actionModalBody");
  if (!modal || !bodyEl) return;

  titleEl.textContent = title;
  const renderStep1 = () => {
    bodyEl.innerHTML = `
      ${fieldsHtml}
      <div id="actionModalErr" style="color:var(--danger);font-size:11px;margin-top:6px;display:none;"></div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="actionCancelBtn">Cancelar</button>
        <button type="button" class="btn-primary" id="actionSaveStep1Btn">Salvar</button>
      </div>
    `;
    document.getElementById("actionCancelBtn").onclick = () => modal.classList.remove("open");
    document.getElementById("actionSaveStep1Btn").onclick = () => {
      const res = getConfirmData();
      if (res?.invalid) {
        const err = document.getElementById("actionModalErr");
        err.textContent = res.invalid;
        err.style.display = "block";
        return;
      }
      if (!res?.changed) {
        modal.classList.remove("open");
        return;
      }
      renderStep2(res);
    };
  };

  const renderStep2 = (res) => {
    bodyEl.innerHTML = `
      <div class="modal-confirm-box">${res.summaryText}</div>
      <div class="modal-actions">
        <button type="button" class="btn-secondary" id="actionBackBtn">Voltar</button>
        <button type="button" class="btn-primary" id="actionConfirmBtn">Confirmar e Gravar</button>
      </div>
    `;
    document.getElementById("actionBackBtn").onclick = renderStep1;
    document.getElementById("actionConfirmBtn").onclick = () => {
      modal.classList.remove("open");
      onConfirm(res.value);
    };
  };

  renderStep1();
  modal.classList.add("open");
}

function getProtocolCaffeineForDate(dateISO) {
  const presets = appState.data?.dailyProtocol?.presets || {};
  const dow = new Date(`${dateISO}T12:00:00Z`).getUTCDay();
  const preset = dow === 0 ? presets.sunday
    : dow === 3 ? presets.wednesday
    : dow === 5 ? presets.friday
    : dow === 6 ? presets.saturday
    : presets.double;
  const cafStr = preset?.dailyTotals?.caffeine || "";
  const m = String(cafStr).match(/~?(\d+)\s*mg/i);
  return m ? Number(m[1]) : 240;
}

function openCheckinModal() {
  const todayISO = appState.data?.todayISO || getNowBRT().todayISO;

  function renderCheckinForm(selectedISO) {
    const checkins = readLS(KEYS.checkins, []);
    const existing = checkins.find((c) => c.dateISO === selectedISO) || null;
    const yestISO = addDaysISO(selectedISO, -1);
    const existingYest = checkins.find((c) => c.dateISO === yestISO) || null;
    const yestCaf = existingYest && existingYest.caffeineMg != null
      ? existingYest.caffeineMg
      : getProtocolCaffeineForDate(yestISO);
    let selectedAlc = existingYest
      ? normalizeAlcoholCategory(existingYest.alcoholCategory, existingYest.alcoholDoses)
      : "none";

    const alcOptions = [
      { key: "none", label: "Não bebi" },
      { key: "light", label: "Leve (1-2 doses)" },
      { key: "moderate", label: "Moderado (3-4 doses)" },
      { key: "heavy", label: "Alto (5+ doses)" }
    ];

    document.getElementById("checkinModalBody").innerHTML = `
      <p style="margin:0 0 12px;font-size:0.84rem;color:var(--text-muted);">Preencha ao acordar: sono da noite passada, sensações de agora, cafeína e álcool de ontem.</p>
      <div class="form-grid">
        <div class="form-field"><label>Data</label><input type="date" id="chkDate" value="${esc(selectedISO)}"></div>
        <div class="form-field"><label>Sono (noite passada, horas)</label><input type="number" step="0.5" id="chkSleep" value="${existing?.sleepHours ?? ""}" placeholder="7.5"></div>
        <div class="form-field"><label>Fadiga agora (1–5)</label><input type="number" min="1" max="5" id="chkFatigue" value="${existing?.fatigue ?? 2}"></div>
        <div class="form-field"><label>Dor Muscular agora (1–5)</label><input type="number" min="1" max="5" id="chkSore" value="${existing?.soreness ?? 2}"></div>
        <div class="form-field"><label>Dor na Patela agora (0–10)</label><input type="number" min="0" max="10" id="chkKnee" value="${existing?.patellarPain ?? 0}"></div>
        <div class="form-field"><label>Dor na Tíbia agora (0–10)</label><input type="number" min="0" max="10" id="chkShin" value="${existing?.tibialPain ?? 0}"></div>
        <div class="form-field"><label>Sintomas agora</label><select id="chkIll"><option value="0" ${!existing?.illness ? "selected" : ""}>Não</option><option value="1" ${existing?.illness ? "selected" : ""}>Sim (gripe/febre/mal-estar)</option></select></div>
        <div class="form-field"><label>Cafeína ontem (mg)</label><input type="number" min="0" step="10" id="chkCaf" value="${esc(yestCaf)}" placeholder="ex: 240"></div>
        <div class="form-field" style="grid-column:1 / -1;">
          <label>Álcool ontem (ref. ${esc(formatDM(yestISO))})</label>
          <div class="alc-pill-group" id="chkAlcGroup">
            ${alcOptions.map((o) => `<button type="button" class="alc-pill-btn${selectedAlc === o.key ? " active" : ""}" data-alc="${o.key}">${o.label}</button>`).join("")}
          </div>
        </div>
      </div>
      <button type="button" class="btn-primary" id="saveCheckinBtn" style="width:100%;">Salvar Check-in e Atualizar Prontidão</button>
    `;

    document.getElementById("chkDate").onchange = (e) => {
      const nextDate = e.target.value || todayISO;
      renderCheckinForm(nextDate);
    };

    document.querySelectorAll("#chkAlcGroup .alc-pill-btn").forEach((btn) => {
      btn.onclick = () => {
        selectedAlc = btn.getAttribute("data-alc") || "none";
        document.querySelectorAll("#chkAlcGroup .alc-pill-btn").forEach((x) => x.classList.toggle("active", x === btn));
      };
    });

    document.getElementById("saveCheckinBtn").onclick = () => {
      const d = document.getElementById("chkDate").value || todayISO;
      const yest = addDaysISO(d, -1);
      const arr = readLS(KEYS.checkins, []);

      const prevToday = arr.find((c) => c.dateISO === d) || {};
      const nextToday = {
        ...prevToday,
        dateISO: d,
        sleepHours: Number(document.getElementById("chkSleep").value) || null,
        fatigue: Number(document.getElementById("chkFatigue").value) || 2,
        soreness: Number(document.getElementById("chkSore").value) || 2,
        patellarPain: Number(document.getElementById("chkKnee").value) || 0,
        tibialPain: Number(document.getElementById("chkShin").value) || 0,
        illness: document.getElementById("chkIll").value === "1"
      };

      const prevYest = arr.find((c) => c.dateISO === yest) || {};
      const nextYest = {
        ...prevYest,
        dateISO: yest,
        caffeineMg: document.getElementById("chkCaf").value !== "" ? Number(document.getElementById("chkCaf").value) : null,
        alcoholCategory: selectedAlc
      };
      delete nextYest.alcoholDoses;

      const updated = arr
        .filter((c) => c.dateISO !== d && c.dateISO !== yest)
        .concat([nextYest, nextToday])
        .sort((a, b) => String(a.dateISO).localeCompare(String(b.dateISO)));

      writeLS(KEYS.checkins, updated);
      document.getElementById("checkinModal").classList.remove("open");
      if (appState.data) {
        renderExecutiveTop(appState.data);
        renderChartsPanel(appState.data);
        renderHealthSection(appState.data);
      }
      postRemoteSync({ checkins: [nextYest, nextToday] }).then((res) => {
        if (res?.configured && appState.data) {
          renderExecutiveTop(appState.data);
          renderChartsPanel(appState.data);
          renderHealthSection(appState.data);
        }
      });
    };
  }

  renderCheckinForm(todayISO);
  document.getElementById("checkinModal").classList.add("open");
}

// --- IMPORTADOR PDF #Correr#Viver (LAZY-LOAD pdf.js + TELA DE CONFERÊNCIA OBRIGATÓRIA) ---
let pdfjsLibPromise = null;
async function loadPdfJsLazy() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs").then((lib) => {
      if (lib.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
      }
      return lib;
    });
  }
  return pdfjsLibPromise;
}

async function extractTextItemsFromPdfFile(file) {
  const pdfjsLib = await loadPdfJsLazy();
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const page = await pdf.getPage(1);
  const [content, opList] = await Promise.all([
    page.getTextContent(),
    page.getOperatorList()
  ]);
  const items = (content.items || [])
    .filter((it) => it && typeof it.str === "string" && it.str.trim())
    .map((it) => ({
      str: it.str,
      x: Number(it.transform?.[4] ?? 0),
      y: Number(it.transform?.[5] ?? 0),
      width: Number(it.width ?? 0),
      height: Number(it.height ?? 0)
    }));
  const { rowBoundsY, colBoundsX } = extractGridGeometryFromOperatorList(opList, pdfjsLib.OPS || {});
  return { items, rowBoundsY, colBoundsX };
}

let pdfImportState = {
  meta: null,
  rows: [],
  editingIdx: null,
  submitting: false
};

function renderPdfImportModal() {
  const bodyEl = document.getElementById("pdfImportModalBody");
  if (!bodyEl) return;
  const { meta, rows, editingIdx, submitting } = pdfImportState;
  const selectedRows = rows.filter((r) => r.selected);
  const blockingRows = selectedRows.filter((r) => r.needsConfirmation);

  const summaryHtml = `
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:rgba(15,23,42,0.65);border:1px solid var(--border);">
      <div style="font-size:12px;color:#e2e8f0;">
        <strong>${esc(meta?.monthName || "Planilha")} ${esc(meta?.year || "")}</strong>
        • Período: <strong>${esc(meta?.startBR || "-")} a ${esc(meta?.endBR || "-")}</strong>
        • ${rows.length} treinos lidos (${selectedRows.length} selecionados)
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${blockingRows.length > 0
          ? `<span class="tag-chip warn">⚠️ ${blockingRows.length} prova(s) aguardando distância</span>`
          : `<span class="tag-chip green">✅ Pronto para envio</span>`}
      </div>
    </div>
  `;

  const tableRowsHtml = rows.map((r, idx) => {
    const statusChip = r.needsConfirmation
      ? `<span class="tag-chip warn">⚠️ Confirmar</span>`
      : (r.syncAction === "update"
          ? `<span class="tag-chip" style="color:var(--gold);border-color:rgba(251,191,36,0.45);">🔄 Atualiza existente</span>`
          : `<span class="tag-chip green">✨ Novo</span>`);

    const blocksHtml = (r.blocks || []).map((b) => `<span class="pdf-block-pill">${esc(b)}</span>`).join("");
    const kmTxt = r.estimatedKm > 0 ? `${fmtDec(r.estimatedKm)} km` : "-";

    const racePromptHtml = r.isRacePlaceholder && r.needsConfirmation
      ? `<div class="pdf-inline-race">
           <span style="font-size:10.5px;color:var(--warning);font-weight:700;">Distância da prova (km):</span>
           <input type="number" step="0.1" min="1" max="50" id="raceKmInput_${idx}" placeholder="ex: 10">
           <button type="button" class="btn-secondary pdf-apply-race-btn" data-idx="${idx}" style="padding:3px 8px;font-size:10.5px;">Aplicar</button>
         </div>`
      : "";

    const warningsHtml = (r.warnings || []).length > 0
      ? `<div style="font-size:10.5px;color:var(--warning);margin-top:4px;">${r.warnings.map((w) => `⚠️ ${esc(w)}`).join("<br>")}</div>`
      : "";

    const editBoxHtml = editingIdx === idx
      ? `<div class="pdf-inline-edit-box">
           <div style="margin-bottom:5px;">
             <label style="font-size:10px;color:var(--muted);display:block;margin-bottom:2px;">Título do treino</label>
             <input type="text" id="pdfEditName_${idx}" value="${esc(r.name)}">
           </div>
           <div style="margin-bottom:6px;">
             <label style="font-size:10px;color:var(--muted);display:block;margin-bottom:2px;">Sintaxe Intervals.icu / Garmin</label>
             <textarea rows="5" id="pdfEditDesc_${idx}">${esc(r.description)}</textarea>
           </div>
           <div style="display:flex;gap:6px;justify-content:flex-end;">
             <button type="button" class="btn-secondary pdf-cancel-edit-btn" style="padding:3px 8px;font-size:10.5px;">Cancelar</button>
             <button type="button" class="btn-primary pdf-save-edit-btn" data-idx="${idx}" style="padding:3px 10px;font-size:10.5px;">Salvar linha</button>
           </div>
         </div>`
      : "";

    return `
      <tr class="${r.needsConfirmation ? "row-warn" : ""}">
        <td style="width:28px;"><input type="checkbox" class="pdf-row-chk" data-idx="${idx}" ${r.selected ? "checked" : ""}></td>
        <td style="white-space:nowrap;"><strong>${esc(r.dayShort)} ${esc(r.dateBR)}</strong></td>
        <td style="color:#cbd5e1;white-space:pre-line;font-size:11px;min-width:130px;">${esc(r.rawText)}</td>
        <td>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
            <strong style="color:#fff;">${esc(r.name)}</strong>
            <div style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;">
              <span style="font-size:10.5px;color:var(--accent);font-weight:700;">${esc(kmTxt)}</span>
              <button type="button" class="edit-inline-btn pdf-open-edit-btn" data-idx="${idx}" title="Editar treino">✏️</button>
            </div>
          </div>
          <div style="margin-top:4px;">${blocksHtml}</div>
          ${racePromptHtml}
          ${warningsHtml}
          ${editBoxHtml}
        </td>
        <td style="white-space:nowrap;">
          ${statusChip}
          ${r.existingName ? `<div style="font-size:9.5px;color:var(--muted);margin-top:3px;">Atual: ${esc(r.existingName)}</div>` : ""}
        </td>
      </tr>
    `;
  }).join("");

  bodyEl.innerHTML = `
    ${summaryHtml}
    <div class="table-wrap" style="max-height:52vh;overflow-y:auto;">
      <table class="pdf-preview-table">
        <thead>
          <tr>
            <th><input type="checkbox" id="pdfToggleAllChk" ${selectedRows.length === rows.length && rows.length > 0 ? "checked" : ""}></th>
            <th>Data</th>
            <th>Original no PDF</th>
            <th>Como vai para o Garmin (Intervals.icu)</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${tableRowsHtml}</tbody>
      </table>
    </div>
    <div id="pdfImportFeedback" style="font-size:11.5px;margin-top:8px;display:none;"></div>
    <div class="modal-actions" style="margin-top:12px;">
      <button type="button" class="btn-secondary" id="pdfCancelImportBtn">Cancelar</button>
      <button type="button" class="btn-primary" id="pdfConfirmImportBtn" ${selectedRows.length === 0 || blockingRows.length > 0 || submitting ? "disabled" : ""}>
        ${submitting ? "Enviando..." : `Enviar ${selectedRows.length} Treino(s) para Intervals.icu & Garmin`}
      </button>
    </div>
  `;

  document.getElementById("pdfCancelImportBtn").onclick = () => {
    document.getElementById("pdfImportModal").classList.remove("open");
  };
  document.getElementById("pdfToggleAllChk")?.addEventListener("change", (e) => {
    const checked = e.target.checked;
    pdfImportState.rows.forEach((r) => { r.selected = checked; });
    renderPdfImportModal();
  });
  bodyEl.querySelectorAll(".pdf-row-chk").forEach((chk) => {
    chk.addEventListener("change", () => {
      const idx = Number(chk.getAttribute("data-idx"));
      pdfImportState.rows[idx].selected = chk.checked;
      renderPdfImportModal();
    });
  });
  bodyEl.querySelectorAll(".pdf-apply-race-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-idx"));
      const val = document.getElementById(`raceKmInput_${idx}`)?.value;
      const kmNum = Number(String(val || "").replace(",", "."));
      if (!Number.isFinite(kmNum) || kmNum <= 0) return;
      const built = buildRaceWorkout(kmNum);
      Object.assign(pdfImportState.rows[idx], built);
      renderPdfImportModal();
    });
  });
  bodyEl.querySelectorAll(".pdf-open-edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-idx"));
      pdfImportState.editingIdx = pdfImportState.editingIdx === idx ? null : idx;
      renderPdfImportModal();
    });
  });
  bodyEl.querySelectorAll(".pdf-cancel-edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      pdfImportState.editingIdx = null;
      renderPdfImportModal();
    });
  });
  bodyEl.querySelectorAll(".pdf-save-edit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-idx"));
      const nextName = (document.getElementById(`pdfEditName_${idx}`)?.value || "").trim();
      const nextDesc = (document.getElementById(`pdfEditDesc_${idx}`)?.value || "").trim();
      if (nextName) pdfImportState.rows[idx].name = nextName;
      if (nextDesc) pdfImportState.rows[idx].description = nextDesc;
      pdfImportState.rows[idx].needsConfirmation = false;
      pdfImportState.rows[idx].warnings = [];
      pdfImportState.editingIdx = null;
      renderPdfImportModal();
    });
  });

  document.getElementById("pdfConfirmImportBtn")?.addEventListener("click", async () => {
    const toSend = pdfImportState.rows
      .filter((r) => r.selected && !r.needsConfirmation)
      .map((r) => ({
        dateISO: r.dateISO,
        startTime: r.startTime,
        name: r.name,
        description: r.description
      }));
    if (toSend.length === 0) return;
    pdfImportState.submitting = true;
    renderPdfImportModal();
    try {
      const out = await postAuthorizedJson("/api/workouts-import", { mode: "import", workouts: toSend });
      pdfImportState.submitting = false;
      renderPdfImportModal();
      const fb = document.getElementById("pdfImportFeedback");
      if (out?.ok && out.json) {
        const { created = 0, updated = 0, failed = 0 } = out.json;
        if (fb) {
          fb.style.display = "block";
          fb.style.color = failed > 0 ? "var(--warning)" : "var(--accent)";
          fb.textContent = `✅ Concluído: ${created} criado(s), ${updated} atualizado(s)${failed > 0 ? `, ${failed} falha(s)` : ""}. Os próximos 7 dias sincronizam automaticamente com o Garmin.`;
        }
        await loadDashboardData({ force: true });
      } else if (fb) {
        fb.style.display = "block";
        fb.style.color = "var(--danger)";
        fb.textContent = `Erro ao enviar: ${out?.json?.error || "falha na API"}`;
      }
    } catch (err) {
      pdfImportState.submitting = false;
      renderPdfImportModal();
      const fb = document.getElementById("pdfImportFeedback");
      if (fb) {
        fb.style.display = "block";
        fb.style.color = "var(--danger)";
        fb.textContent = `Erro ao enviar: ${err.message}`;
      }
    }
  });
}

async function handlePdfPlanFile(file) {
  const statusEl = document.getElementById("pdfImportStatus");
  if (!file) return;
  if (statusEl) {
    statusEl.style.display = "inline";
    statusEl.style.color = "var(--primary)";
    statusEl.textContent = "Lendo PDF...";
  }
  try {
    const { items, rowBoundsY, colBoundsX } = await extractTextItemsFromPdfFile(file);
    const parsed = parsePdfTextItemsToPlan(items, {
      referenceDateISO: appState.data?.todayISO || getNowBRT().todayISO,
      rowBoundsY,
      colBoundsX
    });
    if (!parsed.ok || parsed.workouts.length === 0) {
      if (statusEl) {
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = parsed.error || "Nenhum treino encontrado no PDF.";
      }
      return;
    }

    // Dry-run preview contra o calendário atual do Intervals.icu (somente leitura)
    let previewMap = new Map();
    try {
      const pRes = await fetch("/api/workouts-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preview",
          workouts: parsed.workouts.map((w) => ({ dateISO: w.dateISO, name: w.name }))
        })
      });
      if (pRes.ok) {
        const pJson = await pRes.json();
        for (const it of pJson.items || []) previewMap.set(it.dateISO, it);
      }
    } catch {}

    pdfImportState = {
      meta: parsed.meta,
      editingIdx: null,
      submitting: false,
      rows: parsed.workouts.map((w) => {
        const prev = previewMap.get(w.dateISO);
        return {
          ...w,
          selected: true,
          syncAction: prev?.action || "create",
          existingName: prev?.existingName || null
        };
      })
    };

    if (statusEl) statusEl.style.display = "none";
    renderPdfImportModal();
    document.getElementById("pdfImportModal").classList.add("open");
  } catch (err) {
    console.warn("Erro ao ler PDF:", err);
    if (statusEl) {
      statusEl.style.color = "var(--danger)";
      statusEl.textContent = `Falha ao ler PDF: ${err.message || "arquivo inválido"}`;
    }
  }
}

// --- INICIALIZAÇÃO ---
window.addEventListener("DOMContentLoaded", () => {
  let currentSection = "secHoje";
  let currentRunTab = "challenges";

  function setRunTab(t) {
    currentRunTab = t || "challenges";
    document.querySelectorAll("#runningTabs .tab-pill").forEach((x) => {
      x.classList.toggle("active", x.getAttribute("data-runtab") === currentRunTab);
    });
    document.getElementById("runTabChallenges").style.display = currentRunTab === "challenges" ? "block" : "none";
    document.getElementById("runTabOverview").style.display = currentRunTab === "overview" ? "block" : "none";
    document.getElementById("runTabActivities").style.display = currentRunTab === "activities" ? "block" : "none";
    document.getElementById("runTabVolume").style.display = currentRunTab === "volume" ? "block" : "none";
    const planTabEl = document.getElementById("runTabPlan");
    if (planTabEl) planTabEl.style.display = currentRunTab === "plan" ? "block" : "none";
    document.querySelectorAll(".nav-subitem").forEach((x) => {
      x.classList.toggle("active", currentSection === "secCorrida" && x.getAttribute("data-runtab") === currentRunTab);
    });
  }

  function navigateTo(sectionId, runTabKey = null) {
    currentSection = sectionId || "secHoje";
    document.querySelectorAll(".app-section").forEach((sec) => {
      sec.classList.toggle("is-active-section", sec.id === currentSection);
    });
    document.querySelectorAll(".nav-item[data-section]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-section") === currentSection);
    });
    const corridaGroup = document.getElementById("navCorridaGroup");
    const corridaBtn = document.getElementById("navCorridaBtn");
    if (currentSection === "secCorrida") {
      corridaGroup?.classList.add("is-open");
      corridaBtn?.setAttribute("aria-expanded", "true");
      setRunTab(runTabKey || currentRunTab);
    } else {
      document.querySelectorAll(".nav-subitem").forEach((x) => x.classList.remove("active"));
    }
    const volBanner = document.getElementById("volumeAlertsBanner");
    if (volBanner && !volBanner.closest(".app-section")) {
      volBanner.style.display = (currentSection === "secHoje" && volBanner.innerHTML.trim()) ? "flex" : "none";
    }
    document.body.classList.remove("sidebar-open");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // Tabs PMC
  document.querySelectorAll("#pmcModeTabs .tab-pill").forEach((b) => {
    b.addEventListener("click", () => {
      appState.pmcMode = b.getAttribute("data-pmc");
      document.querySelectorAll("#pmcModeTabs .tab-pill").forEach((x) => x.classList.toggle("active", x === b));
      if (appState.data) renderChartsPanel(appState.data);
    });
  });

  // Tabs Protocolo Nutrição
  document.querySelectorAll("#protoPills .tab-pill").forEach((b) => {
    b.addEventListener("click", () => {
      const key = b.getAttribute("data-preset");
      const proto = appState.data?.dailyProtocol?.presets?.[key];
      if (!proto) return;
      appState.protoPreset = key;
      document.querySelectorAll("#protoPills .tab-pill").forEach((x) => x.classList.toggle("active", x === b));
      renderProtocol(proto, key === "today");
    });
  });

  // Tabs Corrida (pílulas internas)
  document.querySelectorAll("#runningTabs .tab-pill").forEach((b) => {
    b.addEventListener("click", () => setRunTab(b.getAttribute("data-runtab")));
  });

  // Alternador Lista Semanal | Grade do Mês na Planilha de Treinos
  document.querySelectorAll("#planViewToggle .tab-pill").forEach((b) => {
    b.addEventListener("click", () => {
      appState.planView = b.getAttribute("data-planview") || "list";
      if (appState.data) renderRunningSection(appState.data);
    });
  });

  // Filtro "Ver RPs" na Tabela de Atividades (volta para página 1 ao ligar/desligar)
  document.getElementById("activitiesFilterPrBtn")?.addEventListener("click", () => {
    appState.activitiesOnlyPRs = !appState.activitiesOnlyPRs;
    appState.activitiesPage = 1;
    if (appState.data) renderRunningSection(appState.data);
  });

  // Navegação 6 em 6 meses no card Volume Mensal
  document.getElementById("monthlyPrevBtn")?.addEventListener("click", () => {
    appState.monthlyHistoryPage += 1;
    if (appState.data) renderRunningSection(appState.data);
  });
  document.getElementById("monthlyNextBtn")?.addEventListener("click", () => {
    if (appState.monthlyHistoryPage > 0) {
      appState.monthlyHistoryPage -= 1;
      if (appState.data) renderRunningSection(appState.data);
    }
  });

  // Navegação Sidebar Desktop & Mobile (Corrida apenas abre/fecha o submenu)
  document.getElementById("navCorridaBtn")?.addEventListener("click", () => {
    const grp = document.getElementById("navCorridaGroup");
    const btn = document.getElementById("navCorridaBtn");
    const nextOpen = !grp?.classList.contains("is-open");
    grp?.classList.toggle("is-open", nextOpen);
    btn?.setAttribute("aria-expanded", String(nextOpen));
  });

  document.querySelectorAll(".nav-item[data-section]").forEach((btn) => {
    if (btn.id === "navCorridaBtn") return;
    btn.addEventListener("click", () => navigateTo(btn.getAttribute("data-section")));
  });

  document.querySelectorAll(".nav-subitem[data-section][data-runtab]").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.getAttribute("data-section"), btn.getAttribute("data-runtab")));
  });

  document.getElementById("mobileMenuBtn")?.addEventListener("click", () => {
    document.body.classList.toggle("sidebar-open");
  });
  document.getElementById("sidebarBackdrop")?.addEventListener("click", () => {
    document.body.classList.remove("sidebar-open");
  });

  // Importador PDF na Planilha de Treinos (clique + drag-and-drop)
  const pdfInput = document.getElementById("pdfPlanFileInput");
  const pdfDropZone = document.getElementById("pdfDropZone");
  document.getElementById("importPdfBtn")?.addEventListener("click", () => {
    if (pdfInput) {
      pdfInput.value = "";
      pdfInput.click();
    }
  });
  pdfInput?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) handlePdfPlanFile(f);
  });
  if (pdfDropZone) {
    pdfDropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      pdfDropZone.classList.add("drag-over");
    });
    pdfDropZone.addEventListener("dragleave", () => pdfDropZone.classList.remove("drag-over"));
    pdfDropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      pdfDropZone.classList.remove("drag-over");
      const f = e.dataTransfer?.files?.[0];
      if (f) handlePdfPlanFile(f);
    });
  }
  document.getElementById("closePdfImportBtn")?.addEventListener("click", () => {
    document.getElementById("pdfImportModal").classList.remove("open");
  });

  // Modais e botões de topo
  document.getElementById("openCheckinBtn").addEventListener("click", openCheckinModal);
  document.getElementById("openCheckinFromSecBtn")?.addEventListener("click", openCheckinModal);
  document.getElementById("checkinPendingBadge")?.addEventListener("click", openCheckinModal);
  document.getElementById("closeCheckinBtn").addEventListener("click", () => document.getElementById("checkinModal").classList.remove("open"));
  document.getElementById("closeActionModalBtn")?.addEventListener("click", () => document.getElementById("actionModal").classList.remove("open"));
  document.getElementById("actionModal")?.addEventListener("click", (e) => {
    if (e.target.id === "actionModal") e.target.classList.remove("open");
  });
  document.getElementById("scrollGymBtn").addEventListener("click", () => {
    appState.gymSeries = getDefaultGymSeries();
    if (appState.data) renderGymSection(appState.data);
    navigateTo("secMusculacao");
  });
  document.getElementById("quickRunBtn")?.addEventListener("click", () => navigateTo("secCorrida", "plan"));
  document.getElementById("refreshBtn").addEventListener("click", () => loadDashboardData({ force: true }));
  document.getElementById("closePinBtn")?.addEventListener("click", () => {
    pendingPinAction = null;
    document.getElementById("pinModal").classList.remove("open");
  });
  document.getElementById("submitPinBtn").addEventListener("click", async () => {
    const val = (document.getElementById("pinInput").value || "").trim();
    if (!val) return;
    writeLS(KEYS.pin, val);
    if (pendingPinAction) {
      const action = pendingPinAction;
      const ok = await action();
      if (ok) {
        pendingPinAction = null;
        document.getElementById("pinModal").classList.remove("open");
      }
      return;
    }
    document.getElementById("pinModal").classList.remove("open");
  });
  document.getElementById("pinInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById("submitPinBtn")?.click();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.getElementById("checkinModal").classList.remove("open");
      document.getElementById("actionModal")?.classList.remove("open");
      document.getElementById("pdfImportModal")?.classList.remove("open");
      document.getElementById("pinModal")?.classList.remove("open");
      pendingPinAction = null;
      document.body.classList.remove("sidebar-open");
    }
  });

  navigateTo("secHoje");
  loadDashboardData();
});
