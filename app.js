import { getNowBRT, formatDM, formatDMY, getWeekBoundsMonSun } from "/lib/brtDate.js";
import { evaluateReadiness } from "/lib/readinessEngine.js";
import { computeShoeAccumulatedKm } from "/lib/runningEngine.js";
import { bindChartTooltips, buildBarChartHTML, buildLineChartHTML } from "/lib/charts.js";

const KEYS = {
  apiCache: "bud_run_api_cache_v6",
  privacy: "bud_run_privacy_v1",
  pin: "bud_run_pin_v1",
  checkins: "bud_run_checkins_v1",
  shoeOverrides: "bud_run_shoe_overrides_v1",
  shoeMissingInit: "bud_run_shoe_missing_init_v1"
};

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
  gymSeries: getDefaultGymSeries()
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

  // Reavalia prontidão combinando API + check-in de hoje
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
    tomorrowWorkout: data.nextWorkout,
    checkinToday,
    profileRhrFallback: data.athlete?.restingHrProfileBpm || 54
  });
  appState.latestReadiness = readiness;

  // Card 1: Prontidão (3 linhas curtas)
  const cardR = document.getElementById("cardReadiness");
  cardR.className = `exec-card sem-${readiness.semaphore}`;
  const semIcons = { green: "🟢 Liberado", yellow: "🟡 Atenção", red: "🔴 Segura hoje" };
  const badgeEl = document.getElementById("readinessBadge");
  badgeEl.className = `sem-badge ${readiness.semaphore}`;
  badgeEl.textContent = semIcons[readiness.semaphore] || "Atenção";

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
  const doc = data.loadSummary?.methodologyDoc || {};
  const rhrDetail = readiness.rhrIsToday
    ? `${readiness.rhrToday} bpm hoje (${readiness.rhrRefDateBR}, habitual ${readiness.rhrBaseline} bpm)`
    : (readiness.lastKnownRhr
        ? `${readiness.lastKnownRhr.value} bpm em ${readiness.lastKnownRhr.dateBR} (habitual ${readiness.rhrBaseline} bpm)`
        : `Sem histórico recente (habitual ${readiness.rhrBaseline} bpm)`);
  document.getElementById("readinessTechDetails").innerHTML = `
    <strong>Batimento em repouso:</strong> <span class="sensitive-val">${esc(rhrDetail)}</span><br>
    <strong>Recomendação:</strong> ${esc(readiness.actionRecommendation)}<br>
    <strong>Carga por ritmo (rTSS):</strong> Base 42d ${cal.ctl}, Cansaço 7d ${cal.atl}, Saldo ${cal.tsb > 0 ? "+" : ""}${cal.tsb}, Relação ${cal.acwr ?? "-"}<br>
    <strong>Bruto Intervals (HRSS):</strong> CTL ${raw.ctl ?? 0}, ATL ${raw.atl ?? 0}, TSB ${raw.tsb ?? 0}<br>
    <strong>Cálculo de carga:</strong> ${esc(doc.formulaCTL || "")} • ${esc(doc.formulaATL || "")}<br>
    <strong>Fuso:</strong> America/Sao_Paulo (UTC-3)
  `;

  // Card 2: Treino & Foco (3 linhas curtas)
  const w = data.todayWorkout || {};
  const phase = data.periodization?.activePhase;
  document.getElementById("workoutPhaseTag").textContent = data.periodization?.currentWeekOf16 > 0
    ? `Sem ${data.periodization.currentWeekOf16}/16`
    : `${phase?.label || "Pré-ciclo"}`;
  document.getElementById("workoutName").textContent = w.name || "Descanso de Corrida";

  const curWeeks = data.volumeStats?.currentMonth?.weeks || [];
  const nextWeeks = data.volumeStats?.nextMonth?.weeks || [];
  const allW = [...curWeeks, ...nextWeeks];
  const activeW = allW.find((wk) => wk.status === "in_progress") || curWeeks[curWeeks.length - 1];
  const plannedNextW = allW.find((wk) => wk.status === "planned");

  const shoeText = w.recommendedShoe
    ? ` • Tênis: ${w.recommendedShoe.shoe}`
    : (data.shoeRotation?.highlight ? ` • Próx. (${data.shoeRotation.highlight.dayShort}): ${data.shoeRotation.highlight.shoe}` : "");
  const isRest = /descanso/i.test(w.name || "");
  document.getElementById("workoutAction").textContent = isRest
    ? (data.nextWorkout ? `Amanhã (${data.nextWorkout.dateBR}): ${data.nextWorkout.name}${shoeText}.` : "Descanso programado de corrida.")
    : `${w.distance || "-"} (${w.duration || "-"})${w.warmup ? ` • ${w.warmup}` : ""}${shoeText}.`;

  const alerts = data.volumeStats?.progressionAlerts || [];
  const wWarnEl = document.getElementById("workoutWarn");
  if (alerts.length > 0) {
    wWarnEl.style.display = "block";
    wWarnEl.textContent = `Atenção: ${alerts[0].message}`;
  } else {
    wWarnEl.style.display = "none";
  }

  document.getElementById("workoutTechDetails").innerHTML = `
    <strong>Treino de hoje:</strong> ${esc(w.description || "-")}<br>
    <strong>Semana atual:</strong> ${activeW ? `${activeW.rawKm.toFixed(1)} / ${activeW.plannedKm.toFixed(1)} km (${activeW.count}/${activeW.plannedCount} treinos)` : "-"}<br>
    <strong>Próxima semana (plan.):</strong> ${plannedNextW ? `${plannedNextW.plannedKm.toFixed(1)} km (${plannedNextW.plannedCount} treinos • Longão ${plannedNextW.plannedLongRunKm.toFixed(1)} km)` : "-"}<br>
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
  const sem = appState.latestReadiness?.semaphore || "green";

  let pmcPlain = "";
  const intro = "Linha verde: condicionamento de base. Linha laranja: cansaço recente. Saldo: diferença entre os dois.";
  if (sem === "red") {
    pmcPlain = `${intro} Hoje o veredito é segura o treino: priorize descanso e hidratação.`;
  } else if (sem === "yellow") {
    pmcPlain = `${intro} Hoje o veredito é atenção: descanso hoje e rodagem leve amanhã se acordar bem.`;
  } else {
    pmcPlain = `${intro} Hoje o veredito é você está bem: carga equilibrada para treinar normalmente.`;
  }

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
    extraGrid.innerHTML = rhrHtml + efHtml + sleepHtml;
    bindChartTooltips(extraGrid);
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
            <div class="meal-title">${esc(m.title)}</div>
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
    const split = item.secondary?.hasData
      ? `<div class="pr-split-header"><span class="pr-split-title">⚡ Esteira</span><span class="pr-split-time">${esc(item.secondary.time)}</span></div><div style="color:var(--primary);font-size:11px;">Ritmo: ${esc(item.secondary.pace)}</div><div style="color:var(--muted);font-size:10px;">${esc(item.secondary.date)} • ${esc(item.secondary.source || "Strava")}</div>`
      : `<div class="pr-split-header"><span class="pr-split-title">⚡ Esteira</span></div><div style="font-size:11px;color:var(--muted);font-style:italic;">Sem registro</div>${item.secondary?.source ? `<div style="font-size:9.5px;color:var(--muted);margin-top:2px;">${esc(item.secondary.source)}</div>` : ""}`;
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

  // Tabela redesenhada: 8 colunas em 1 linha. Tênis travado <= 13/12/2026; editável via pop-up > 13/12/2026
  document.getElementById("activitiesSubtitle").textContent = data.activitiesSubtitle || "Atividades dos últimos 45 dias";
  const acts = data.recentActivities || [];
  const shoeNames = (data.shoeCatalogWithWear || []).map((s) => s.name);
  const overrides = readLS(KEYS.shoeOverrides, {});
  const lockCutoffISO = data.shoeSnapshotDateISO || "2026-12-13";

  document.getElementById("activitiesTableBody").innerHTML = acts.length > 0
    ? acts.map((a) => {
      const isLocked = !a.dateISO || a.dateISO <= lockCutoffISO;
      const selectedShoe = isLocked ? (a.defaultShoe || shoeNames[0]) : (overrides[a.id] || a.defaultShoe || shoeNames[0]);
      const shoeCell = isLocked
        ? `<span>${esc(selectedShoe)}</span>`
        : `<span>${esc(selectedShoe)}</span><button type="button" class="edit-inline-btn edit-shoe-btn" data-act-id="${esc(a.id)}" title="Alterar tênis usado">✏️</button>`;
      return `
        <tr>
          <td><span class="badge-week ${a.weekGroup === "Semana Atual" ? "badge-current" : "badge-last"}">${esc(a.weekGroupShort || a.weekGroup)}</span></td>
          <td>${esc(a.date)}</td>
          <td><strong>${esc(a.name)}</strong><span class="surface-pill">${esc(a.surface)}</span></td>
          <td>${esc(a.duration)}</td>
          <td>${esc(a.distance)}</td>
          <td>${shoeCell}</td>
          <td>${esc(a.elevation)}</td>
          <td><span class="pace-pill">${esc(a.pace)}</span></td>
        </tr>
      `;
    }).join("")
    : `<tr><td colspan="8" style="text-align:center;color:var(--muted);">Sem atividades nos últimos 45 dias.</td></tr>`;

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
      : (mData.totalPlannedKm > 0 ? `${mData.totalPlannedKm.toFixed(1)} km (plan.)` : "Sem planilha");
    if (isEmptyFuture) {
      document.getElementById(`${prefix}MonthWeeks`).innerHTML = `<div style="font-size:12px; color:var(--muted); padding:6px 0;">Planilha ainda não cadastrada.</div>`;
      return;
    }
    document.getElementById(`${prefix}MonthWeeks`).innerHTML = mData.weeks.map((w) => {
      const val = w.status === "planned" ? w.plannedKm : w.rawKm;
      const pct = Math.min(100, Math.round((val / sharedWeekScaleMax) * 100));
      return `
        <div class="week-row">
          <div class="week-name">${esc(w.label)}</div>
          <div class="week-bar-container"><div class="week-bar-fill${w.status === "planned" ? " is-planned" : ""}" style="width:${pct}%;"></div></div>
          <div class="week-val">${esc(w.km)}</div>
        </div>
      `;
    }).join("");
  };
  renderMonthBox("prev", data.volumeStats?.previousMonth);
  renderMonthBox("curr", data.volumeStats?.currentMonth);
  renderMonthBox("next", data.volumeStats?.nextMonth);

  // Histórico mensal com escala comum + mês atual parcial
  const hist = data.sixMonthsHistory || [];
  const maxMonthKm = Math.max(100, ...hist.map((h) => h.rawKm || 0));
  document.getElementById("sixMonthsGrid").innerHTML = hist.map((h) => {
    const pct = Math.max(6, Math.min(100, Math.round(((h.rawKm || 0) / maxMonthKm) * 100)));
    const isPeak = (h.rawKm || 0) >= maxMonthKm * 0.9;
    return `
      <div class="history-item${h.isPartial ? " is-partial" : ""}">
        <div class="history-bar-wrap"><div class="history-bar-fill${isPeak ? " is-peak" : ""}" style="height:${pct}%;"></div></div>
        <div style="font-size:11px;font-weight:700;color:var(--muted);">${esc(h.month)}</div>
        <div style="font-size:14px;font-weight:800;color:var(--primary);">${esc(h.km)}</div>
        <div style="font-size:10px;color:var(--muted);">${h.count} treinos${h.isPartial && h.plannedRemainingKm > 0 ? ` (+${h.plannedRemainingKm} km plan.)` : ""}</div>
      </div>
    `;
  }).join("");

  // Zonas
  const zones = data.athleteConfig?.trainingZones || [];
  document.getElementById("zonesTable").innerHTML = `
    <thead><tr><th>Zona</th><th>Ritmo</th><th>FC</th><th>Objetivo</th></tr></thead>
    <tbody>${zones.map((z) => `<tr><td><strong>${esc(z.zone)} • ${esc(z.name)}</strong></td><td>${esc(z.paceRange)}</td><td>${esc(z.hrRange)}</td><td>${esc(z.purpose)}</td></tr>`).join("")}</tbody>
  `;
}

// --- RENDER: TÊNIS & VIDA ÚTIL (P1.4) ---
function renderShoesSection(data) {
  const rot = data.shoeRotation || {};
  document.getElementById("shoeWeekBadge").textContent = `${rot.isNextWeek ? "Próxima Semana: " : "Semana: "}${rot.weekLabel || "-"}`;
  document.getElementById("shoeHighlightBox").innerHTML = rot.highlight
    ? `<strong>${esc(rot.highlight.label)}:</strong> 👟 ${esc(rot.highlight.shoe)} para <strong>${esc(rot.highlight.workoutName)}</strong> (${esc(rot.highlight.reason)})`
    : "Sem treinos de corrida na janela.";

  document.getElementById("shoeScheduleGrid").innerHTML = (rot.schedule || []).map((it) => `
    <div class="shoe-item${it.isToday ? " is-today" : ""}">
      <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted);font-weight:700;">
        <span>${esc(it.dayShort)} • ${esc(it.dateBR)}</span>
        <span>${it.isToday ? "HOJE" : `${it.distKm} km`}</span>
      </div>
      <div style="font-size:11px;color:#cbd5e1;margin:3px 0;">${esc(it.workoutName)}</div>
      <div style="font-size:13px;font-weight:800;color:#fff;">👟 ${esc(it.shoe)}</div>
      <div style="font-size:10px;color:var(--primary);">${esc(it.reason)}</div>
    </div>
  `).join("");

  const overridesMap = readLS(KEYS.shoeOverrides, {});
  const missingInitialOverrides = readLS(KEYS.shoeMissingInit, {});
  const computedShoes = computeShoeAccumulatedKm({
    shoes: data.shoeCatalogWithWear || [],
    runs: data.allTrackedRuns || data.recentActivities || [],
    overridesMap,
    missingInitialOverrides,
    snapshotDateISO: data.shoeSnapshotDateISO || "2026-12-13"
  });

  document.getElementById("shoeWearGrid").innerHTML = computedShoes.map((s) => {
    const cls = s.status === "danger" ? "danger" : (s.status === "warn" ? "warn" : "");
    const kmStr = s.totalKm.toFixed(1).replace(".", ",");
    const alertBadge = s.status === "danger"
      ? `<span class="tag-chip warn" style="margin-top:4px;">Limite atingido (${s.maxKm} km)</span>`
      : (s.status === "warn" ? `<span class="tag-chip warn" style="margin-top:4px;">Perto da troca (alerta ${s.warnKm} km)</span>` : "");
    const missingBadge = s.needsInitialInput
      ? `<div style="font-size:10px;color:var(--warning);margin-top:4px;">Ausente no print Strava (0,0 km). <button type="button" class="btn-secondary set-missing-init-btn" data-shoe="${esc(s.name)}" style="padding:2px 6px;font-size:10px;margin-left:4px;">Informar</button></div>`
      : "";
    return `
      <div class="shoe-item">
        <div style="font-size:13px;font-weight:800;color:#fff;">${esc(s.name)}</div>
        <div style="font-size:10px;color:var(--muted);margin-top:2px;">${esc(s.rule)}</div>
        <div class="wear-bar-track"><div class="wear-bar-fill ${cls}" style="width:${s.pct}%;"></div></div>
        <div style="font-size:11px;color:${s.status !== "ok" ? "var(--warning)" : "#cbd5e1"};">
          ${kmStr} / ${s.maxKm} km (${s.pct}% • alerta ${s.warnKm} km)
        </div>
        ${alertBadge}
        ${missingBadge}
      </div>
    `;
  }).join("");

  document.querySelectorAll(".set-missing-init-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sName = btn.getAttribute("data-shoe");
      const curInit = missingInitialOverrides[sName] ?? 0;
      openConfirmEditModal({
        title: `👟 Km Inicial — ${sName}`,
        fieldsHtml: `
          <div class="form-field">
            <label>Quilometragem inicial no Strava (km)</label>
            <input type="number" step="0.1" min="0" id="modalShoeInitKm" value="${esc(curInit)}" placeholder="ex: 42.5">
          </div>
        `,
        getConfirmData: () => {
          const raw = document.getElementById("modalShoeInitKm").value.replace(",", ".");
          const num = parseFloat(raw);
          if (!Number.isFinite(num) || num < 0) return { invalid: "Informe um valor válido em km (>= 0)." };
          return {
            changed: true,
            summaryText: `Confirmar quilometragem inicial de <strong>${esc(sName)}</strong> como <strong>${num.toFixed(1).replace(".", ",")} km</strong>?`,
            value: num
          };
        },
        onConfirm: (num) => {
          const nextInit = readLS(KEYS.shoeMissingInit, {});
          nextInit[sName] = num;
          writeLS(KEYS.shoeMissingInit, nextInit);
          renderShoesSection(data);
        }
      });
    });
  });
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
  const supps = data.athleteConfig?.supplements || [];
  const p = data.athleteConfig?.profile || {};

  document.getElementById("checkinSummaryBox").innerHTML = `
    <div class="info-box">
      <h4>📋 Histórico Recente do Check-in Rápido</h4>
      ${checkins.length === 0 ? `<div class="empty-state"><strong>Sem check-ins ainda</strong>Use o botão "📋 Check-in 15s" no topo para registrar sono, fadiga (1–5), dor muscular, patela, tíbia, sintomas, cafeína e álcool.</div>` : `
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Data</th><th>Sono</th><th>Fadiga / Musc.</th><th>Patela / Tíbia</th><th>Sintomas</th><th>Cafeína / Álcool</th></tr></thead>
          <tbody>
            ${checkins.slice(-7).reverse().map((c) => `
              <tr>
                <td>${formatDM(c.dateISO)}</td>
                <td>${c.sleepHours ?? "-"}h</td>
                <td>${c.fatigue ?? "-"}/5 • ${c.soreness ?? "-"}/5</td>
                <td>${c.patellarPain ?? 0}/10 • ${c.tibialPain ?? 0}/10</td>
                <td>${c.illness ? "Sim" : "Não"}</td>
                <td>${c.caffeineMg ?? "-"} mg / ${c.alcoholDoses ?? 0} doses</td>
              </tr>
            `).join("")}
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
            <tr><td><strong>Provas-Alvo</strong></td><td>Meia Maratona de SP (04/04/2027 • Sub 2h00 / &lt; 5'41"/km) e Desafio 28 Praias (24/04/2027 • Trail 28 km).</td></tr>
            <tr><td><strong>Musculação (A-B-C-A-B)</strong></td><td>Seg/Qui (Série A), Ter/Sex (Série B — abdômen na sexta só sem longão no sábado) e Qua (Série C Pernas, sem corrida).</td></tr>
            <tr><td><strong>Corrida &amp; Proteção</strong></td><td>Esteira nos dias úteis com inclinação 0,5%–1,0% e rodízio de 7 tênis sem repetição na semana (foco em patela e tíbia).</td></tr>
            <tr><td><strong>Proteína &amp; Leite</strong></td><td>160 g/dia fixos (140g frango no almoço + 120g coxão mole no jantar + 30g Whey à noite) e 600 ml de leite semidesnatado nos dias úteis.</td></tr>
            <tr><td><strong>Carboidrato &amp; Gordura</strong></td><td>Déficit leve nos dias úteis (~2.305 kcal), carb-loading leve na sexta pré-longão (~2.755–3.000 kcal) e teto de 2.255 kcal no domingo.</td></tr>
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

  const eps = data.syncMeta?.endpoints || {};
  const epNames = { wellness: "Saúde", activities: "Atividades", events: "Agenda", gear: "Tênis" };
  document.getElementById("apiSyncInfo").textContent = `Última sincronização Intervals.icu: ${data.syncMeta?.syncedAtBRT || "-"}`;
  document.getElementById("apiEndpointsList").innerHTML = Object.entries(eps).map(([k, v]) =>
    `<span class="ep-chip${v.ok ? "" : " err"}">${esc(epNames[k] || k)}: ${v.ok ? "OK" : esc(v.error || "Erro")}</span>`
  ).join("");

  renderExecutiveTop(data);
  renderChartsPanel(data);
  const protoSelected = data.dailyProtocol?.presets?.[appState.protoPreset] || data.dailyProtocol?.today;
  renderProtocol(protoSelected, appState.protoPreset === "today");
  renderRunningSection(data);
  renderShoesSection(data);
  renderGymSection(data);
  renderHealthSection(data);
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
    const pin = readLS(KEYS.pin, "");
    const url = force ? `/api/data?t=${Date.now()}` : "/api/data";
    const res = await fetch(url, { headers: pin ? { "x-bud-pin": pin } : {} });
    if (res.status === 401) {
      document.getElementById("pinModal").classList.add("open");
      return;
    }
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

function openCheckinModal() {
  const todayISO = appState.data?.todayISO || getNowBRT().todayISO;
  const checkins = readLS(KEYS.checkins, []);
  const existing = checkins.find((c) => c.dateISO === todayISO) || {};
  document.getElementById("checkinModalBody").innerHTML = `
    <div class="form-grid">
      <div class="form-field"><label>Data</label><input type="date" id="chkDate" value="${esc(todayISO)}"></div>
      <div class="form-field"><label>Sono (horas)</label><input type="number" step="0.5" id="chkSleep" value="${existing.sleepHours ?? ""}" placeholder="7.5"></div>
      <div class="form-field"><label>Fadiga (1–5)</label><input type="number" min="1" max="5" id="chkFatigue" value="${existing.fatigue ?? 2}"></div>
      <div class="form-field"><label>Dor Muscular (1–5)</label><input type="number" min="1" max="5" id="chkSore" value="${existing.soreness ?? 2}"></div>
      <div class="form-field"><label>Dor na Patela (0–10)</label><input type="number" min="0" max="10" id="chkKnee" value="${existing.patellarPain ?? 0}"></div>
      <div class="form-field"><label>Dor na Tíbia (0–10)</label><input type="number" min="0" max="10" id="chkShin" value="${existing.tibialPain ?? 0}"></div>
      <div class="form-field"><label>Sintomas</label><select id="chkIll"><option value="0" ${!existing.illness ? "selected" : ""}>Não</option><option value="1" ${existing.illness ? "selected" : ""}>Sim (gripe/febre/mal-estar)</option></select></div>
      <div class="form-field"><label>Cafeína (mg)</label><input type="number" min="0" step="10" id="chkCaf" value="${existing.caffeineMg ?? ""}" placeholder="ex: 240"></div>
      <div class="form-field"><label>Álcool (doses)</label><input type="number" min="0" step="1" id="chkAlc" value="${existing.alcoholDoses ?? 0}" placeholder="0"></div>
    </div>
    <button type="button" class="btn-primary" id="saveCheckinBtn" style="width:100%;">Salvar Check-in e Atualizar Prontidão</button>
  `;
  document.getElementById("checkinModal").classList.add("open");
  document.getElementById("saveCheckinBtn").onclick = () => {
    const d = document.getElementById("chkDate").value || todayISO;
    const entry = {
      dateISO: d,
      sleepHours: Number(document.getElementById("chkSleep").value) || null,
      fatigue: Number(document.getElementById("chkFatigue").value) || 2,
      soreness: Number(document.getElementById("chkSore").value) || 2,
      patellarPain: Number(document.getElementById("chkKnee").value) || 0,
      tibialPain: Number(document.getElementById("chkShin").value) || 0,
      illness: document.getElementById("chkIll").value === "1",
      caffeineMg: document.getElementById("chkCaf").value !== "" ? Number(document.getElementById("chkCaf").value) : null,
      alcoholDoses: Number(document.getElementById("chkAlc").value) || 0
    };
    const arr = readLS(KEYS.checkins, []).filter((c) => c.dateISO !== d);
    arr.push(entry);
    writeLS(KEYS.checkins, arr);
    document.getElementById("checkinModal").classList.remove("open");
    if (appState.data) {
      renderExecutiveTop(appState.data);
      renderChartsPanel(appState.data);
      renderHealthSection(appState.data);
    }
  };
}

// --- INICIALIZAÇÃO ---
window.addEventListener("DOMContentLoaded", () => {
  // Modo Privado
  const isPriv = readLS(KEYS.privacy, false);
  if (isPriv) document.body.classList.add("privacy-active");
  const privBtn = document.getElementById("privacyToggleBtn");
  privBtn.classList.toggle("active", Boolean(isPriv));
  privBtn.addEventListener("click", () => {
    const next = !document.body.classList.contains("privacy-active");
    document.body.classList.toggle("privacy-active", next);
    privBtn.classList.toggle("active", next);
    writeLS(KEYS.privacy, next);
  });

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

  // Tabs Corrida
  document.querySelectorAll("#runningTabs .tab-pill").forEach((b) => {
    b.addEventListener("click", () => {
      const t = b.getAttribute("data-runtab");
      document.querySelectorAll("#runningTabs .tab-pill").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("runTabChallenges").style.display = t === "challenges" ? "block" : "none";
      document.getElementById("runTabOverview").style.display = t === "overview" ? "block" : "none";
      document.getElementById("runTabActivities").style.display = t === "activities" ? "block" : "none";
      document.getElementById("runTabVolume").style.display = t === "volume" ? "block" : "none";
    });
  });

  // Modais e botões de topo
  document.getElementById("openCheckinBtn").addEventListener("click", openCheckinModal);
  document.getElementById("openCheckinFromSecBtn")?.addEventListener("click", openCheckinModal);
  document.getElementById("closeCheckinBtn").addEventListener("click", () => document.getElementById("checkinModal").classList.remove("open"));
  document.getElementById("closeActionModalBtn")?.addEventListener("click", () => document.getElementById("actionModal").classList.remove("open"));
  document.getElementById("actionModal")?.addEventListener("click", (e) => {
    if (e.target.id === "actionModal") e.target.classList.remove("open");
  });
  document.getElementById("scrollGymBtn").addEventListener("click", () => {
    const sec = document.getElementById("secMusculacao");
    sec?.classList.remove("is-collapsed");
    sec?.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("refreshBtn").addEventListener("click", () => loadDashboardData({ force: true }));
  document.getElementById("submitPinBtn").addEventListener("click", () => {
    writeLS(KEYS.pin, document.getElementById("pinInput").value);
    document.getElementById("pinModal").classList.remove("open");
    loadDashboardData({ force: true });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.getElementById("checkinModal").classList.remove("open");
      document.getElementById("actionModal")?.classList.remove("open");
    }
  });

  // Seções minimizáveis (exceto Hoje): abre/fecha ao clicar no título e abre automático pelo menu
  document.querySelectorAll('[data-collapsible="1"] .section-collapse-toggle').forEach((hdr) => {
    hdr.addEventListener("click", (e) => {
      if (e.target.closest("button, a, select, input")) return;
      hdr.closest('[data-collapsible="1"]')?.classList.toggle("is-collapsed");
    });
  });

  // Quick-nav destaque + abrir seção automaticamente ao clicar no menu
  const navPills = Array.from(document.querySelectorAll(".quick-nav-pill"));
  navPills.forEach((p) => p.addEventListener("click", () => {
    navPills.forEach((x) => x.classList.remove("active"));
    p.classList.add("active");
    const targetId = (p.getAttribute("href") || "").replace("#", "");
    const targetEl = targetId ? document.getElementById(targetId) : null;
    if (targetEl?.hasAttribute("data-collapsible")) {
      targetEl.classList.remove("is-collapsed");
    }
  }));

  loadDashboardData();
});
