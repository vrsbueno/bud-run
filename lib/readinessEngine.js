// Motor de prontidão explicável (semáforo verde/amarelo/vermelho) em linguagem prática.
// Regra de ouro: NUNCA exibir dado de ontem como se fosse de hoje e NUNCA classificar FC >= +5 bpm como "ótimo".

import { formatDM } from "./brtDate.js";

/**
 * Calcula médias/medianas de 7d e 28d ESTRITAMENTE ANTERIORES a targetISO,
 * evitando que um pico no próprio dia contamine o baseline.
 */
export function computePriorRollingStats(wellnessArr = [], targetISO, field = "restingHR", fallback = 54) {
  const validPrior = (Array.isArray(wellnessArr) ? wellnessArr : [])
    .filter((w) => w && w.id && w.id < targetISO && w[field] != null && Number(w[field]) > 0)
    .sort((a, b) => a.id.localeCompare(b.id));

  const last7 = validPrior.slice(-7).map((w) => Number(w[field]));
  const last28 = validPrior.slice(-28).map((w) => Number(w[field]));

  const avg = (arr) => (arr.length > 0 ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10 : null);
  const median = (arr) => {
    if (arr.length === 0) return null;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? Math.round(((s[mid - 1] + s[mid]) / 2) * 10) / 10 : s[mid];
  };

  const mean7d = avg(last7);
  const median7d = median(last7);
  const mean28d = avg(last28);
  const median28d = median(last28);

  const baseline = last28.length >= 3
    ? median28d
    : (last7.length >= 3 ? median7d : fallback);
  const baselineSource = last28.length >= 3
    ? `mediana de ${last28.length} leituras (28d)`
    : (last7.length >= 3 ? `mediana de ${last7.length} leituras (7d)` : `referência de perfil (${fallback})`);

  return {
    mean7d,
    median7d,
    mean28d,
    median28d,
    baseline,
    baselineSource,
    sampleCount28d: last28.length,
    sampleCount7d: last7.length
  };
}

export function normalizeAlcoholCategory(alcoholCategory, alcoholDoses) {
  if (alcoholCategory === "none" || alcoholCategory === "light" || alcoholCategory === "moderate" || alcoholCategory === "heavy") {
    return alcoholCategory;
  }
  if (alcoholDoses != null && Number.isFinite(Number(alcoholDoses))) {
    const n = Number(alcoholDoses);
    if (n <= 0) return "none";
    if (n <= 2) return "light";
    if (n <= 4) return "moderate";
    return "heavy";
  }
  return "none";
}

export function formatAlcoholLabel(cat) {
  const map = {
    none: "Não bebi",
    light: "Leve (1-2 doses)",
    moderate: "Moderado (3-4 doses)",
    heavy: "Alto (5+ doses)"
  };
  return map[cat] || "Não bebi";
}

/**
 * Avalia a prontidão diária combinando FC de repouso, sono, carga (TSB/ACWR),
 * saltos de volume e check-in subjetivo (hoje + cafeína/álcool de ontem).
 */
export function evaluateReadiness({
  todayISO,
  wellnessArr = [],
  loadSummary = {},
  volumeAlerts = [],
  todayWorkout = null,
  tomorrowWorkout = null,
  completedTodayRun = null,
  checkinToday = null,
  checkinYesterday = null,
  profileRhrFallback = 54
}) {
  const sortedWellness = [...(Array.isArray(wellnessArr) ? wellnessArr : [])]
    .filter((w) => w && w.id)
    .sort((a, b) => a.id.localeCompare(b.id));

  const todayRow = sortedWellness.find((w) => w.id === todayISO) || null;
  const rhrStats = computePriorRollingStats(sortedWellness, todayISO, "restingHR", profileRhrFallback);

  const rhrToday = todayRow && todayRow.restingHR > 0 ? Number(todayRow.restingHR) : null;
  const sleepHoursToday = checkinToday?.sleepHours != null ? Number(checkinToday.sleepHours) : null;

  const priorRhrRows = sortedWellness.filter((w) => w.id < todayISO && w.restingHR > 0);
  const lastPriorRhrRow = priorRhrRows.length > 0 ? priorRhrRows[priorRhrRows.length - 1] : null;
  const lastKnownRhr = lastPriorRhrRow
    ? {
        value: Number(lastPriorRhrRow.restingHR),
        dateISO: lastPriorRhrRow.id,
        dateBR: formatDM(lastPriorRhrRow.id),
        daysAgo: Math.round((Date.parse(`${todayISO}T12:00:00Z`) - Date.parse(`${lastPriorRhrRow.id}T12:00:00Z`)) / 86400000),
        deltaVsBaseline: Math.round((Number(lastPriorRhrRow.restingHR) - rhrStats.baseline) * 10) / 10
      }
    : null;

  const isCompletedToday = Boolean(completedTodayRun);
  const ctlPost = Number(loadSummary.ctl ?? 0);
  const atlPost = Number(loadSummary.atl ?? 0);
  const tsbPost = Number(loadSummary.tsb ?? 0);
  const acwrPost = loadSummary.acwr != null ? Number(loadSummary.acwr) : null;

  // Se o treino de hoje já foi concluído, avalia a prontidão do dia usando a carga pré-treino (sem contaminação pós-treino)
  const ctl = isCompletedToday && loadSummary.ctlPre != null ? Number(loadSummary.ctlPre) : ctlPost;
  const atl = isCompletedToday && loadSummary.atlPre != null ? Number(loadSummary.atlPre) : atlPost;
  const tsb = isCompletedToday && loadSummary.tsbPre != null ? Number(loadSummary.tsbPre) : tsbPost;
  const acwr = isCompletedToday && loadSummary.acwrPre != null ? Number(loadSummary.acwrPre) : acwrPost;

  const factors = [];
  const missingInputs = [];
  let level = 0; // 0 = verde, 1 = amarelo, 2 = vermelho

  const bump = (targetLevel) => {
    if (targetLevel > level) level = targetLevel;
  };

  // 1. Batimento de Repouso (Regra dura P0.2, sem cobrança quando dia de descanso não tem leitura)
  const effectiveRhr = rhrToday !== null
    ? { value: rhrToday, dateBR: formatDM(todayISO), isToday: true }
    : (lastKnownRhr ? { value: lastKnownRhr.value, dateBR: lastKnownRhr.dateBR, isToday: false } : null);

  if (effectiveRhr) {
    const delta = Math.round((effectiveRhr.value - rhrStats.baseline) * 10) / 10;
    const refTag = effectiveRhr.isToday ? `hoje (${effectiveRhr.dateBR})` : `última em ${effectiveRhr.dateBR}`;
    if (delta >= 10) {
      bump(effectiveRhr.isToday ? 2 : 1);
      factors.push({
        label: effectiveRhr.isToday ? "Batimento de repouso muito elevado" : "Último batimento de repouso elevado",
        status: effectiveRhr.isToday ? "red" : "yellow",
        valueText: `${effectiveRhr.value} bpm (${refTag}, +${delta} vs habitual ${rhrStats.baseline} bpm)`,
        period: `${refTag} vs ${rhrStats.baselineSource}`,
        impact: effectiveRhr.isToday ? "Estresse fisiológico alto hoje." : "Mantenha postura conservadora até normalizar."
      });
    } else if (delta >= 5) {
      bump(1);
      factors.push({
        label: "Batimento de repouso acima do habitual",
        status: "yellow",
        valueText: `${effectiveRhr.value} bpm (${refTag}, +${delta} vs habitual ${rhrStats.baseline} bpm)`,
        period: `${refTag} vs ${rhrStats.baselineSource}`,
        impact: "Recuperação incompleta; evite forçar o ritmo."
      });
    } else {
      factors.push({
        label: "Batimento de repouso normal",
        status: "green",
        valueText: `${effectiveRhr.value} bpm (${refTag}, habitual ${rhrStats.baseline} bpm)`,
        period: `${refTag} vs ${rhrStats.baselineSource}`,
        impact: "Faixa habitual de recuperação."
      });
    }
  }

  // 2. Sono (exclusivamente do Check-in Rápido 15s)
  if (sleepHoursToday !== null) {
    if (sleepHoursToday < 6) {
      bump(1);
      factors.push({
        label: "Sono curto",
        status: "yellow",
        valueText: `${sleepHoursToday} h`,
        period: "Última noite",
        impact: "Pouco sono aumenta percepção de esforço e risco articular."
      });
    } else {
      factors.push({
        label: "Sono adequado",
        status: "green",
        valueText: `${sleepHoursToday} h`,
        period: "Última noite",
        impact: "Boa base de recuperação noturna."
      });
    }
  }

  // 4. Carga recente (ACWR / TSB)
  if (acwr !== null && acwr > 1.5 && level >= 1) {
    bump(2);
    factors.push({
      label: "Cansaço semanal muito acima da base",
      status: "red",
      valueText: `Relação cansaço/base ${acwr.toFixed(2)} (saldo ${tsb > 0 ? "+" : ""}${tsb})`,
      period: "7 dias vs 42 dias",
      impact: "Pico de carga recente combinando com outro sinal de alerta."
    });
  } else if ((acwr !== null && acwr > 1.3) || tsb < -15) {
    bump(1);
    factors.push({
      label: "Cansaço recente acima da base",
      status: "yellow",
      valueText: `Relação ${acwr != null ? acwr.toFixed(2) : "-"} • Saldo ${tsb > 0 ? "+" : ""}${tsb}`,
      period: "7 dias vs 42 dias",
      impact: "Cansaço da última semana está alto em relação ao seu condicionamento de base."
    });
  } else {
    factors.push({
      label: "Carga de corrida equilibrada",
      status: "green",
      valueText: `Condicionamento ${ctl} • Cansaço ${atl} • Relação ${acwr != null ? acwr.toFixed(2) : "-"}`,
      period: "7 dias vs 42 dias",
      impact: "Volume dos últimos 7 dias compatível com sua base."
    });
  }

  // 5. Check-in subjetivo (dor patelar/tibial, doença, fadiga)
  if (checkinToday) {
    const kneePain = Number(checkinToday.patellarPain || 0);
    const shinPain = Number(checkinToday.tibialPain || 0);
    const maxJointPain = Math.max(kneePain, shinPain);
    if (checkinToday.illness) {
      bump(2);
      factors.push({
        label: "Sintomas de doença / mal-estar",
        status: "red",
        valueText: "Relatado no check-in de hoje",
        period: "Hoje",
        impact: "Não force corrida com sintomas sistêmicos; priorize repouso e avaliação profissional se persistir."
      });
    }
    if (maxJointPain >= 6) {
      bump(2);
      factors.push({
        label: "Dor articular relevante (patela/tíbia)",
        status: "red",
        valueText: `Patela ${kneePain}/10 • Tíbia ${shinPain}/10`,
        period: "Hoje",
        impact: "Dor >= 6/10 pede pausa de impacto e avaliação fisioterápica."
      });
    } else if (maxJointPain >= 3) {
      bump(1);
      factors.push({
        label: "Desconforto leve/moderado em patela ou tíbia",
        status: "yellow",
        valueText: `Patela ${kneePain}/10 • Tíbia ${shinPain}/10`,
        period: "Hoje",
        impact: "Reduza ritmo, evite tiros/descidas e mantenha inclinação 0,5%–1% se for à esteira."
      });
    }
    if (Number(checkinToday.fatigue || 0) >= 4 || Number(checkinToday.soreness || 0) >= 4) {
      bump(1);
      factors.push({
        label: "Fadiga ou dor muscular alta",
        status: "yellow",
        valueText: `Fadiga ${checkinToday.fatigue || "-"}/5 • Dor musc. ${checkinToday.soreness || "-"}/5`,
        period: "Agora",
        impact: "Segure a intensidade hoje para absorver os treinos."
      });
    }
  }

  // 5b. Cafeína e álcool de ontem (armazenados na data de ontem ou fallback legado no check-in de hoje)
  const yestSource = checkinYesterday || checkinToday;
  if (yestSource) {
    const alcCat = normalizeAlcoholCategory(yestSource.alcoholCategory, yestSource.alcoholDoses);
    if (alcCat === "heavy") {
      bump(2);
      factors.push({
        label: "Álcool ontem (Alto)",
        status: "red",
        valueText: formatAlcoholLabel(alcCat),
        period: "Ontem",
        impact: "Impacto alto na recuperação, hidratação e qualidade do treino."
      });
    } else if (alcCat === "moderate") {
      bump(1);
      factors.push({
        label: "Álcool ontem (Moderado)",
        status: "yellow",
        valueText: formatAlcoholLabel(alcCat),
        period: "Ontem",
        impact: "Impacto médio no sono e recuperação muscular."
      });
    } else if (alcCat === "light") {
      factors.push({
        label: "Álcool ontem (Leve)",
        status: "neutral",
        valueText: formatAlcoholLabel(alcCat),
        period: "Ontem",
        impact: "Impacto baixo; capriche na hidratação."
      });
    }
    const cafMg = Number(yestSource.caffeineMg || 0);
    const hasShortSleep = sleepHoursToday !== null && sleepHoursToday < 6;
    const hasElevatedRhr = Boolean(effectiveRhr && (effectiveRhr.value - rhrStats.baseline) >= 5);
    if (cafMg > 500 && (hasShortSleep || hasElevatedRhr)) {
      bump(1);
      factors.push({
        label: "Cafeína elevada ontem + sinal de recuperação",
        status: "yellow",
        valueText: `${cafMg} mg`,
        period: "Ontem",
        impact: "Combinada com sono curto ou batimento elevado hoje; segure a intensidade."
      });
    } else if (cafMg > 750) {
      factors.push({
        label: "Cafeína ontem acima de 750 mg (nota informativa)",
        status: "neutral",
        valueText: `${cafMg} mg`,
        period: "Ontem",
        impact: "Sem impacto percebido no sono ou FC hoje; mantido apenas como referência."
      });
    }
  }

  // 6. Alertas de salto de volume
  if (volumeAlerts.length > 0) {
    const firstAlert = volumeAlerts[0];
    factors.push({
      label: "Salto planejado de volume",
      status: "yellow",
      valueText: `+${firstAlert.deltaPct}%`,
      period: firstAlert.weekLabel,
      impact: firstAlert.message
    });
  }

  // Veredito prático obrigatório
  const semaphore = level === 2 ? "red" : (level === 1 ? "yellow" : "green");
  const isRestToday = !todayWorkout || /descanso/i.test(todayWorkout.name || "");

  let verdictSimple = "Você está bem hoje";
  let headlinePlain = "";
  let actionRecommendation = "";

  if (semaphore === "red") {
    verdictSimple = "Segura o treino hoje";
    headlinePlain = rhrToday !== null && rhrToday - rhrStats.baseline >= 10
      ? `Seu batimento de repouso hoje (${formatDM(todayISO)}) está em ${rhrToday} bpm, bem acima do habitual (${rhrStats.baseline} bpm).`
      : "Há um sinal forte de sobrecarga ou sintoma que pede cautela hoje.";
    actionRecommendation = isRestToday
      ? "Hoje já é descanso: aproveite para dormir mais cedo, hidratar (3,2–3,5 L) e observar se os sinais normalizam amanhã."
      : "Não faça o treino intenso ou longo hoje. Troque por descanso total ou caminhada leve.";
  } else if (semaphore === "yellow") {
    verdictSimple = "Atenção hoje";
    if (!effectiveRhr?.isToday && lastKnownRhr && lastKnownRhr.deltaVsBaseline >= 10) {
      headlinePlain = `Último batimento em ${lastKnownRhr.dateBR}: ${lastKnownRhr.value} bpm (+${lastKnownRhr.deltaVsBaseline} bpm vs habitual ${rhrStats.baseline} bpm).`;
      actionRecommendation = isRestToday
        ? `Hoje é descanso; amanhã (${tomorrowWorkout ? tomorrowWorkout.name : "rodagem"}), faça leve sem forçar.`
        : "Reduza o ritmo/volume em 15–25% ou troque por rodagem leve.";
    } else if (acwr !== null && acwr > 1.3) {
      headlinePlain = "Seu cansaço da última semana está bem acima do seu condicionamento de base.";
      actionRecommendation = isRestToday
        ? `Hoje é descanso; amanhã (${tomorrowWorkout ? tomorrowWorkout.name : "rodagem"}), faça leve sem forçar.`
        : "Mantenha o treino em ritmo confortável, sem forçar.";
    } else {
      headlinePlain = "Há pontos de atenção na sua recuperação ou progressão de carga.";
      actionRecommendation = isRestToday
        ? "Aproveite o dia de descanso e hidratação para entrar inteiro na semana."
        : "Execute o treino controlando o ritmo e observe patela e tíbia.";
    }
  } else {
    verdictSimple = "Você está bem hoje";
    headlinePlain = effectiveRhr
      ? `Batimento em repouso (${effectiveRhr.value} bpm em ${effectiveRhr.dateBR}) e carga recente estão equilibrados.`
      : "Carga recente está equilibrada para a sua base atual.";
    actionRecommendation = isRestToday
      ? "Hoje é dia de descanso de corrida — foque em hidratação, proteína fixa e sono."
      : `Liberado para cumprir ${todayWorkout.name} mantendo inclinação 0,5%–1% na esteira.`;
  }

  const confidence = effectiveRhr && checkinToday ? "Alta" : (effectiveRhr ? "Moderada" : "Básica");

  let tomorrowTrend = null;
  if (isCompletedToday) {
    const highPostLoad = (acwrPost !== null && acwrPost > 1.3) || tsbPost < -15;
    const tmwIsRest = !tomorrowWorkout || /descanso/i.test(tomorrowWorkout.name || "");
    tomorrowTrend = tmwIsRest
      ? "amanhã é descanso de corrida; foque em sono e hidratação"
      : (highPostLoad
          ? "atenção à carga recente amanhã (controle o ritmo se acordar cansado)"
          : "liberado amanhã se dormir bem");
    verdictSimple = "Treino de hoje concluído";
    headlinePlain = `Corrida de hoje já sincronizada (${completedTodayRun.distance || `${completedTodayRun.distKm} km`}).`;
    actionRecommendation = `Tendência preliminar para amanhã: ${tomorrowTrend}.`;
  }

  let shortAction = "";
  if (isCompletedToday) {
    const tmwName = tomorrowWorkout && !/descanso/i.test(tomorrowWorkout.name || "")
      ? `${tomorrowWorkout.name}${tomorrowWorkout.distance && tomorrowWorkout.distance !== "-" ? ` (${tomorrowWorkout.distance})` : ""}`
      : "Descanso de corrida";
    shortAction = `Amanhã: ${tmwName} — tendência: ${tomorrowTrend}.`;
  } else if (semaphore === "red") {
    shortAction = !isRestToday
      ? "Hoje: cancele intensidade/volume e troque por descanso."
      : "Hoje: descanso total e hidratação; não force.";
  } else if (semaphore === "yellow") {
    shortAction = !isRestToday
      ? (/leve/i.test(todayWorkout.name || "") ? `Hoje: faça ${todayWorkout.name}, sem forçar ritmo.` : `Hoje: faça ${todayWorkout.name} leve, sem forçar ritmo.`)
      : `Hoje: descanso • Amanhã (${tomorrowWorkout?.name || "treino"}) leve e controlado.`;
  } else {
    shortAction = !isRestToday
      ? `Hoje: liberado para ${todayWorkout.name} (${todayWorkout.distance || "-"}).`
      : "Hoje: descanso planejado; recuperação em dia.";
  }

  let topAttention = null;
  if (effectiveRhr && effectiveRhr.value - rhrStats.baseline >= 5) {
    const delta = Math.round((effectiveRhr.value - rhrStats.baseline) * 10) / 10;
    topAttention = `Batimento em repouso (${effectiveRhr.dateBR}): ${effectiveRhr.value} bpm (+${delta} acima do habitual ${rhrStats.baseline}).`;
  } else {
    const topWarn = factors.find((f) => f.status === "red") || factors.find((f) => f.status === "yellow");
    if (topWarn) topAttention = `${topWarn.label}: ${topWarn.valueText}.`;
  }

  return {
    semaphore,
    isCompletedToday,
    tomorrowTrend,
    verdictSimple,
    headlinePlain,
    actionRecommendation,
    shortAction,
    topAttention,
    confidence,
    missingInputs,
    factors,
    rhrToday,
    rhrBaseline: rhrStats.baseline,
    rhr7dAvg: rhrStats.mean7d,
    rhr28dAvg: rhrStats.mean28d,
    rhrRefDateBR: effectiveRhr ? effectiveRhr.dateBR : null,
    rhrIsToday: Boolean(effectiveRhr?.isToday),
    lastKnownRhr,
    sleepHoursToday,
    technicalSummary: `CTL ${ctl}, ATL ${atl}, TSB ${tsb > 0 ? "+" : ""}${tsb}, ACWR ${acwr != null ? acwr.toFixed(2) : "-"}`
  };
}

