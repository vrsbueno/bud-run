// Motor de nutrição e protocolos diários sincronizados ao calendário real (P0.4 + P0.5).
// Toda meta e toda refeição fecham matematicamente: kcal = 4*P + 4*C + 9*G.
// Premissas fixas travadas em ATHLETE_CONFIG.nutrition.lockedPremises.

import { ATHLETE_CONFIG } from "./athleteConfig.js";
import { addDaysISO, formatDM, getWeekBoundsMonSun } from "./brtDate.js";

function extractDistKm(ev) {
  if (!ev) return 0;
  if (ev.distance && ev.distance > 0) return Math.round((ev.distance / 1000) * 10) / 10;
  const m = (ev.name || "").match(/(\d+(?:[.,]\d+)?)\s*k/i);
  return m ? parseFloat(m[1].replace(",", ".")) : 0;
}

function makeMeal({ time, title, proteinG, carbsG, fatG, detail, highlight = false }) {
  const kcal = 4 * proteinG + 4 * carbsG + 9 * fatG;
  return {
    time,
    title,
    proteinG,
    carbsG,
    fatG,
    kcal,
    macros: `${kcal.toLocaleString("pt-BR")} kcal | ${proteinG}g P • ${carbsG}g C • ${fatG}g G`,
    detail,
    highlight
  };
}

// --- BASES FIXAS IMUTÁVEIS (DIAS ÚTEIS & VÉSPERA) ---
const WEEKDAY_BREAKFAST_DETAIL =
  "Shot matinal • 300ml leite semidesnatado + 300ml café • 2 ovos • 50g cuscuz (seco) (fixo) • muçarela + ricota • 80g mamão + 120g melão + fibras + 30g iogurte • 6g creatina (dose única) + UC-II";

const WEEKDAY_BREAKFAST_MACROS = { proteinG: 36, carbsG: 78, fatG: 21 }; // 645 kcal

const AFTERNOON_BASE_MACROS = { proteinG: 18, carbsG: 50, fatG: 12 }; // 380 kcal
const MAGIC_TOAST_PACK_MACROS = { proteinG: 3, carbsG: 21, fatG: 1 }; // 105 kcal
const AFTERNOON_BOOSTED_MACROS = {
  proteinG: AFTERNOON_BASE_MACROS.proteinG + MAGIC_TOAST_PACK_MACROS.proteinG, // 21g
  carbsG: AFTERNOON_BASE_MACROS.carbsG + MAGIC_TOAST_PACK_MACROS.carbsG, // 71g
  fatG: AFTERNOON_BASE_MACROS.fatG + MAGIC_TOAST_PACK_MACROS.fatG // 13g
}; // 485 kcal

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

function buildDoubleDayProtocol({ workoutEvent, dateISO, shoeName, weightKg }) {
  const tpl = ATHLETE_CONFIG.nutrition.dayTemplates.double;
  const targets = formatMacrosTarget(tpl, weightKg);
  const wName = workoutEvent ? workoutEvent.name : "Treino de Esteira";
  const wDist = workoutEvent ? extractDistKm(workoutEvent) : 6;
  const isQuality = /interval|tiro|rampa|fartlek|ritmo|teste|pirâmide|progressiv|100m/i.test(wName);

  const alerts = [
    `Musculação (17h30–19h15) ➡️ Esteira (${wName} • ${wDist.toFixed(1)} km${shoeName ? ` • ${shoeName}` : ""}): coma a Bananinha Tradicional (30g) às 19h00–19h05 (exclusiva do intra-treino, 10–15 min antes de correr).`,
    `Use inclinação ${ATHLETE_CONFIG.profile.treadmillIncline} na esteira para proteger patela e tíbia.`,
    "Géis Z2+ e VO2 ficam reservados para os Longões de Sábado.",
    "Premissas fixas travadas: 50g cuscuz (seco), 15g doce de leite/geleia, ~210g arroz no almoço (1º item a cortar se estourar o dia) e jantar leve 120–150g.",
    ATHLETE_CONFIG.nutrition.creatineRule
  ];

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
      makeMeal({
        time: "07h15",
        title: "Café da Manhã",
        ...WEEKDAY_BREAKFAST_MACROS,
        detail: WEEKDAY_BREAKFAST_DETAIL,
        highlight: true
      }),
      makeMeal({
        time: "12h00",
        title: "Almoço",
        proteinG: 45,
        carbsG: 68,
        fatG: 14,
        detail: "140g peito de frango (fixo) • 210g arroz cozido (1º item a cortar se estourar o dia) • 50g feijão • Ômega-3 + Betaína/Pepsina + D3 5.000 UI/K2",
        highlight: true
      }),
      makeMeal({
        time: "17h00",
        title: "Café da Tarde + Reforço Pré-Treino",
        ...AFTERNOON_BOOSTED_MACROS,
        detail: "Base fixa (300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • 15g Doce de Leite Zero ou 15g geleia caseira • Évora PW) + Reforço p/ musculação e corrida: 1 pct Magic Toast (6 un.)",
        highlight: true
      }),
      makeMeal({
        time: "19h00",
        title: "Intra-Treino (10–15 min antes da esteira)",
        proteinG: 1,
        carbsG: 23,
        fatG: 0,
        detail: "1x Bananinha Tradicional c/ açúcar (30g • exclusiva do intra-treino) + 350ml água",
        highlight: true
      }),
      makeMeal({
        time: "20h45",
        title: "Jantar + Sobremesa",
        proteinG: 57,
        carbsG: 60,
        fatG: 17,
        detail: "120g coxão mole (fixo) • 120–150g carbo leve (batata, inhame, abóbora japonesa, abobrinha ou arroz — ref. 150g) • salada verde-escura + refri zero • 80g iogurte + 30g Whey • chá",
        highlight: true
      })
    ],
    dailyTotals: {
      milk: "600 ml leite semidesnatado (300ml 07h15 + 300ml 17h00)",
      caffeine: "~440 mg (600ml café ~240mg + Évora PW 200mg)",
      caffeineMgEst: 440,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [
      { moment: "19h00–19h05 (10–15 min pré-esteira)", item: "Bananinha Tradicional c/ açúcar (30g)", note: "23 g carbo rápido • 19 g açúcares • 167 mg potássio • 19 mg sódio" }
    ],
    alternatives: [
      { title: "Carboidratos Leves do Jantar (120–150g cozido)", items: ["Batata inglesa (120–150g)", "Inhame cozido (120–150g)", "Abóbora japonesa (120–150g)", "Abobrinha refogada (150g)", "Arroz branco (120–150g)"] },
      { title: "Regra de Energia Pré-Treino (17h00)", items: ["Magic Toast entra somente quando precisar elevar carboidrato para musculação e corrida (não é item diário fixo)", "Doce de leite zero ou geleia caseira: sempre 15g", "Se estourar as calorias do dia, o 1º corte é o arroz do almoço (~210g)"] }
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
      "Regra da marmita na quarta: se comer os ~210g de arroz do almoço, corte o carbo amiláceo do jantar e fique só com 120g de coxão mole + salada verde-escura + abobrinha refogada + iogurte/Whey.",
      ATHLETE_CONFIG.nutrition.creatineRule
    ],
    meals: [
      makeMeal({
        time: "07h15",
        title: "Café da Manhã",
        ...WEEKDAY_BREAKFAST_MACROS,
        detail: WEEKDAY_BREAKFAST_DETAIL,
        highlight: false
      }),
      makeMeal({
        time: "12h00",
        title: "Almoço",
        proteinG: 46,
        carbsG: 42,
        fatG: 16,
        detail: "140g peito de frango (fixo) • 125g arroz cozido (reduzido de 210g por ser dia sem corrida) • 50g feijão • Ômega-3 + Betaína/Pepsina + D3 5.000 UI/K2",
        highlight: true
      }),
      makeMeal({
        time: "17h00",
        title: "Café da Tarde / Pré-Treino Pernas",
        ...AFTERNOON_BASE_MACROS,
        detail: "300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • 15g Doce de Leite Zero (ou 15g geleia caseira) • Évora PW",
        highlight: false
      }),
      makeMeal({
        time: "20h30",
        title: "Jantar + Sobremesa",
        proteinG: 60,
        carbsG: 40,
        fatG: 16,
        detail: "120g coxão mole (fixo) • 120–140g carbo leve (batata, inhame, abóbora japonesa ou abobrinha) — se comeu os ~210g de arroz da marmita no almoço, corte o carbo amiláceo à noite e fique só na salada/abobrinha • 80g iogurte + 30g Whey • chá",
        highlight: true
      })
    ],
    dailyTotals: {
      milk: "600 ml leite semidesnatado (300ml 07h15 + 300ml 17h00)",
      caffeine: "~440 mg (600ml café ~240mg + Évora PW 200mg)",
      caffeineMgEst: 440,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [],
    alternatives: [
      { title: "Carboidratos Leves do Jantar (120–140g cozido)", items: ["Batata inglesa (120–140g)", "Inhame cozido (120–140g)", "Abóbora japonesa (140g)", "Abobrinha refogada (150g)"] }
    ]
  };
}

function buildFridayProtocol({ friISO, satEvent, satRace, weightKg }) {
  const satDistKm = satEvent ? extractDistKm(satEvent) : (satRace ? satRace.distanceKm : 0);
  const pastaRawG = satDistKm >= 20 ? 140 : satDistKm >= 18 ? 120 : satDistKm >= 15 ? 100 : satDistKm >= 12 ? 90 : 80;
  const esfihasCount = satDistKm >= 20 ? 6 : satDistKm >= 15 ? 4 : 2;
  const esfihasEach = esfihasCount / 2;
  const esfihasLabel = `${esfihasCount} esfihas abertas (${esfihasEach} de carne e ${esfihasEach} de frango)`;

  // Refeições 1, 2 e 3 fixas: 102g P • 217g C • 48g G (1.708 kcal).
  // Jantar escala pela distância do longão de sábado até o teto de 3.000 kcal / 410g C (>= 20 km).
  const dinnerP = 58;
  const dinnerC = satDistKm >= 20 ? 193 : satDistKm >= 18 ? 168 : satDistKm >= 15 ? 143 : satDistKm >= 12 ? 103 : 88;
  const dinnerG = satDistKm >= 20 ? 32 : satDistKm >= 15 ? 27 : 22;

  const totalP = 102 + dinnerP; // 160g
  const totalC = 217 + dinnerC;
  const totalG = 48 + dinnerG;
  const targets = formatMacrosTarget({
    proteinG: totalP,
    carbsG: totalC,
    fatG: totalG,
    kcal: 4 * totalP + 4 * totalC + 9 * totalG,
    waterL: satDistKm >= 18 ? "3,5 L" : "3,2 L"
  }, weightKg);

  const satLabel = satEvent
    ? `${satEvent.name} (${satDistKm.toFixed(1)} km)`
    : (satRace ? `${satRace.name} (${satDistKm.toFixed(1)} km)` : "Sem longão agendado no sábado");

  return {
    key: "friday",
    dayLabel: `Sexta-feira (${formatDM(friISO)} • Pré-${satDistKm >= 12 ? "Longão" : "Sábado"} ${satDistKm > 0 ? `${satDistKm.toFixed(1)} km` : ""})`,
    alertsTitle: `⚡ Pontos-Chave — Sexta Pré-Sábado (${formatDM(friISO)})`,
    badge: `Carb-Loading (${targets.carbs} • Pré-${satDistKm > 0 ? `${satDistKm.toFixed(0)}k` : "Sáb"})`,
    targets,
    intraMetrics: null,
    alerts: [
      `Amanhã (Sábado ${formatDM(addDaysISO(friISO, 1))}): ${satLabel}.`,
      `O carboidrato do jantar varia com a distância do longão de sábado (hoje: ${targets.kcal} e ${targets.carbs} de carboidrato / ${targets.carbsPerKg}; teto de 3.000 kcal / 410g C em ≥ 20 km). Café, almoço (210g arroz) e café da tarde (15g doce de leite/geleia) ficam fixos.`,
      `Jantar estratégico: ${pastaRawG}g macarrão cru com 1 lata atum (120g drenado), molho de tomate e fio de azeite OU ${esfihasLabel}.`,
      "Série B (Costas/Bíceps) na academia: sem abdômen quando houver Longão no sábado."
    ],
    meals: [
      makeMeal({
        time: "07h15",
        title: "Café da Manhã",
        ...WEEKDAY_BREAKFAST_MACROS,
        detail: WEEKDAY_BREAKFAST_DETAIL,
        highlight: false
      }),
      makeMeal({
        time: "12h00",
        title: "Almoço",
        proteinG: 45,
        carbsG: 68,
        fatG: 14,
        detail: "140g peito de frango (fixo) • 210g arroz cozido • 50g feijão • Ômega-3 + Betaína/Pepsina + D3 5.000 UI/K2",
        highlight: false
      }),
      makeMeal({
        time: "17h00",
        title: "Café da Tarde + Reforço Carb-Loading",
        ...AFTERNOON_BOOSTED_MACROS,
        detail: "Base fixa (300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • 15g Doce de Leite Zero ou 15g geleia caseira) + Reforço carb-loading / pré-Série B: 1 pct Magic Toast (6 un.) (sem Évora PW)",
        highlight: false
      }),
      makeMeal({
        time: "20h30",
        title: "Jantar Carb-Loading + Sobremesa",
        proteinG: dinnerP,
        carbsG: dinnerC,
        fatG: dinnerG,
        detail: `${pastaRawG}g macarrão cru c/ 1 lata atum (120g drenado), molho de tomate e fio de azeite OU ${esfihasLabel} + refri zero • 80g iogurte + 30g Whey`,
        highlight: true
      })
    ],
    dailyTotals: {
      milk: "600 ml leite semidesnatado (300ml 07h15 + 300ml 17h00)",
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
        makeMeal({
          time: "07h15",
          title: "Café da Manhã",
          ...WEEKDAY_BREAKFAST_MACROS,
          detail: WEEKDAY_BREAKFAST_DETAIL,
          highlight: false
        }),
        makeMeal({
          time: "12h00",
          title: "Almoço Pré-Prova",
          proteinG: 45,
          carbsG: 68,
          fatG: 14,
          detail: "140g peito de frango (fixo) • 210g arroz cozido • 50g feijão • Ômega-3 + D3/K2",
          highlight: true
        }),
        makeMeal({
          time: "17h00",
          title: "Café da Tarde + Reforço Pré-Prova",
          ...AFTERNOON_BOOSTED_MACROS,
          detail: "Base fixa (300ml leite semidesnatado + 300ml café • 1 fatia muçarela • 100g banana prata c/ canela • 15g Doce de Leite Zero ou 15g geleia caseira) + Reforço pré-prova: 1 pct Magic Toast (6 un.)",
          highlight: false
        }),
        makeMeal({
          time: "20h00",
          title: "Jantar Carb-Loading Leve + Sobremesa",
          proteinG: 58,
          carbsG: 133,
          fatG: 17,
          detail: "150g macarrão cru c/ atum ou frango leve • 80g iogurte + 30g Whey • dormir cedo",
          highlight: true
        })
      ],
      dailyTotals: {
        milk: "600 ml leite semidesnatado (300ml 07h15 + 300ml 17h00)",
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
        { moment: "40 min (opcional)", item: "1x Bananinha Tradicional c/ açúcar (30g)", note: "23 g carbo • 19 mg sódio", carbsG: 23, sodiumMg: 19, caffeineMg: 0 }
      ];

  const totalIntraCarbs = gels.reduce((s, g) => s + g.carbsG, 0);
  const totalIntraSodium = gels.reduce((s, g) => s + g.sodiumMg, 0);
  const gelCaffeineMg = gels.reduce((s, g) => s + (g.caffeineMg || 0), 0);
  const totalSatCaf = 80 + gelCaffeineMg;
  const carbsPerHour = Math.round(totalIntraCarbs / estHours);
  const sodiumPerHour = Math.round(totalIntraSodium / estHours);

  const intraP = is14Plus ? 0 : 1;
  const intraC = totalIntraCarbs;
  const almocoC = is18Plus ? 120 : is14Plus ? 110 : 98;
  const jantarP = 69 - intraP;
  const jantarC = 49;

  const satTotalP = 8 + intraP + 65 + 18 + jantarP; // 160g
  const satTotalC = 85 + intraC + almocoC + 50 + jantarC; // 385 (18+), 350 (14+), 305 (<14)
  const satTotalG = 6 + 0 + 28 + 12 + 29; // 75g
  const targets = formatMacrosTarget({
    proteinG: satTotalP,
    carbsG: satTotalC,
    fatG: satTotalG,
    kcal: 4 * satTotalP + 4 * satTotalC + 9 * satTotalG,
    waterL: ATHLETE_CONFIG.nutrition.dayTemplates.saturday.waterL
  }, weightKg);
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
      "06h15: tome 5–10g de pó de beterraba com o café pré-longão (pico vasodilatador às 07h45).",
      ATHLETE_CONFIG.nutrition.creatineRule
    ],
    meals: [
      makeMeal({
        time: "06h15",
        title: "Café Pré-Longão (90 min antes)",
        proteinG: 8,
        carbsG: 85,
        fatG: 6,
        detail: "200ml café (sem leite pré-longão) • 100g banana prata + 1 col. sopa (21g) mel • 1 Paçoquita • 1 pct Magic Toast (6 un.) c/ 15g geleia caseira • 5–10g beterraba em pó • 6g creatina (dose única) + UC-II",
        highlight: true
      }),
      makeMeal({
        time: "07h45",
        title: `Durante o Longão (${distKm.toFixed(1)} km)`,
        proteinG: intraP,
        carbsG: intraC,
        fatG: 0,
        detail: `${gels.length}x item(ns) intra-treino totalizando ${totalIntraCarbs} g carbo (${carbsPerHour} g/h) e ${totalIntraSodium} mg sódio + 500–650 ml/h de água`,
        highlight: true
      }),
      makeMeal({
        time: "12h00",
        title: "Almoço Pós-Longão",
        proteinG: 65,
        carbsG: almocoC,
        fatG: 28,
        detail: "Refeição de reposição pós-longão: proteína magra (~180g frango/carne) + arroz (~210–250g) + feijão + acompanhamentos • Ômega-3 + D3 5.000 UI/K2",
        highlight: false
      }),
      makeMeal({
        time: "17h00",
        title: "Café da Tarde",
        ...AFTERNOON_BASE_MACROS,
        detail: "300ml leite semidesnatado + café (ou descafeinado) • 1 fatia muçarela • 100g banana prata c/ canela • 15g Doce de Leite Zero (ou 15g geleia caseira)",
        highlight: false
      }),
      makeMeal({
        time: "20h30",
        title: "Jantar de Recuperação + Sobremesa",
        proteinG: jantarP,
        carbsG: jantarC,
        fatG: 29,
        detail: "120g coxão mole (fixo) • carboidrato leve de reposição (120–150g) • salada • 80g iogurte + 30g Whey",
        highlight: false
      })
    ],
    dailyTotals: {
      milk: "300 ml leite semidesnatado (17h00 • 0 ml pré-longão)",
      caffeine: gelCaffeineMg > 0 ? `~${totalSatCaf} mg (200ml café ~80mg + ${gelCaffeineMg}mg géis Z2+)` : "~80 mg (200ml café)",
      caffeineMgEst: totalSatCaf,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels,
    alternatives: [
      { title: "Reforços Pré-Longão (06h15)", items: ["15g geleia caseira (fixo)", "1 col. sopa (21g) mel (~17g carbo)", "1 pct Magic Toast (6 un.) para energia do longão"] }
    ]
  };
}

function buildSundayProtocol({ sunISO, weightKg }) {
  const targets = formatMacrosTarget(ATHLETE_CONFIG.nutrition.dayTemplates.sunday, weightKg);
  const ceiling = ATHLETE_CONFIG.nutrition.dayTemplates.sunday_ceiling;
  const meals = [
    makeMeal({
      time: "08h30",
      title: "Café da Manhã",
      proteinG: 24,
      carbsG: 39,
      fatG: 13,
      detail: "300ml leite desnatado + 300ml café coado • Panqueca de banana (1 banana prata + 2 ovos + canela) • 6g creatina (dose única) + UC-II",
      highlight: false
    }),
    makeMeal({
      time: "12h30",
      title: "Almoço — Tipo Marmita",
      proteinG: 46,
      carbsG: 59,
      fatG: 13,
      detail: "150g arroz cozido • 120g proteína magra cozida • 100g feijão",
      highlight: false
    }),
    makeMeal({
      time: "17h00",
      title: "Café da Tarde",
      proteinG: 33,
      carbsG: 56,
      fatG: 23,
      detail: "300ml leite desnatado + 300ml café coado • Panqueca de banana (1 banana prata + 2 ovos + canela) • 1 pct Magic Toast (6 un.) c/ 1 fatia muçarela e requeijão",
      highlight: true
    }),
    makeMeal({
      time: "20h00",
      title: "Jantar + Sobremesa",
      proteinG: 57,
      carbsG: 21,
      fatG: 16,
      detail: "120g carne magra • ~200g salada ou legume leve (abobrinha ou abóbora) • 80g iogurte + 30g Whey Protein",
      highlight: true
    })
  ];

  return {
    key: "sunday",
    dayLabel: `Domingo (${formatDM(sunISO)} • Plano Enxuto 1.925 kcal | Teto 2.255 kcal)`,
    alertsTitle: `⚡ Pontos-Chave — Domingo Recuperação (${formatDM(sunISO)})`,
    badge: "Plano 1.925 kcal • Teto 2.255 kcal",
    targets,
    intraMetrics: null,
    alerts: [
      `Plano enxuto do dia (descanso com café da tarde): ${targets.kcal} (${targets.protein} proteína • ${targets.carbs} carbo • ${targets.fat} gordura).`,
      `Teto máximo de domingo travado em ${ceiling.kcal.toLocaleString("pt-BR")} kcal (${ceiling.proteinG}g P • ${ceiling.carbsG}g C • ${ceiling.fatG}g G) — margem de até +${ceiling.kcal - targets.rawKcal} kcal sem quebrar o déficit semanal.`,
      `Proteína garantida: ${targets.protein} (${targets.proteinPerKg}) distribuída nas 4 refeições (soma exata com preparo/temperos inclusos).`
    ],
    meals,
    dailyTotals: {
      milk: "600 ml leite desnatado (300ml 08h30 + 300ml 17h00)",
      caffeine: "~240 mg (600ml café coado)",
      caffeineMgEst: 240,
      whey: "30 g Whey (jantar c/ 80g iogurte)",
      creatine: "6 g no café (dose única)"
    },
    gels: [],
    alternatives: [
      {
        title: "Fechamento Exato (4 refeições c/ preparo incluso)",
        items: [
          ...meals.map((m) => `${m.title}: ${m.kcal} kcal (${m.proteinG}P / ${m.carbsG}C / ${m.fatG}G)`),
          `Total do plano: ${targets.kcal} (${targets.proteinG}P / ${targets.carbsG}C / ${targets.fatG}G)`,
          `Teto máximo do domingo: ${ceiling.kcal.toLocaleString("pt-BR")} kcal (${ceiling.proteinG}P / ${ceiling.carbsG}C / ${ceiling.fatG}G)`
        ]
      }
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
        { moment: "10–15 min pré-largada (opcional)", item: "1x Bananinha Tradicional c/ açúcar (30g)", note: "23 g carbo rápido + goles de água", carbsG: 23, sodiumMg: 19, caffeineMg: 0 }
      ];
  const totalCarbs = gels.reduce((s, g) => s + g.carbsG, 0);
  const totalSodium = gels.reduce((s, g) => s + g.sodiumMg, 0);
  const gelCaffeineMg = gels.reduce((s, g) => s + (g.caffeineMg || 0), 0);
  const totalRaceCaf = 80 + gelCaffeineMg;

  const intraP = isOver10k ? 0 : 1;
  const intraC = totalCarbs;
  const almocoC = isOver10k ? 74 : 112;
  const jantarP = 69 - intraP;
  const jantarC = 205 - intraC - almocoC;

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
      note: isOver10k ? "Provas > 10 km: alvo 30–60 g/h de carbo e hidratação nos postos." : "Provas <= 10 km: largar controlado no 1º km."
    },
    alerts: [
      `Dia de ${name}! Café 90 min antes apenas com alimentos já testados.`,
      "Pó de beterraba (5–10g) no café 90 min antes da largada.",
      ATHLETE_CONFIG.nutrition.creatineRule
    ],
    meals: [
      makeMeal({
        time: "90 min antes",
        title: "Café Pré-Prova",
        proteinG: 8,
        carbsG: 85,
        fatG: 6,
        detail: "200ml café (sem leite pré-largada) • 100g banana prata + 21g mel • 1 pct Magic Toast (6 un.) + 15g geleia caseira • 1 Paçoquita • 5–10g beterraba em pó • 6g creatina (dose única) + UC-II",
        highlight: true
      }),
      makeMeal({
        time: "Prova",
        title: "Intra-Prova",
        proteinG: intraP,
        carbsG: intraC,
        fatG: 0,
        detail: isOver10k ? "Géis nos minutos marcados + água nos postos" : "1x Bananinha Tradicional (30g) pré-largada (opcional) + goles de água nos postos",
        highlight: true
      }),
      makeMeal({
        time: "12h00",
        title: "Almoço Pós-Prova",
        proteinG: 65,
        carbsG: almocoC,
        fatG: 24,
        detail: "Proteína magra (~180g frango/carne) + carboidrato + reposição hídrica • Ômega-3 + D3 5.000 UI/K2",
        highlight: false
      }),
      makeMeal({
        time: "17h00",
        title: "Café da Tarde",
        ...AFTERNOON_BASE_MACROS,
        detail: "300ml leite semidesnatado + café • 1 fatia muçarela • 100g banana prata c/ canela • 15g Doce de Leite Zero (ou 15g geleia caseira)",
        highlight: false
      }),
      makeMeal({
        time: "Noite",
        title: "Jantar + Sobremesa",
        proteinG: jantarP,
        carbsG: jantarC,
        fatG: 28,
        detail: "120g coxão mole (fixo) • carboidrato leve (120–150g) • salada • 80g iogurte + 30g Whey (bate 160g proteína no dia)",
        highlight: false
      })
    ],
    dailyTotals: {
      milk: "300 ml leite semidesnatado (17h00 • 0 ml pré-prova)",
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
 * respeitando as metas diárias travadas (sem mutação silenciosa por distância do longão).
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

  // Para Sábado/Sexta: se já passou sábado desta semana (ex.: hoje é domingo), usa o próximo sábado agendado.
  const targetSatISO = dow === 0 ? bounds.nextSat : bounds.curSat;
  const targetFriISO = addDaysISO(targetSatISO, -1);
  const targetSunISO = addDaysISO(targetSatISO, 1);

  const satEvent = findEventOn(targetSatISO);
  const sundayRace = ATHLETE_CONFIG.targetRaces.find((r) => r.dateISO === targetSunISO) || null;

  // Treino duplo representativo (hoje se Seg/Ter/Qui, senão próximo Seg/Ter/Qui da janela)
  const doubleRefISO = (dow === 1 || dow === 2 || dow === 4)
    ? todayISO
    : addDaysISO(dow === 0 ? bounds.nextMon : bounds.curMon, dow === 3 ? 3 : 0);
  const doubleEvent = findEventOn(doubleRefISO);

  const doublePreset = buildDoubleDayProtocol({
    workoutEvent: doubleEvent,
    dateISO: doubleRefISO,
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
      shoeName: findShoeFor(todayISO),
      weightKg
    });
  }

  // Cálculo da média semanal real (Seg–Dom da semana vigente / próxima se domingo)
  const wMon = dow === 0 ? bounds.nextMon : bounds.curMon;
  const curWeekSatISO = addDaysISO(wMon, 5);
  const curWeekSatEvent = findEventOn(curWeekSatISO);
  const curWeekSatDist = curWeekSatEvent ? extractDistKm(curWeekSatEvent) : 15;
  const tpls = ATHLETE_CONFIG.nutrition.dayTemplates;
  const friForWeek = buildFridayProtocol({
    friISO: addDaysISO(wMon, 4),
    satEvent: curWeekSatEvent,
    satRace: ATHLETE_CONFIG.targetRaces.find((r) => r.dateISO === curWeekSatISO) || null,
    weightKg
  });
  const satForWeek = buildSaturdayProtocol({
    satISO: curWeekSatISO,
    satEvent: curWeekSatEvent,
    satShoeName: findShoeFor(curWeekSatISO),
    sundayRace: ATHLETE_CONFIG.targetRaces.find((r) => r.dateISO === addDaysISO(wMon, 6)) || null,
    weightKg
  });
  const toDayMacroRow = (proto) => ({
    proteinG: proto.targets.proteinG,
    carbsG: proto.targets.carbsG,
    fatG: proto.targets.fatG,
    kcal: proto.targets.rawKcal
  });

  const weekBreakdown = [
    { day: "Seg (Duplo)", ...tpls.double },
    { day: "Ter (Duplo)", ...tpls.double },
    { day: "Qua (Pernas)", ...tpls.wednesday },
    { day: "Qui (Duplo)", ...tpls.double },
    { day: `Sex (Pré-${curWeekSatDist.toFixed(0)}k)`, ...toDayMacroRow(friForWeek) },
    { day: `Sáb (${curWeekSatDist.toFixed(0)}k)`, ...toDayMacroRow(satForWeek) },
    { day: "Dom (Plano 1.925 • Teto 2.255)", ...tpls.sunday }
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

  const ceilingTotalKcal = totalKcal - tpls.sunday.kcal + tpls.sunday_ceiling.kcal;
  const ceilingAvgDailyKcal = Math.round(ceilingTotalKcal / 7);
  const ceilingDailyNetBalanceKcal = ceilingAvgDailyKcal - estimatedTdeeKcal;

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
      ? `Plano semanal: média ~${avgDailyKcal.toLocaleString("pt-BR")} kcal/dia (déficit real de ~${Math.abs(dailyNetBalanceKcal)} kcal/dia ≈ ${Math.abs(expectedWeeklyWeightChangeKg).toFixed(2)} kg/sem). Mesmo usando o teto de domingo (2.255 kcal), a média fica em ~${ceilingAvgDailyKcal.toLocaleString("pt-BR")} kcal/dia (déficit de ~${Math.abs(ceilingDailyNetBalanceKcal)} kcal/dia).`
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
