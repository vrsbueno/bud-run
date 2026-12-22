import test from "node:test";
import assert from "node:assert/strict";

import { ATHLETE_CONFIG } from "../lib/athleteConfig.js";
import {
  calculateSegDomWeeks,
  computeDailyPMC,
  computeRunRTSS,
  evaluateVolumeProgression
} from "../lib/loadEngine.js";
import { evaluateReadiness, normalizeAlcoholCategory } from "../lib/readinessEngine.js";
import { buildSynchronizedProtocols } from "../lib/nutritionEngine.js";
import {
  buildWeeklyShoeRotation,
  computeBestSegmentsFromStreams,
  computeShoeAccumulatedKm,
  estimateScheduledEventMetrics,
  evaluateGoalViability,
  extractTodayPersonalRecords,
  mergePersonalRecordsWithOverrides,
  normalizeAndEnrichRuns
} from "../lib/runningEngine.js";

test("P0.2: FC repouso +20 bpm (74 vs basal 54) com TSB -5.1 gera alerta vermelho conservador, nunca ótimo", () => {
  const wellness = [
    { id: "2026-12-08", restingHR: 54 },
    { id: "2026-12-09", restingHR: 54 },
    { id: "2026-12-10", restingHR: 53 },
    { id: "2026-12-11", restingHR: 54 },
    { id: "2026-12-12", restingHR: 74 }
  ];
  const res = evaluateReadiness({
    todayISO: "2026-12-12",
    wellnessArr: wellness,
    loadSummary: { ctl: 8.3, atl: 13.4, tsb: -5.1, acwr: 1.61 },
    todayWorkout: { name: "Longão 15km" }
  });

  assert.equal(res.semaphore, "red");
  assert.equal(res.verdictSimple, "Segura o treino hoje");
  assert.doesNotMatch(res.verdictSimple + " " + res.headlinePlain, /ótimo|estável/i);
  assert.equal(res.rhrIsToday, true);
  assert.equal(res.rhrRefDateBR, "12/12");
});

test("P0.2: FC repouso +5 bpm nunca resulta em semáforo verde", () => {
  const wellness = [
    { id: "2026-12-09", restingHR: 52 },
    { id: "2026-12-10", restingHR: 52 },
    { id: "2026-12-11", restingHR: 52 },
    { id: "2026-12-12", restingHR: 57 }
  ];
  const res = evaluateReadiness({
    todayISO: "2026-12-12",
    wellnessArr: wellness,
    loadSummary: { ctl: 25, atl: 24, tsb: 1, acwr: 0.96 },
    todayWorkout: { name: "Rodagem 6k Leve" }
  });

  assert.notEqual(res.semaphore, "green");
  assert.equal(res.semaphore, "yellow");
});

test("P0.2: Sem leitura de FC hoje (13/12) após 74 bpm ontem (12/12) não exibe 74 como se fosse de hoje", () => {
  const wellness = [
    { id: "2026-12-09", restingHR: 49 },
    { id: "2026-12-10", restingHR: 50 },
    { id: "2026-12-11", restingHR: 52 },
    { id: "2026-12-12", restingHR: 74 },
    { id: "2026-12-13", restingHR: null }
  ];
  const res = evaluateReadiness({
    todayISO: "2026-12-13",
    wellnessArr: wellness,
    loadSummary: { ctl: 8.3, atl: 13.4, tsb: -5.1, acwr: 1.61 },
    todayWorkout: { name: "Descanso de Corrida" },
    tomorrowWorkout: { name: "Rodagem 6k Leve" }
  });

  assert.equal(res.rhrIsToday, false);
  assert.equal(res.rhrToday, null);
  assert.equal(res.rhrRefDateBR, "12/12");
  assert.notEqual(res.semaphore, "green");
});

test("P0.3: computeRunRTSS e computeDailyPMC batem exatamente com cálculo manual EWMA 42d/7d", () => {
  // 1h exata no ritmo limiar (5'36"/km = 336s/km => 10.7142857 km em 3600s) => rTSS = 100.0
  const rtss = computeRunRTSS({ distKm: 3600 / 336, movingTimeSec: 3600, elevationM: 0, thresholdPaceSecPerKm: 336 });
  assert.equal(rtss, 100);

  // Cálculo manual de 2 dias a partir de CTL=0, ATL=0:
  // Dia 1 (TSS=100): CTL1 = 100/42 = 2.38095 -> 2.4 | ATL1 = 100/7 = 14.2857 -> 14.3 | TSB1 = 2.38095 - 14.2857 = -11.9
  // Dia 2 (TSS=0):   CTL2 = 2.38095 * (41/42) = 2.32426 -> 2.3 | ATL2 = 14.2857 * (6/7) = 12.2449 -> 12.2 | TSB2 = -9.9
  const pmc = computeDailyPMC({
    runs: [{ date: "2026-12-01", rTSS: 100 }],
    startISO: "2026-12-01",
    endISO: "2026-12-02"
  });
  assert.equal(pmc.series90d.length, 2);
  assert.equal(pmc.series90d[0].ctl, 2.4);
  assert.equal(pmc.series90d[0].atl, 14.3);
  assert.equal(pmc.series90d[0].tsb, -11.9);
  assert.equal(pmc.series90d[1].ctl, 2.3);
  assert.equal(pmc.series90d[1].atl, 12.2);
  assert.equal(pmc.series90d[1].tsb, -9.9);
});

test("P0.3 + P0.4: Semanas Seg-Dom, semana futura aparece como planejada e salto 29->37km (+27,6%) dispara alerta", () => {
  const completed = [
    { date: "2026-11-30", distKm: 6.0 },
    { date: "2026-12-01", distKm: 6.0 },
    { date: "2026-12-03", distKm: 6.3 },
    { date: "2026-12-08", distKm: 6.0 },
    { date: "2026-12-10", distKm: 8.0 },
    { date: "2026-12-12", distKm: 15.0 }
  ];
  const dec = calculateSegDomWeeks(2026, 12, completed, ATHLETE_CONFIG.december2026Fallback, "2026-12-13");

  // Semana 1 começa em 30/11 (segunda) pela regra do calendário
  assert.equal(dec.weeks[0].startISO, "2026-11-30");
  // Semana 2 (07/12 a 13/12) realizada = 29.0 km
  assert.equal(dec.weeks[1].rawKm, 29);
  // Semana 3 (14/12 a 20/12) futura deve estar como planned (37.0 km)
  assert.equal(dec.weeks[2].status, "planned");
  assert.equal(dec.weeks[2].plannedKm, 37);
  assert.match(dec.weeks[2].km, /plan\./);

  const prog = evaluateVolumeProgression({ weeksList: dec.weeks, todayISO: "2026-12-13" });
  const wJump = prog.alerts.find((a) => a.type === "weekly_volume_jump" && a.currKm === 37);
  assert.ok(wJump);
  assert.equal(wJump.prevKm, 29);
  assert.equal(wJump.deltaPct, 27.6);
  const lJump = prog.alerts.find((a) => a.type === "long_run_jump" && a.currLongKm === 18);
  assert.ok(lJump);
  assert.equal(lJump.prevLongKm, 15);
  assert.equal(lJump.deltaPct, 20);
});

test("P0.4 + P0.5: Protocolos em 13/12 (Domingo) sincronizam Sábado 18km e fecham macros 4P+4C+9G sem erro", () => {
  for (const [key, tpl] of Object.entries(ATHLETE_CONFIG.nutrition.dayTemplates)) {
    const calc = 4 * tpl.proteinG + 4 * tpl.carbsG + 9 * tpl.fatG;
    assert.equal(calc, tpl.kcal, `Template ${key} deve fechar matematicamente`);
    assert.equal(tpl.proteinG, 160, `Template ${key} deve manter proteína fixa em 160g`);
  }
  assert.equal(ATHLETE_CONFIG.nutrition.creatineDailyG, 6);

  const rot = buildWeeklyShoeRotation(ATHLETE_CONFIG.december2026Fallback, "2026-12-14", "2026-12-20", "2026-12-13", true);
  const proto = buildSynchronizedProtocols({
    todayISO: "2026-12-13",
    eventsData: ATHLETE_CONFIG.december2026Fallback,
    shoeRotation: rot
  });

  // Em 13/12 (Domingo), a aba de Sábado deve mostrar o próximo longão real (19/12 • 18.0 km), nunca 6.0 km!
  assert.match(proto.presets.saturday.dayLabel, /18\.0 km/);
  assert.doesNotMatch(proto.presets.saturday.dayLabel, /6\.0 km/);
  // E a aba de Sexta deve apontar para o Longão 18km de Sábado
  assert.match(proto.presets.friday.alerts[0], /Longão 18km/);
  assert.ok(proto.weeklySummary.avgDailyKcal > 0);
  // Totais diários de leite, cafeína, whey e creatina 6g presentes em todos os presets
  for (const [k, p] of Object.entries(proto.presets)) {
    assert.ok(p.dailyTotals?.milk, `Preset ${k} deve informar total de leite`);
    assert.ok(p.dailyTotals?.caffeine, `Preset ${k} deve informar total de cafeína`);
    assert.ok(p.dailyTotals?.whey, `Preset ${k} deve informar total de Whey`);
    assert.match(p.dailyTotals?.creatine || "", /6 g/, `Preset ${k} deve informar 6 g de creatina`);
  }
});

test("Itens 1, 2, 4 e 10: Provas 04/04 e 24/04/2027, recordes c/ fonte, Jan/2027 sem planilha e álcool no check-in", () => {
  const meia = ATHLETE_CONFIG.targetRaces.find((r) => r.name.includes("Meia Maratona"));
  const praias = ATHLETE_CONFIG.targetRaces.find((r) => r.name.includes("28 Praias"));
  assert.equal(meia?.dateBR, "04/04/2027");
  assert.equal(praias?.dateBR, "24/04/2027");

  const pr3 = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 3);
  const pr5 = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 5);
  const pr10 = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 10);
  const pr15 = ATHLETE_CONFIG.personalRecords.find((p) => p.distanceKm === 15);
  assert.equal(pr3?.secondary?.time, "14:54");
  assert.equal(pr5?.primary?.time, "25:20");
  assert.equal(pr10?.primary?.time, "56:27");
  assert.equal(pr15?.primary?.time, "1:25:24");
  assert.ok(pr3?.secondary?.source && pr5?.primary?.source && pr10?.primary?.source && pr15?.primary?.source);

  // Janeiro de 2027 sem eventos não pode aparecer como "0.0 km"
  const jan27 = calculateSegDomWeeks(2027, 1, [], [], "2026-12-13");
  assert.equal(jan27.totalPlannedKm, 0);
  assert.ok(jan27.weeks.every((w) => w.km === "Sem planilha"));

  // Álcool >= 2 doses no Check-in 15s gera atenção
  const resAlcLight = evaluateReadiness({
    todayISO: "2026-12-13",
    wellnessArr: [{ id: "2026-12-13", restingHR: 54 }],
    loadSummary: { ctl: 31, atl: 32, tsb: -1, acwr: 1.03 },
    checkinToday: { sleepHours: 7.5, patellarPain: 0, tibialPain: 0 },
    checkinYesterday: { alcoholCategory: "light", caffeineMg: 240 }
  });
  assert.equal(resAlcLight.semaphore, "green");

  const resAlcMod = evaluateReadiness({
    todayISO: "2026-12-13",
    wellnessArr: [{ id: "2026-12-13", restingHR: 54 }],
    loadSummary: { ctl: 31, atl: 32, tsb: -1, acwr: 1.03 },
    checkinToday: { sleepHours: 7.5, patellarPain: 0, tibialPain: 0 },
    checkinYesterday: { alcoholCategory: "moderate", caffeineMg: 240 }
  });
  assert.equal(resAlcMod.semaphore, "yellow");

  const resAlcHeavy = evaluateReadiness({
    todayISO: "2026-12-13",
    wellnessArr: [{ id: "2026-12-13", restingHR: 54 }],
    loadSummary: { ctl: 31, atl: 32, tsb: -1, acwr: 1.03 },
    checkinToday: { sleepHours: 7.5, patellarPain: 0, tibialPain: 0 },
    checkinYesterday: { alcoholCategory: "heavy", caffeineMg: 240 }
  });
  assert.equal(resAlcHeavy.semaphore, "red");

  assert.equal(normalizeAlcoholCategory(null, 0), "none");
  assert.equal(normalizeAlcoholCategory(null, 2), "light");
  assert.equal(normalizeAlcoholCategory(null, 4), "moderate");
  assert.equal(normalizeAlcoholCategory(null, 5), "heavy");
});

test("Itens 9, 12 e 14: Km automático dos tênis (print Strava + override), sem cobrança/HRV e periodização termina nas provas", () => {
  // Item 9c/9d: valores exatos do print do Strava
  const baseShoes = computeShoeAccumulatedKm({
    shoes: ATHLETE_CONFIG.shoes,
    runs: [],
    snapshotDateISO: "2026-12-13"
  });
  const byName = Object.fromEntries(baseShoes.map((s) => [s.name, s]));
  assert.equal(byName["Nimbus 28"].totalKm, 84.1);
  assert.equal(byName["Novablast 5 Preto"].totalKm, 105.5);
  assert.equal(byName["Novablast 5 Verde"].totalKm, 224.1);
  assert.equal(byName["Superblast 2"].totalKm, 107.6);
  assert.equal(byName["Trabuco 14"].totalKm, 13.9);
  assert.equal(byName["Corre Grafeno 3"].totalKm, 100.4);
  assert.equal(byName["Megablast"].totalKm, 0);
  assert.equal(byName["Megablast"].warnKm, 450);
  assert.equal(byName["Megablast"].maxKm, 600);
  assert.equal(byName["Megablast"].needsInitialInput, false);

  // Item 9a + 9b + E: treino <= 13/12/2026 fica travado mesmo se houver override; treino > 13/12 soma e recalcula ao trocar
  const updatedShoes = computeShoeAccumulatedKm({
    shoes: ATHLETE_CONFIG.shoes,
    runs: [
      { id: "run-12-12", date: "2026-12-12", distKm: 15.01, defaultShoe: "Superblast 2" },
      { id: "run-12-14", date: "2026-12-14", distKm: 6.0, defaultShoe: "Nimbus 28" },
      { id: "run-12-15", date: "2026-12-15", distKm: 7.0, defaultShoe: "Novablast 5 Preto" }
    ],
    overridesMap: { "run-12-12": "Novablast 5 Verde", "run-12-15": "Corre Grafeno 3" },
    snapshotDateISO: "2026-12-13"
  });
  const uByName = Object.fromEntries(updatedShoes.map((s) => [s.name, s]));
  assert.equal(uByName["Superblast 2"].totalKm, 107.6);
  assert.equal(uByName["Novablast 5 Verde"].totalKm, 224.1);
  assert.equal(uByName["Nimbus 28"].totalKm, 90.1);
  assert.equal(uByName["Novablast 5 Preto"].totalKm, 105.5);
  assert.equal(uByName["Corre Grafeno 3"].totalKm, 107.4);

  // Item 12: Sem leitura de FC no dia de descanso não gera cobrança nem HRV
  const resNoNag = evaluateReadiness({
    todayISO: "2026-12-13",
    wellnessArr: [{ id: "2026-12-12", restingHR: 74 }, { id: "2026-12-13", restingHR: null }],
    loadSummary: { ctl: 31.7, atl: 34.9, tsb: -3.1, acwr: 1.1 }
  });
  assert.equal(resNoNag.missingInputs.length, 0);
  assert.equal(resNoNag.hrvToday, undefined);
  assert.doesNotMatch(resNoNag.topAttention || "", /sem FC|sincroniz/i);

  // Item 14: Periodização termina exatamente nas datas reais das provas
  const f4 = ATHLETE_CONFIG.periodization16Weeks.find((p) => p.id === "fase-4");
  const f5 = ATHLETE_CONFIG.periodization16Weeks.find((p) => p.id === "fase-5");
  assert.equal(f4?.endISO, "2027-04-04");
  assert.equal(f5?.endISO, "2027-04-24");
});

test("RPs automáticos: extrai melhores segmentos de streams e sobrescreve quando bate recorde", () => {
  // Treino de 5,5 km com 1k a 270s (4'30") e 5k a 1450s (24:10)
  const segs = computeBestSegmentsFromStreams(
    [0, 270, 560, 860, 1160, 1450, 1620],
    [0, 1000, 2000, 3000, 4000, 5000, 5500]
  );
  const seg1k = segs.find((s) => s.distanceKm === 1);
  const seg5k = segs.find((s) => s.distanceKm === 5);
  assert.equal(seg1k?.timeSec, 270);
  assert.equal(seg1k?.time, "4'30\"");
  assert.equal(seg5k?.timeSec, 1450);
  assert.equal(seg5k?.time, "24:10");

  const merged = mergePersonalRecordsWithOverrides(ATHLETE_CONFIG.personalRecords, [
    { distanceKm: 1, surface: "Rua (GPS)", timeSec: 270, time: "4'30\"", pace: "4'30\" /km", paceSecPerKm: 270, date: "31/12/2026", source: "Intervals.icu (Prova 10K)", hasData: true },
    { distanceKm: 21.0975, surface: "Rua (GPS)", timeSec: 7050, time: "1:57:30", pace: "5'34\" /km", paceSecPerKm: 334, date: "04/04/2027", source: "Intervals.icu (Meia Maratona)", hasData: true }
  ]);
  const pr1 = merged.find((p) => p.distanceKm === 1);
  const prHalf = merged.find((p) => p.dist === "Meia Maratona");
  assert.equal(pr1?.primary?.time, "4'30\"");
  assert.equal(prHalf?.isTarget, undefined);
  assert.equal(prHalf?.primary?.time, "1:57:30");
});

test("Premissas fixas travadas e soma das refeições igual ao cabeçalho em todos os dias", () => {
  const assertMealSumMatchesTarget = (proto, label) => {
    const t = proto.targets;
    const sumP = proto.meals.reduce((s, m) => s + m.proteinG, 0);
    const sumC = proto.meals.reduce((s, m) => s + m.carbsG, 0);
    const sumG = proto.meals.reduce((s, m) => s + m.fatG, 0);
    const sumK = proto.meals.reduce((s, m) => s + m.kcal, 0);
    assert.equal(sumP, t.proteinG, `${label}: soma P (${sumP}) != ${t.proteinG}`);
    assert.equal(sumC, t.carbsG, `${label}: soma C (${sumC}) != ${t.carbsG}`);
    assert.equal(sumG, t.fatG, `${label}: soma G (${sumG}) != ${t.fatG}`);
    assert.equal(sumK, t.rawKcal, `${label}: soma kcal (${sumK}) != ${t.rawKcal}`);

    for (const m of proto.meals) {
      assert.equal(4 * m.proteinG + 4 * m.carbsG + 9 * m.fatG, m.kcal, `${label} / ${m.title}: kcal != 4P+4C+9G`);
      const match = (m.macros || "").match(/^([\d.]+)\s*kcal\s*\|\s*(\d+)g\s*P\s*•\s*(\d+)g\s*C\s*•\s*(\d+)g\s*G$/);
      assert.ok(match, `${label} / ${m.title}: formato inválido em macros "${m.macros}"`);
      assert.equal(parseInt(match[1].replace(/\./g, ""), 10), m.kcal, `${label} / ${m.title}: kcal exibido diverge`);
      assert.equal(parseInt(match[2], 10), m.proteinG, `${label} / ${m.title}: P exibida diverge`);
      assert.equal(parseInt(match[3], 10), m.carbsG, `${label} / ${m.title}: C exibido diverge`);
      assert.equal(parseInt(match[4], 10), m.fatG, `${label} / ${m.title}: G exibida diverge`);
    }
  };

  // Metas fixas (Seg/Ter/Qui, Qua, Dom) + escala proporcional de Sex/Sáb por distância do longão
  const weekCases = [
    { todayISO: "2026-12-20", events: ATHLETE_CONFIG.december2026Fallback, friKcal: 2550, friC: 320, pasta: /90g macarrão cru/, esfiha: /2 esfihas abertas/, satKcal: 2535, satC: 305, intraC: 23 },
    { todayISO: "2026-12-12", events: ATHLETE_CONFIG.december2026Fallback, friKcal: 2755, friC: 360, pasta: /100g macarrão cru/, esfiha: /4 esfihas abertas/, satKcal: 2715, satC: 350, intraC: 56 },
    { todayISO: "2026-12-13", events: ATHLETE_CONFIG.december2026Fallback, friKcal: 2855, friC: 385, pasta: /120g macarrão cru/, esfiha: /4 esfihas abertas/, satKcal: 2855, satC: 385, intraC: 81 },
    {
      todayISO: "2027-01-10",
      events: [{ name: "Longão 20km", start_date_local: "2027-01-16T06:15:00", type: "Run", distance: 20000, moving_time: 7200 }],
      friKcal: 3000, friC: 410, pasta: /140g macarrão cru/, esfiha: /6 esfihas abertas/, satKcal: 2855, satC: 385, intraC: 81
    }
  ];

  for (const wc of weekCases) {
    const proto = buildSynchronizedProtocols({ todayISO: wc.todayISO, eventsData: wc.events });
    assert.equal(proto.presets.double.targets.rawKcal, 2425);
    assert.equal(proto.presets.double.targets.carbsG, 300);
    assert.equal(proto.presets.wednesday.targets.rawKcal, 2065);
    assert.equal(proto.presets.wednesday.targets.carbsG, 210);
    assert.equal(proto.presets.friday.targets.rawKcal, wc.friKcal, `${wc.todayISO}: Sex kcal`);
    assert.equal(proto.presets.friday.targets.carbsG, wc.friC, `${wc.todayISO}: Sex C`);
    assert.match(proto.presets.friday.meals[3].detail, wc.pasta);
    assert.match(proto.presets.friday.meals[3].detail, wc.esfiha);
    assert.equal(proto.presets.saturday.targets.rawKcal, wc.satKcal, `${wc.todayISO}: Sáb kcal`);
    assert.equal(proto.presets.saturday.targets.carbsG, wc.satC, `${wc.todayISO}: Sáb C`);
    assert.equal(proto.presets.saturday.meals[1].carbsG, wc.intraC, `${wc.todayISO}: Sáb intra C`);
    assert.equal(proto.presets.sunday.targets.rawKcal, 1925);
    assert.equal(proto.presets.sunday.targets.carbsG, 175);
    assert.equal(ATHLETE_CONFIG.nutrition.dayTemplates.sunday_ceiling.kcal, 2255);

    // Novos horários oficiais
    assert.deepEqual(proto.presets.double.meals.slice(0, 3).map((m) => m.time), ["07h15", "12h00", "17h00"]);
    assert.deepEqual(proto.presets.wednesday.meals.slice(0, 3).map((m) => m.time), ["07h15", "12h00", "17h00"]);
    assert.deepEqual(proto.presets.friday.meals.slice(0, 3).map((m) => m.time), ["07h15", "12h00", "17h00"]);
    assert.deepEqual(proto.presets.saturday.meals.map((m) => m.time), ["06h15", "07h45", "12h00", "17h00", "20h30"]);
    assert.deepEqual(proto.presets.sunday.meals.map((m) => m.time), ["08h30", "12h30", "17h00", "20h00"]);

    for (const [k, p] of Object.entries(proto.presets)) {
      assertMealSumMatchesTarget(p, `${wc.todayISO}:${k}`);
    }

    // Premissas fixas
    const bDouble = proto.presets.double.meals[0];
    const bWed = proto.presets.wednesday.meals[0];
    const bFri = proto.presets.friday.meals[0];
    assert.match(bDouble.detail, /50g cuscuz \(seco\)/);
    assert.equal(bDouble.detail, bWed.detail);
    assert.equal(bDouble.detail, bFri.detail);
    assert.match(proto.presets.double.meals[1].detail, /210g arroz/);
    assert.match(proto.presets.friday.meals[1].detail, /210g arroz/);

    // Doce de leite / geleia sempre 15g (nunca 20g, 25g, 30g, 35g, 40g ou 45g)
    for (const [k, p] of Object.entries(proto.presets)) {
      for (const m of p.meals) {
        assert.doesNotMatch(m.detail, /(20|25|30|35|40|45)g\s+(?:Doce de Leite|geleia)/i, `${wc.todayISO}:${k} / ${m.title} alterou doce de leite/geleia`);
      }
    }

    // Bananinha somente intra-treino; Magic Toast ausente na quarta
    for (const k of ["wednesday", "friday", "sunday"]) {
      for (const m of proto.presets[k].meals) {
        assert.doesNotMatch(m.detail, /bananinha/i, `${wc.todayISO}:${k} não deve ter bananinha fora do intra-treino`);
      }
    }
    for (const m of proto.presets.wednesday.meals) {
      assert.doesNotMatch(m.detail, /Magic Toast/i, `${wc.todayISO}:wednesday não deve ter Magic Toast`);
    }
  }

  // Véspera de prova / dias de prova (10k e 21.1k)
  const raceEve = buildSynchronizedProtocols({ todayISO: "2027-04-03", eventsData: [] });
  assert.equal(raceEve.presets.saturday.targets.rawKcal, 2625);
  assert.deepEqual(raceEve.presets.saturday.meals.slice(0, 3).map((m) => m.time), ["07h15", "12h00", "17h00"]);
  assertMealSumMatchesTarget(raceEve.presets.saturday, "raceEve");

  const race10k = buildSynchronizedProtocols({ todayISO: "2026-12-31", eventsData: ATHLETE_CONFIG.december2026Fallback });
  assert.equal(race10k.today.targets.rawKcal, 2630);
  assertMealSumMatchesTarget(race10k.today, "race10k");

  const raceHalf = buildSynchronizedProtocols({ todayISO: "2027-04-04", eventsData: [] });
  assert.equal(raceHalf.today.targets.rawKcal, 2630);
  assertMealSumMatchesTarget(raceHalf.today, "raceHalf");
});

test("Pacote 2 (G4 + M3): projeção 10 km dinâmica (25:20 + 5'14\"/km) e estimativa de rampa por tempo", () => {
  const gv = evaluateGoalViability([]);
  assert.doesNotMatch(gv.tenK.practicalNote, /25:02/);
  assert.match(gv.tenK.practicalNote, /25:20/);
  assert.match(gv.tenK.practicalNote, /5'14"\/km/);
  assert.equal(gv.tenK.practicalWatchPace, "5'14\" /km");

  const rampEv = {
    name: "2k Aquec + 15' Rampa 200m + 3k Leve",
    distance: 5000,
    moving_time: 2934,
    workout_doc: {
      steps: [
        { text: "Aquecimento", warmup: true, distance: 2000, duration: 814 },
        { text: "Rampa (tiros de 200 metros)", duration: 900 },
        { text: "Rodagem", distance: 3000, duration: 1220 }
      ]
    }
  };
  const est = estimateScheduledEventMetrics(rampEv);
  assert.equal(est.hasTimedEstimate, true);
  assert.equal(est.distanceKm, 7.5);
  assert.equal(est.durationSec, 2934);
});

test("Pacote 3 (G2 + G3): cafeína tolerada e separação de prontidão pré vs. pós-treino", () => {
  const baseWell = [
    { id: "2026-12-18", restingHR: 52 },
    { id: "2026-12-19", restingHR: 53 },
    { id: "2026-12-20", restingHR: 52 },
    { id: "2026-12-21", restingHR: 53 }
  ];
  const normalLoad = { ctl: 36, atl: 42, tsb: -6, acwr: 1.17, ctlPre: 36, atlPre: 40, tsbPre: -4, acwrPre: 1.11 };

  // 1) 620 mg isolado com sono 8h e FC normal -> verde (sem alerta falso)
  const r620 = evaluateReadiness({
    todayISO: "2026-12-21",
    wellnessArr: baseWell,
    loadSummary: normalLoad,
    checkinToday: { dateISO: "2026-12-21", sleepHours: 8, fatigue: 1, soreness: 1 },
    checkinYesterday: { dateISO: "2026-12-20", caffeineMg: 620, alcoholCategory: "none" }
  });
  assert.equal(r620.semaphore, "green");

  // 2) 800 mg isolado com sono 8h e FC normal -> verde + nota informativa neutra
  const r800 = evaluateReadiness({
    todayISO: "2026-12-21",
    wellnessArr: baseWell,
    loadSummary: normalLoad,
    checkinToday: { dateISO: "2026-12-21", sleepHours: 8, fatigue: 1, soreness: 1 },
    checkinYesterday: { dateISO: "2026-12-20", caffeineMg: 800, alcoholCategory: "none" }
  });
  assert.equal(r800.semaphore, "green");
  assert.ok(r800.factors.some((f) => f.status === "neutral" && /750 mg/i.test(f.label)));

  // 3) 620 mg + sono curto (<6h) -> amarelo com fator de cafeína combinada
  const r620ShortSleep = evaluateReadiness({
    todayISO: "2026-12-21",
    wellnessArr: baseWell,
    loadSummary: normalLoad,
    checkinToday: { dateISO: "2026-12-21", sleepHours: 5.5, fatigue: 2, soreness: 1 },
    checkinYesterday: { dateISO: "2026-12-20", caffeineMg: 620, alcoholCategory: "none" }
  });
  assert.equal(r620ShortSleep.semaphore, "yellow");
  assert.ok(r620ShortSleep.factors.some((f) => f.status === "yellow" && /Cafeína/i.test(f.label)));

  // 4) Treino concluído hoje: usa ACWR pré-treino (1.20) e não contamina com ACWR pós-treino (1.35)
  const rPost = evaluateReadiness({
    todayISO: "2026-12-21",
    wellnessArr: baseWell,
    loadSummary: { ctl: 36.8, atl: 48.1, tsb: -11.3, acwr: 1.35, ctlPre: 36.4, atlPre: 43.7, tsbPre: -7.3, acwrPre: 1.2 },
    todayWorkout: { name: "Rodagem 6k Leve", distance: "6,0 km" },
    tomorrowWorkout: { name: "2k Aquec + 5k Progressivo", distance: "7,0 km" },
    completedTodayRun: { distKm: 6.53, distance: "6,53 km", pace: "6'21\"/km", avgHR: 121 },
    checkinToday: { dateISO: "2026-12-21", sleepHours: 8, fatigue: 1, soreness: 1 }
  });
  assert.equal(rPost.semaphore, "green");
  assert.equal(rPost.isCompletedToday, true);
  assert.equal(rPost.verdictSimple, "Treino de hoje concluído");
  assert.match(rPost.shortAction, /Amanhã: 2k Aquec \+ 5k Progressivo/i);
});

test("Pacote C: selo de Novo RP aparece só na data do recorde e some sozinho no dia seguinte", () => {
  const prsWithToday = mergePersonalRecordsWithOverrides(ATHLETE_CONFIG.personalRecords, [
    { distanceKm: 5, surface: "Rua (GPS)", timeSec: 1490, time: "24:50", pace: "4'58\" /km", paceSecPerKm: 298, date: "31/12/2026", source: "Intervals.icu (Prova 10K)", hasData: true },
    { distanceKm: 10, surface: "Rua (GPS)", timeSec: 3138, time: "52:18", pace: "5'14\" /km", paceSecPerKm: 314, date: "31/12/2026", source: "Intervals.icu (Prova 10K)", hasData: true }
  ]);

  // No dia do recorde (31/12/2026) -> exibe os 2 RPs batidos hoje
  const todayHits = extractTodayPersonalRecords(prsWithToday, "2026-12-31");
  assert.equal(todayHits.length, 2);
  assert.equal(todayHits[0].dist, "5 km");
  assert.equal(todayHits[0].time, "24:50");
  assert.equal(todayHits[1].dist, "10 km");
  assert.equal(todayHits[1].time, "52:18");
  assert.equal(todayHits[1].surface, "Rua");

  // No dia seguinte (01/01/2027) -> desaparece sozinho sem localStorage
  const nextDayHits = extractTodayPersonalRecords(prsWithToday, "2027-01-01");
  assert.equal(nextDayHits.length, 0);

  // Recorde de ontem (30/12) não aparece em 31/12
  const yesterdayOnly = mergePersonalRecordsWithOverrides(ATHLETE_CONFIG.personalRecords, [
    { distanceKm: 1, surface: "Rua (GPS)", timeSec: 270, time: "4'30\"", pace: "4'30\" /km", paceSecPerKm: 270, date: "30/12/2026", source: "Intervals.icu", hasData: true }
  ]);
  assert.equal(extractTodayPersonalRecords(yesterdayOnly, "2026-12-31").length, 0);
});
