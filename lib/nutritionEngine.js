// Motor de nutrição e protocolos diários sincronizados ao calendário real (P0.4 + P0.5).
// Toda meta fecha matematicamente: kcal = 4*P + 4*C + 9*G.

import { ATHLETE_CONFIG } from "./athleteConfig.js";
import { addDaysISO, formatDM, getWeekBoundsMonSun } from "./brtDate.js";

function extractDistKm(ev) {
  if (!ev) return 0;
  if (ev.distance && ev.distance > 0) return Math.round((ev.distance / 1000) * 10) / 10;
  const m = (ev.name || "").match(/(\d+(?:[.,]\d+)?)\s*k/i);
  return m ? parseFloat(m[1].replace(",", ".")) : 0;
}

function formatMacrosTarget(tpl, weightKg) {
  const mathKcal = 4 * tpl.proteinG + 4 * tpl.carbsG + 9 * tpl.fatG;
  return {
    kcal: `${mathKcal.toLocaleString("pt-BR")} kcal`,
    rawKcal: mathKcal,
    proteinG: tpl.proteinG,
    carbsG: tpl.carbsG,
    fatG: tpl.fatG,
    protein: `${tpl.proteinG} g`,
    carbs: `${tpl.carbsG} g`,
    fat: `${tpl.fatG} g`,
    proteinPerKg: `${(tpl.proteinG / weightKg).toFixed(2)} g/kg`,
    carbsPerKg: `${(tpl.carbsG / weightKg).toFixed(2)} g/kg`,
    fatPerKg: `${(tpl.fatG / weightKg).toFixed(2)} g/kg`,
    water: tpl.waterL,
    creatineG: ATHLETE_CONFIG.nutrition.creatineDailyG
  };
}

function buildDoubleDayProtocol({ workoutEvent, dateISO, hasPeakLongRun, shoeName, weightKg }) {
  const tpl = hasPeakLongRun
    ? ATHLETE_CONFIG.nutrition.dayTemplates.double_peak
    : ATHLETE_CONFIG.nutrition.dayTemplates.double;
  const targets = formatMacrosTarget(tpl, weightKg);
  const wName = workoutEvent ? workoutEvent.name : "Treino de Esteira";
  const wDist = workoutEvent ? extractDistKm(workoutEvent) : 6;
  const isQuality = /interval|tiro|rampa|fartlek|ritmo|teste|pirâmide|progressiv|100m/i.test(wName);

  const alerts = [
    `Musculação (17h30–19h15) ➡️ Esteira (${wName} • ${wDist.toFixed(1)} km${shoeName ? ` • ${shoeName}` : ""}): coma a Bananinha Tradicional (30g) às 19h00–19h05 (10–15 min antes de correr).`,
    `Use inclinação ${ATHLETE_CONFIG.profile.treadmillIncline} na esteira para proteger patela e tíbia.`,
    "Géis Z2+ e VO2 ficam reservados para os Longões de Sábado.",
    ATHLETE_CONFIG.nutrition.creatineRule
  ];
  if (hasPeakLongRun) {
    alerts.push("Semana de pico (Longão >= 17 km): +30 g de carboidrato ajustados no teto da marmita (230g arroz) e no pré-treino (1 pct Magic Toast + 40g doce de leite ou 35g geleia), mantendo 50g de cuscuz e 150g no jantar.");
  }

  return {
    key: "double",
    dayLabel: `Treino Duplo (${formatDM(dateISO)} • Musculação + ${wName} ${wDist.toFixed(1)} km)`,
    alertsTitle: `⚡ Pontos-Chave — ${wName} (${formatDM(dateISO)})`,
    badge: isQuality ? "Treino de Qualidade" : "Rodagem Aeróbica",
    targets,
    intraMetrics: {
      durationHoursEst: +(wDist * 6 / 60).toFixed(2),
      totalCarbsG: 23,
      carbsGPerHour: Math.round(23 / Math.max(0.4, (wDist * 6) / 60)),
      totalSodiumMg: 19,
      sodiumMgPerHour: Math.round(19 / Math.max(0.4, (wDist * 6) / 60)),
      note: "Sessões <= 60 min: foco em carbo rápido pré-esteira (23 g) + 350 ml água."
    },
    alerts,
    meals: [
      { time: "07h30", title: "Café da Manhã", macros: "~510 kcal | 35g P • 68g C • 11g G", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (fixo) • muçarela + ricota • 80g mamão + 120g melão + fibras + 30g iogurte • 6g creatina (dose única) + UC-II", highlight: true },
      { time: "12h30", title: "Almoço", macros: hasPeakLongRun ? "~555 kcal | 44g P • 74g C • 9g G" : "~530 kcal | 44g P • 68g C • 9g G", detail: `140g frango (fixo) • ${hasPeakLongRun ? "230g" : "210g"} arroz (marmita 200–230g) • 50g feijão • Ômega-3 + Betaína/Pepsina + D3 5.000 UI/K2`, highlight: true },
      { time: "16h45", title: "Pré-Musculação / Café da Tarde", macros: hasPeakLongRun ? "~520 kcal | 22g P • 74g C • 15g G" : "~460 kcal | 21g P • 60g C • 15g G", detail: `300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • Évora PW • 1 pct Magic Toast (6 un.) + ${hasPeakLongRun ? "40g Doce de Leite Zero (ou 35g geleia caseira)" : "15g Doce de Leite Zero (ou 15g geleia caseira)"}`, highlight: true },
      { time: "19h00", title: "Intra-Treino (10–15 min antes da esteira)", macros: "~94 kcal | 1g P • 23g C • 0g G", detail: "1x Bananinha Tradicional c/ açúcar (30g • 23g carbo / 94 kcal) + 350ml água", highlight: true },
      { time: "20h45", title: "Jantar + Sobremesa", macros: "~560 kcal | 59g P • 51g C • 13g G", detail: "120g coxão mole (fixo) • 150g carbo leve (batata, inhame, abóbora japonesa, abobrinha) • salada verde-escura + refri zero • 80g iogurte + 30g Whey • chá", highlight: true }
    ],
    dailyTotals: {
      milk: "600 ml leite semidesnatado (300ml 07h30 + 300ml 16h45)",
      caffeine: "~440 mg (600ml café ~240mg + Évora PW 200mg)",
      caffeineMgEst: 440,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [
      { moment: "19h00–19h05 (10–15 min pré-esteira)", item: "Bananinha Tradicional c/ açúcar (30g)", note: "23 g carbo rápido • 19 g açúcares • 167 mg potássio • 19 mg sódio" }
    ],
    alternatives: [
      { title: "Carboidratos Leves do Jantar (~150g cozido)", items: ["Batata inglesa (150–180g)", "Inhame cozido (150g)", "Abóbora japonesa (180–200g)", "Abobrinha refogada (200g)", "Arroz branco (150g)"] },
      { title: "Complementos Pré-Treino (16h45 — sempre 1 pct Magic Toast / 6 un.)", items: [`1 pct Magic Toast + ${hasPeakLongRun ? "40g" : "15g"} Doce de Leite Zero`, `1 pct Magic Toast + ${hasPeakLongRun ? "35g" : "15g"} geleia caseira`] }
    ]
  };
}

function buildWednesdayProtocol({ dateISO, weightKg }) {
  const targets = formatMacrosTarget(ATHLETE_CONFIG.nutrition.dayTemplates.wednesday, weightKg);
  return {
    key: "wednesday",
    dayLabel: `Quarta-feira (${formatDM(dateISO)} • Série C Pernas, Sem Corrida)`,
    alertsTitle: `⚡ Pontos-Chave — Quarta Pernas (${formatDM(dateISO)})`,
    badge: "Proteção Patelar & Recuperação",
    targets,
    intraMetrics: null,
    alerts: [
      "Série C (Pernas): mantenha 2–3 repetições na reserva e descida controlada de 3\" no Leg 45 e Afundo Smith (proteção patelar).",
      "Sem corrida hoje: carboidrato ajustado para 210 g (2,80 g/kg) mantendo 160 g de proteína (2,13 g/kg).",
      "Regra da marmita na quarta: se comer toda a marmita do almoço (210–230 g de arroz em vez de 150 g), corte a batata/inhame/arroz do jantar e fique só com 120 g de coxão mole + salada verde-escura + abobrinha refogada + iogurte/Whey (ou reduza o carbo do jantar para no máx. 50–60 g).",
      ATHLETE_CONFIG.nutrition.creatineRule
    ],
    meals: [
      { time: "07h30", title: "Café da Manhã", macros: "~510 kcal | 35g P • 68g C • 11g G", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (fixo) • muçarela + ricota • 80g mamão + 120g melão + fibras + 30g iogurte • 6g creatina (dose única) + UC-II", highlight: false },
      { time: "12h30", title: "Almoço", macros: "~460 kcal | 43g P • 52g C • 9g G", detail: "140g frango (fixo) • 150g arroz (reduzido p/ fechar 210g carbo) • 50g feijão • Ômega-3 + Betaína/Pepsina + D3 5.000 UI/K2", highlight: true },
      { time: "16h45", title: "Pré-Treino Pernas", macros: "~330 kcal | 16g P • 42g C • 11g G", detail: "300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • Évora PW (sem Magic Toast e sem bananinha)", highlight: false },
      { time: "20h30", title: "Jantar + Sobremesa", macros: "~540 kcal | 66g P • 48g C • 9g G", detail: "120g coxão mole (fixo) • 130–150g carbo leve (batata, inhame, abóbora japonesa, abobrinha) — obs.: se comeu toda a marmita no almoço, corte o carbo amiláceo e fique só na abobrinha/salada (ou máx. 50–60g) • 80g iogurte + 30g Whey • chá", highlight: true }
    ],
    dailyTotals: {
      milk: "600 ml leite semidesnatado (300ml 07h30 + 300ml 16h45)",
      caffeine: "~440 mg (600ml café ~240mg + Évora PW 200mg)",
      caffeineMgEst: 440,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [],
    alternatives: [
      { title: "Carboidratos Leves do Jantar (130–150g cozido)", items: ["Batata inglesa (150g)", "Inhame cozido (140g)", "Abóbora japonesa (180g)", "Abobrinha refogada (200g)"] }
    ]
  };
}

function buildFridayProtocol({ friISO, satEvent, satRace, weightKg }) {
  const satDistKm = satEvent ? extractDistKm(satEvent) : (satRace ? satRace.distanceKm : 0);
  const isPeakSat = satDistKm >= 18;
  const pastaRawG = satDistKm >= 20 ? 140 : satDistKm >= 18 ? 120 : satDistKm >= 15 ? 100 : satDistKm >= 12 ? 90 : 80;
  const esfihasCount = satDistKm >= 20 ? 6 : satDistKm >= 15 ? 4 : 2;
  const esfihasEach = esfihasCount / 2;
  const esfihasLabel = `${esfihasCount} esfihas abertas (${esfihasEach} de carne e ${esfihasEach} de frango)`;
  const tpl = isPeakSat
    ? ATHLETE_CONFIG.nutrition.dayTemplates.friday_peak
    : ATHLETE_CONFIG.nutrition.dayTemplates.friday;
  const targets = formatMacrosTarget(tpl, weightKg);

  const satLabel = satEvent
    ? `${satEvent.name} (${satDistKm.toFixed(1)} km)`
    : (satRace ? `${satRace.name} (${satDistKm.toFixed(1)} km)` : "Sem longão agendado no sábado");

  return {
    key: "friday",
    dayLabel: `Sexta-feira (${formatDM(friISO)} • Pré-${satDistKm >= 12 ? "Longão" : "Sábado"} ${satDistKm > 0 ? `${satDistKm.toFixed(1)} km` : ""})`,
    alertsTitle: `⚡ Pontos-Chave — Sexta Pré-Sábado (${formatDM(friISO)})`,
    badge: isPeakSat ? "Carb-Loading Reforçado (Longão ≥18 km)" : "Carb-Loading Leve",
    targets,
    intraMetrics: null,
    alerts: [
      `Amanhã (Sábado ${formatDM(addDaysISO(friISO, 1))}): ${satLabel}.`,
      `Meta de carboidrato ajustada para ${targets.carbs} (${targets.carbsPerKg}) para encher glicogênio muscular sem desconforto gástrico.`,
      `Jantar estratégico: ${pastaRawG}g macarrão cru com 1 lata atum (120g drenado) OU ${esfihasLabel}.`,
      "Série B (Costas/Bíceps) na academia: sem abdômen quando houver Longão no sábado."
    ],
    meals: [
      { time: "07h30", title: "Café da Manhã", macros: "~510 kcal | 35g P • 68g C • 11g G", detail: "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (fixo) • muçarela + ricota • frutas + fibras + 30g iogurte • 6g creatina (dose única) + UC-II", highlight: false },
      { time: "12h30", title: "Almoço", macros: "~555 kcal | 44g P • 74g C • 9g G", detail: "140g frango (fixo) • 230g arroz (teto da marmita 200–230g) • 50g feijão • Ômega-3 + Betaína/Pepsina + D3 5.000 UI/K2", highlight: false },
      { time: "16h45", title: "Lanche da Tarde / Pré-Treino", macros: isPeakSat ? "~540 kcal | 22g P • 78g C • 15g G" : "~500 kcal | 22g P • 68g C • 15g G", detail: `300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • 1 pct Magic Toast (6 un.) + ${isPeakSat ? "45g Doce de Leite Zero (ou 40g geleia caseira)" : "30g Doce de Leite Zero (ou 25g geleia caseira)"} (sem bananinha)`, highlight: false },
      { time: "20h30", title: "Jantar Carb-Loading + Sobremesa", macros: isPeakSat ? "~980 kcal | 59g P • 140g C • 20g G" : "~860 kcal | 59g P • 110g C • 20g G", detail: `${pastaRawG}g macarrão cru c/ 1 lata atum (120g drenado) e molho leve OU ${esfihasLabel} + refri zero • 80g iogurte + 30g Whey`, highlight: true }
    ],
    dailyTotals: {
      milk: "600 ml leite semidesnatado (300ml 07h30 + 300ml 16h45)",
      caffeine: "~240 mg (600ml café • sem Évora PW)",
      caffeineMgEst: 240,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [],
    alternatives: [
      { title: "Opções de Jantar Carb-Loading", items: [`${pastaRawG}g macarrão cru + 1 lata atum (120g drenado)`, esfihasLabel] }
    ]
  };
}

function buildSaturdayProtocol({ satISO, satEvent, satShoeName, sundayRace, weightKg }) {
  if (!satEvent && sundayRace) {
    const targets = formatMacrosTarget(ATHLETE_CONFIG.nutrition.dayTemplates.race_eve, weightKg);
    return {
      key: "saturday",
      dayLabel: `Sábado (${formatDM(satISO)} • Véspera de ${sundayRace.name})`,
      alertsTitle: `⚡ Pontos-Chave — Véspera de Prova (${formatDM(satISO)})`,
      badge: "Véspera de Prova",
      targets,
      intraMetrics: null,
      alerts: [
        `Sem corrida pesada hoje: deixe as pernas 100% frescas para ${sundayRace.name} amanhã (${sundayRace.dateBR}).`,
        "Carboidratos simples/moderados de fácil digestão, evitando frituras e fibras em excesso à noite.",
        `Separe o kit: ${sundayRace.shoe}, número de peito e relógio carregado.`
      ],
      meals: [
        { time: "07h30", title: "Café da Manhã", macros: "~460 kcal | 28g P • 64g C • 10g G", detail: "300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) • frutas • 6g creatina (dose única) + UC-II", highlight: false },
        { time: "12h30", title: "Almoço Pré-Prova", macros: "~545 kcal | 44g P • 71g C • 9g G", detail: "140g frango (fixo) • 220g arroz • 50g feijão • Ômega-3 + D3/K2", highlight: true },
        { time: "16h30", title: "Lanche da Tarde", macros: "~360 kcal | 15g P • 52g C • 10g G", detail: "300ml leite semidesnatado + 300ml café • 100g banana • 1 pct Magic Toast + 20g geleia caseira", highlight: false },
        { time: "20h00", title: "Jantar + Sobremesa", macros: "~780 kcal | 63g P • 105g C • 12g G", detail: "120g macarrão (cru) c/ atum ou frango leve • 80g iogurte + 30g Whey • dormir cedo", highlight: true }
      ],
      dailyTotals: {
        milk: "600 ml leite semidesnatado (300ml 07h30 + 300ml 16h30)",
        caffeine: "~240 mg (600ml café • sem Évora PW)",
        caffeineMgEst: 240,
        whey: "30 g Whey (jantar c/ 80g iogurte)",
        creatine: "6 g no café (dose única)"
      },
      gels: [],
      alternatives: []
    };
  }

  const distKm = satEvent ? extractDistKm(satEvent) : 15;
  const estHours = Math.max(0.8, (distKm * 5.9) / 60); // ~5'54"/km médio em longão
  const is18Plus = distKm >= 18;
  const is14Plus = distKm >= 14;

  const gels = is18Plus
    ? [
        { moment: "35 min", item: "1x VO2 C30 Banana", note: "31 g carbo • 0 mg cafeína • 0 mg sódio", carbsG: 31, sodiumMg: 0, caffeineMg: 0 },
        { moment: "1h05", item: "1x Z2+ Energy Lime", note: "25 g carbo • 100 mg cafeína • 200 mg sódio", carbsG: 25, sodiumMg: 200, caffeineMg: 100 },
        { moment: "1h35", item: "1x Z2+ Iced Coffee", note: "25 g carbo • 150 mg cafeína • 200 mg sódio", carbsG: 25, sodiumMg: 200, caffeineMg: 150 }
      ]
    : is14Plus
    ? [
        { moment: "35–40 min", item: "1x VO2 C30 Banana", note: "31 g carbo • 0 mg cafeína • 0 mg sódio", carbsG: 31, sodiumMg: 0, caffeineMg: 0 },
        { moment: "1h05–1h10", item: "1x Z2+ Energy Lime", note: "25 g carbo • 100 mg cafeína • 200 mg sódio", carbsG: 25, sodiumMg: 200, caffeineMg: 100 }
      ]
    : [
        { moment: "40 min (opcional)", item: "1x Bananinha Tradicional (30g) ou VO2 C30", note: "23–31 g carbo • 19 mg sódio", carbsG: 23, sodiumMg: 19, caffeineMg: 0 }
      ];

  const totalIntraCarbs = gels.reduce((s, g) => s + g.carbsG, 0);
  const totalIntraSodium = gels.reduce((s, g) => s + g.sodiumMg, 0);
  const gelCaffeineMg = gels.reduce((s, g) => s + (g.caffeineMg || 0), 0);
  const totalSatCaf = 80 + gelCaffeineMg;
  const carbsPerHour = Math.round(totalIntraCarbs / estHours);
  const sodiumPerHour = Math.round(totalIntraSodium / estHours);

  const targets = formatMacrosTarget(ATHLETE_CONFIG.nutrition.dayTemplates.saturday, weightKg);
  const workoutLabel = satEvent ? `${satEvent.name} (${distKm.toFixed(1)} km)` : `Longão (${distKm.toFixed(1)} km)`;

  return {
    key: "saturday",
    dayLabel: `Sábado (${formatDM(satISO)} • ${workoutLabel}${satShoeName ? ` • ${satShoeName}` : ""})`,
    alertsTitle: `⚡ Pontos-Chave — Sábado ${workoutLabel} (${formatDM(satISO)})`,
    badge: is14Plus ? `Longão ${distKm.toFixed(1)} km + Géis (${carbsPerHour} g/h)` : `Longão ${distKm.toFixed(1)} km`,
    targets,
    intraMetrics: {
      durationHoursEst: +estHours.toFixed(2),
      totalCarbsG: totalIntraCarbs,
      carbsGPerHour: carbsPerHour,
      totalSodiumMg: totalIntraSodium,
      sodiumMgPerHour: sodiumPerHour,
      note: `Alvo para treinos de ${Math.round(estHours * 60)} min: 30–60 g carbo/h e 200–400 mg sódio/h. Hoje entrega ~${carbsPerHour} g/h e ~${sodiumPerHour} mg Na/h com 500–650 ml/h de água.`
    },
    alerts: [
      `Treino real agendado: ${workoutLabel}${satShoeName ? ` com ${satShoeName}` : ""}.`,
      `Intra-treino calculado: ${totalIntraCarbs} g de carbo (${carbsPerHour} g/h) + ${totalIntraSodium} mg de sódio (${sodiumPerHour} mg/h) + 500–650 ml/h de água.`,
      "07h00: tome 5–10g de pó de beterraba com o café (pico vasodilatador às 08h30–09h00).",
      ATHLETE_CONFIG.nutrition.creatineRule
    ],
    meals: [
      { time: "07h00", title: "Café Pré-Longão (90 min antes)", macros: is14Plus ? "~430 kcal | 7g P • 72g C • 12g G" : "~390 kcal | 7g P • 62g C • 12g G", detail: `200ml café (sem leite pré-longão) • 100g banana prata + ${is14Plus ? "1 col. sopa (21g)" : "1 col. sobremesa (14g)"} mel • 1 Paçoquita • 1 pct Magic Toast c/ 15g geleia caseira • 5–10g beterraba em pó • 6g creatina (dose única) + UC-II`, highlight: true },
      { time: "08h30–09h00", title: `Durante o Longão (${distKm.toFixed(1)} km)`, macros: `~${totalIntraCarbs * 4} kcal | 0g P • ${totalIntraCarbs}g C • 0g G`, detail: `${gels.length}x gel(is) totalizando ${totalIntraCarbs} g carbo (${carbsPerHour} g/h) e ${totalIntraSodium} mg sódio + 500–650 ml/h de água`, highlight: true },
      { time: "Pós-Treino", title: "Almoço & Jantar de Recuperação", macros: "~1.350 kcal | 153g P • 160g C • 40g G", detail: "140g frango no almoço • 120g carne + 80g iogurte + 30g Whey no jantar + carboidrato alto para repor glicogênio", highlight: false }
    ],
    dailyTotals: {
      milk: "0 ml pré-longão (proteção GI)",
      caffeine: gelCaffeineMg > 0 ? `~${totalSatCaf} mg (200ml café ~80mg + ${gelCaffeineMg}mg géis Z2+)` : "~80 mg (200ml café)",
      caffeineMgEst: totalSatCaf,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels,
    alternatives: [
      { title: "Reforços Pré-Longão (07h00)", items: ["15g geleia caseira", "1 col. sopa (21g) mel (~17g carbo)", "1 Bananinha Tradicional (30g • 23g carbo)"] }
    ]
  };
}

function buildSundayProtocol({ sunISO, weightKg }) {
  const targets = formatMacrosTarget(ATHLETE_CONFIG.nutrition.dayTemplates.sunday, weightKg);
  return {
    key: "sunday",
    dayLabel: `Domingo (${formatDM(sunISO)} • Descanso Total com Café da Tarde)`,
    alertsTitle: `⚡ Pontos-Chave — Domingo Recuperação (${formatDM(sunISO)})`,
    badge: `Meta ~${targets.kcal} • ${targets.protein} proteína`,
    targets,
    intraMetrics: null,
    alerts: [
      `Meta do domingo (dia de descanso): ~${targets.kcal} (${targets.protein} proteína • ${targets.carbs} carbo • ${targets.fat} gordura).`,
      `Proteína garantida: ${targets.protein} (${targets.proteinPerKg}) distribuída em 4 refeições (café, almoço, café da tarde e jantar).`,
      "Estimativa por itens: ~1.710 kcal base dos alimentos + preparo/temperos e margem leve fechando ~1.925 kcal (dentro do teto de ~1.950 kcal)."
    ],
    meals: [
      { time: "08h30", title: "Café da Manhã", macros: "~326 kcal | 24g P • 35g C • 10g G", detail: "300ml leite desnatado + 300ml café coado • Panqueca de banana (1 banana prata + 2 ovos + canela) • 6g creatina (dose única) + UC-II", highlight: false },
      { time: "13h00", title: "Almoço — Tipo Marmita", macros: "~480 kcal | 46g P • 56g C • 8g G", detail: "150g arroz cozido • 120g proteína magra cozida • 100g feijão", highlight: false },
      { time: "16h30", title: "Café da Tarde", macros: "~503 kcal | 33g P • 50g C • 19g G", detail: "300ml leite desnatado + 300ml café coado • Panqueca de banana (1 banana prata + 2 ovos + canela) • 1 pct Magic Toast (6 un.) c/ 1 fatia muçarela e requeijão", highlight: true },
      { time: "20h00", title: "Jantar + Sobremesa", macros: "~398 kcal | 57g P • 20g C • 10g G", detail: "120g carne magra • ~200g salada ou legume leve (abobrinha ou abóbora) • 80g iogurte + 30g Whey Protein", highlight: true }
    ],
    dailyTotals: {
      milk: "600 ml leite desnatado (300ml 08h30 + 300ml 16h30)",
      caffeine: "~240 mg (600ml café coado)",
      caffeineMgEst: 240,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [],
    alternatives: [
      { title: "Resumo de Macros (4 refeições + preparo)", items: ["Café: ~326 kcal (24P / 35C / 10G)", "Almoço: ~480 kcal (46P / 56C / 8G)", "Café da Tarde: ~503 kcal (33P / 50C / 19G)", "Jantar + Whey: ~398 kcal (57P / 20C / 10G)", "Meta fechada c/ preparo: 1.925 kcal (160P / 175C / 65G)"] }
    ]
  };
}

function buildRaceDayProtocol({ raceEvent, raceMeta, shoeName, dateISO, weightKg }) {
  const distKm = raceMeta?.distanceKm || extractDistKm(raceEvent) || 10;
  const name = raceMeta?.name || raceEvent?.name || "Prova";
  const isOver10k = distKm > 10;
  const targets = formatMacrosTarget(ATHLETE_CONFIG.nutrition.dayTemplates.race_day, weightKg);
  const estHours = isOver10k ? 1.95 : 0.88;
  const gels = isOver10k
    ? [
        { moment: "35 min de prova", item: "1x VO2 C30 Banana", note: "31 g carbo • 0 mg cafeína", carbsG: 31, sodiumMg: 0, caffeineMg: 0 },
        { moment: "1h05 de prova", item: "1x Z2+ Energy Lime", note: "25 g carbo • 200 mg sódio • 100 mg cafeína", carbsG: 25, sodiumMg: 200, caffeineMg: 100 },
        { moment: "1h35 (se precisar)", item: "1x Z2+ Iced Coffee", note: "25 g carbo • 200 mg sódio • 150 mg cafeína", carbsG: 25, sodiumMg: 200, caffeineMg: 150 }
      ]
    : [
        { moment: "10–15 min pré-largada (opcional)", item: "1x Bananinha Tradicional (30g)", note: "23 g carbo rápido + goles de água", carbsG: 23, sodiumMg: 19, caffeineMg: 0 }
      ];
  const totalCarbs = gels.reduce((s, g) => s + g.carbsG, 0);
  const totalSodium = gels.reduce((s, g) => s + g.sodiumMg, 0);
  const gelCaffeineMg = gels.reduce((s, g) => s + (g.caffeineMg || 0), 0);
  const totalRaceCaf = 80 + gelCaffeineMg;

  return {
    key: "race_day",
    dayLabel: `Dia de Prova (${formatDM(dateISO)} • ${name} • ${distKm} km)`,
    alertsTitle: `⚡ Pontos-Chave — Dia de Prova (${name})`,
    badge: shoeName ? `Prova • ${shoeName}` : "Modo Prova",
    targets,
    intraMetrics: {
      durationHoursEst: estHours,
      totalCarbsG: totalCarbs,
      carbsGPerHour: Math.round(totalCarbs / estHours),
      totalSodiumMg: totalSodium,
      sodiumMgPerHour: Math.round(totalSodium / estHours),
      note: isOver10k ? `Provas > 10 km: alvo 30–60 g/h de carbo e hidratação nos postos.` : `Provas <= 10 km: largar controlado no 1º km.`
    },
    alerts: [
      `Dia de ${name}! Café 90 min antes apenas com alimentos já testados.`,
      "Pó de beterraba (5–10g) no café 90 min antes da largada.",
      ATHLETE_CONFIG.nutrition.creatineRule
    ],
    meals: [
      { time: "90 min antes", title: "Café Pré-Prova", macros: "~430 kcal | 7g P • 72g C • 12g G", detail: "200ml café (sem leite pré-largada) • 100g banana + 21g mel • 1 pct Magic Toast + 20g geleia • 1 Paçoquita • 5–10g beterraba em pó • 6g creatina (dose única) + UC-II", highlight: true },
      { time: "Prova", title: "Intra-Prova", macros: `~${totalCarbs * 4} kcal | 0g P • ${totalCarbs}g C • 0g G`, detail: isOver10k ? "Géis nos minutos marcados + água nos postos" : "Goles de água nos postos e ritmo progressivo", highlight: true },
      { time: "Pós-Prova", title: "Almoço & Jantar de Recuperação", macros: "~1.350 kcal | 153g P • 160g C • 40g G", detail: "Proteína >= 160g no dia (incluindo 80g iogurte + 30g Whey à noite) + carboidrato + reposição hídrica", highlight: false }
    ],
    dailyTotals: {
      milk: "0 ml pré-prova (proteção GI)",
      caffeine: gelCaffeineMg > 0 ? `~${totalRaceCaf} mg (200ml café + ${gelCaffeineMg}mg géis Z2+)` : "~80 mg (200ml café)",
      caffeineMgEst: totalRaceCaf,
      whey: "30 g Whey (jantar pós-prova)",
      creatine: "6 g no café (dose única)"
    },
    gels,
    alternatives: []
  };
}

/**
 * Gera os protocolos de hoje e de todos os presets sincronizados ao calendário real,
 * além do fechamento da média semanal real (Seg–Dom).
 */
export function buildSynchronizedProtocols({ todayISO, eventsData = [], shoeRotation = null }) {
  const weightKg = ATHLETE_CONFIG.profile.weightKg;
  const bounds = getWeekBoundsMonSun(todayISO);
  const dow = new Date(`${todayISO}T12:00:00Z`).getUTCDay(); // 0=Dom..6=Sáb

  const findEventOn = (iso) => (Array.isArray(eventsData) ? eventsData : []).find(
    (e) => e.start_date_local && e.start_date_local.startsWith(iso)
  ) || null;

  const findShoeFor = (iso) => {
    const item = shoeRotation?.schedule?.find((s) => s.dateISO === iso);
    return item ? item.shoe : null;
  };

  // Para Sábado/Sexta: se já passou sábado desta semana (ex.: hoje é domingo), usa o próximo sábado agendado!
  const targetSatISO = dow === 0 ? bounds.nextSat : bounds.curSat;
  const targetFriISO = addDaysISO(targetSatISO, -1);
  const targetSunISO = addDaysISO(targetSatISO, 1);

  const satEvent = findEventOn(targetSatISO);
  const sundayRace = ATHLETE_CONFIG.targetRaces.find((r) => r.dateISO === targetSunISO) || null;

  // Semana de pico se houver longão >= 17 km na semana relevante
  const peakWeekISOStart = dow === 0 ? bounds.nextMon : bounds.curMon;
  const peakWeekISOEnd = dow === 0 ? bounds.nextSun : bounds.curSun;
  const hasPeakLongRun = (Array.isArray(eventsData) ? eventsData : []).some((e) => {
    const d = (e.start_date_local || "").split("T")[0];
    return d >= peakWeekISOStart && d <= peakWeekISOEnd && extractDistKm(e) >= 17;
  });

  // Treino duplo representativo (hoje se Seg/Ter/Qui, senão próximo Seg/Ter/Qui da janela)
  const doubleRefISO = (dow === 1 || dow === 2 || dow === 4)
    ? todayISO
    : addDaysISO(dow === 0 ? bounds.nextMon : bounds.curMon, dow === 3 ? 3 : 0);
  const doubleEvent = findEventOn(doubleRefISO);

  const doublePreset = buildDoubleDayProtocol({
    workoutEvent: doubleEvent,
    dateISO: doubleRefISO,
    hasPeakLongRun,
    shoeName: findShoeFor(doubleRefISO),
    weightKg
  });
  const wednesdayPreset = buildWednesdayProtocol({
    dateISO: addDaysISO(dow === 0 ? bounds.nextMon : bounds.curMon, 2),
    weightKg
  });
  const fridayPreset = buildFridayProtocol({
    friISO: targetFriISO,
    satEvent,
    satRace: ATHLETE_CONFIG.targetRaces.find((r) => r.dateISO === targetSatISO) || null,
    weightKg
  });
  const saturdayPreset = buildSaturdayProtocol({
    satISO: targetSatISO,
    satEvent,
    satShoeName: findShoeFor(targetSatISO),
    sundayRace,
    weightKg
  });
  const sundayPreset = buildSundayProtocol({
    sunISO: dow === 0 ? todayISO : bounds.curSun,
    weightKg
  });

  // Protocolo real de HOJE
  const todayRaceMeta = ATHLETE_CONFIG.targetRaces.find((r) => r.dateISO === todayISO) || null;
  const todayEvent = findEventOn(todayISO);
  const isTodayRace = Boolean(todayRaceMeta || (todayEvent && /prova/i.test(todayEvent.name || "")));

  let todayProtocol;
  if (isTodayRace) {
    todayProtocol = buildRaceDayProtocol({
      raceEvent: todayEvent,
      raceMeta: todayRaceMeta,
      shoeName: findShoeFor(todayISO) || todayRaceMeta?.shoe,
      dateISO: todayISO,
      weightKg
    });
  } else if (dow === 6) {
    todayProtocol = saturdayPreset;
  } else if (dow === 5) {
    todayProtocol = fridayPreset;
  } else if (dow === 3) {
    todayProtocol = wednesdayPreset;
  } else if (dow === 0) {
    todayProtocol = sundayPreset;
  } else {
    todayProtocol = buildDoubleDayProtocol({
      workoutEvent: todayEvent,
      dateISO: todayISO,
      hasPeakLongRun,
      shoeName: findShoeFor(todayISO),
      weightKg
    });
  }

  // Cálculo da média semanal real (Seg–Dom da semana vigente / próxima se domingo)
  const wMon = dow === 0 ? bounds.nextMon : bounds.curMon;
  const curWeekSatEvent = findEventOn(addDaysISO(wMon, 5));
  const curWeekSatDist = curWeekSatEvent ? extractDistKm(curWeekSatEvent) : 15;
  const tpls = ATHLETE_CONFIG.nutrition.dayTemplates;
  const doubleTpl = hasPeakLongRun ? tpls.double_peak : tpls.double;
  const friTpl = curWeekSatDist >= 18 ? tpls.friday_peak : tpls.friday;

  const weekBreakdown = [
    { day: "Seg (Duplo)", ...doubleTpl },
    { day: "Ter (Duplo)", ...doubleTpl },
    { day: "Qua (Pernas)", ...tpls.wednesday },
    { day: "Qui (Duplo)", ...doubleTpl },
    { day: `Sex (Pré-${curWeekSatDist.toFixed(0)}k)`, ...friTpl },
    { day: `Sáb (${curWeekSatDist.toFixed(0)}k)`, ...tpls.saturday },
    { day: "Dom (Teto)", ...tpls.sunday }
  ];

  const totalKcal = weekBreakdown.reduce((s, d) => s + d.kcal, 0);
  const totalProtein = weekBreakdown.reduce((s, d) => s + d.proteinG, 0);
  const totalCarbs = weekBreakdown.reduce((s, d) => s + d.carbsG, 0);
  const totalFat = weekBreakdown.reduce((s, d) => s + d.fatG, 0);

  const avgDailyKcal = Math.round(totalKcal / 7);
  const avgProteinG = Math.round(totalProtein / 7);
  const avgCarbsG = Math.round(totalCarbs / 7);
  const avgFatG = Math.round(totalFat / 7);
  const estimatedTdeeKcal = ATHLETE_CONFIG.profile.estimatedTdeeWeeklyAvgKcal;
  const dailyNetBalanceKcal = avgDailyKcal - estimatedTdeeKcal;
  const weeklyNetBalanceKcal = dailyNetBalanceKcal * 7;
  const expectedWeeklyWeightChangeKg = Math.round((weeklyNetBalanceKcal / 7700) * 100) / 100;

  const weeklySummary = {
    weekWindowLabel: `${formatDM(wMon)} a ${formatDM(addDaysISO(wMon, 6))}`,
    avgDailyKcal,
    avgProteinG,
    avgCarbsG,
    avgFatG,
    avgProteinPerKg: +(avgProteinG / weightKg).toFixed(2),
    avgCarbsPerKg: +(avgCarbsG / weightKg).toFixed(2),
    estimatedTdeeKcal,
    dailyNetBalanceKcal,
    weeklyNetBalanceKcal,
    expectedWeeklyWeightChangeKg,
    isDeficit: dailyNetBalanceKcal < -100,
    practicalVerdict: dailyNetBalanceKcal < -100
      ? `Déficit líquido real de ~${Math.abs(dailyNetBalanceKcal)} kcal/dia (${Math.abs(weeklyNetBalanceKcal)} kcal/sem ≈ ${Math.abs(expectedWeeklyWeightChangeKg).toFixed(2)} kg/sem), mesmo somando Sexta e Longão.`
      : `Saldo semanal próximo à manutenção (${dailyNetBalanceKcal >= 0 ? "+" : ""}${dailyNetBalanceKcal} kcal/dia). Ajuste domingo/quarta se quiser acelerar a perda de gordura.`,
    days: weekBreakdown
  };

  return {
    today: todayProtocol,
    weeklySummary,
    presets: {
      today: todayProtocol,
      double: doublePreset,
      wednesday: wednesdayPreset,
      friday: fridayPreset,
      saturday: saturdayPreset,
      sunday: sundayPreset
    }
  };
}

