import test from "node:test";
import assert from "node:assert/strict";

import { ATHLETE_CONFIG } from "../lib/athleteConfig.js";
import { HISTORICAL_RUNS_2026 } from "../lib/historicalRuns2026.js";
import {
  computeSeasonSummary,
  mapPersonalRecordsToActivities
} from "../lib/seasonSummary.js";

test("Pacote D: histórico 2026 inclui 28/02/2026 (4,59 km) e resumo da temporada fecha totais e sequências", () => {
  const feb28 = HISTORICAL_RUNS_2026.find((r) => r.date === "2026-02-28");
  assert.ok(feb28, "Corrida de 28/02/2026 deve constar no historicalRuns2026.js");
  assert.equal(feb28.distKm, 4.59);
  assert.equal(feb28.movingTimeSec, 1830);

  const sampleRuns = [
    feb28,
    { date: "2026-12-07", name: "Rodagem 6k", distKm: 6.0, pace: "6'15\"/km" },
    { date: "2026-12-12", name: "Longão 15km", distKm: 15.0, pace: "5'55\"/km" },
    { date: "2026-12-14", name: "Rodagem 6k", distKm: 6.0, pace: "6'15\"/km" },
    { date: "2026-12-19", name: "Longão 18km", distKm: 18.01, pace: "5'58\"/km" },
    { date: "2026-12-21", name: "Rodagem 6k", distKm: 6.53, pace: "6'21\"/km" }
  ];

  const sum = computeSeasonSummary(sampleRuns, 2026, "2026-12-22");
  assert.equal(sum.year, 2026);
  assert.equal(sum.runsCount, 6);
  assert.equal(sum.totalKm, 56.1); // 4.59 + 6 + 15 + 6 + 18.01 + 6.53 = 56.13 -> 56.1
  assert.equal(sum.longestRun.distKm, 18.01);
  assert.equal(sum.longestRun.dateBR, "19/12/2026");
  assert.equal(sum.bestWeek.startISO, "2026-12-14");
  assert.equal(sum.bestWeek.km, 24); // 6 + 18.01 = 24.01 -> 24.0
  assert.equal(sum.activeWeekStreak.longest, 3); // semanas 07/12, 14/12, 21/12
  assert.equal(sum.activeWeekStreak.current, 3);
  assert.equal(sum.dailyKmMap["2026-02-28"], 4.59);
});

test("Pacote D: casamento RP x atividade (trecho em corrida maior, múltiplos RPs, dia sem RP e ambiguidade não chuta)", () => {
  const activities = [
    { id: "act-ubatuba", dateISO: "2026-11-08", distKm: 9.74, surface: "Rua", name: "Ubatuba Corrida" },
    { id: "act-long17", dateISO: "2026-11-21", distKm: 17.01, surface: "Rua", name: "Longão 17km" },
    { id: "act-teste3k", dateISO: "2026-11-24", distKm: 3.01, surface: "Esteira", name: "Teste 3k" },
    { id: "act-26nov", dateISO: "2026-11-26", distKm: 6.2, surface: "Esteira", name: "Treino Esteira" },
    { id: "act-28nov", dateISO: "2026-11-28", distKm: 10.05, surface: "Esteira", name: "Rodagem 10k Esteira" },
    { id: "act-normal", dateISO: "2026-12-21", distKm: 6.53, surface: "Esteira", name: "Rodagem 6k Leve" }
  ];

  const mapped = mapPersonalRecordsToActivities(ATHLETE_CONFIG.personalRecords, activities);
  assert.equal(mapped.unmatched.length, 0);

  // 08/11 (9,74 km) leva 1 km, 3 km e 5 km Rua
  assert.deepEqual(mapped.byActivityId["act-ubatuba"].map((b) => b.dist), ["1 km", "3 km", "5 km"]);
  // 21/11 (17,01 km) leva 10 km e 15 km Rua (trecho dentro de corrida mais longa)
  assert.deepEqual(mapped.byActivityId["act-long17"].map((b) => b.dist), ["10 km", "15 km"]);
  // 24/11 (3,01 km Esteira) leva 3 km Esteira
  assert.deepEqual(mapped.byActivityId["act-teste3k"].map((b) => b.dist), ["3 km"]);
  // 26/11 leva 1 km e 5 km Esteira
  assert.deepEqual(mapped.byActivityId["act-26nov"].map((b) => b.dist), ["1 km", "5 km"]);
  // 28/11 leva 10 km Esteira
  assert.deepEqual(mapped.byActivityId["act-28nov"].map((b) => b.dist), ["10 km"]);
  // Dia sem RP não ganha troféu
  assert.equal(mapped.byActivityId["act-normal"], undefined);

  // Ambiguidade: 2 corridas idênticas no mesmo dia sem activityId e sem source diferenciador -> não chuta
  const ambigActs = [
    { id: "a1", dateISO: "2026-12-31", distKm: 10.1, surface: "Rua", name: "Corrida A" },
    { id: "a2", dateISO: "2026-12-31", distKm: 10.1, surface: "Rua", name: "Corrida B" }
  ];
  const ambigPrs = [
    { dist: "Melhor 10 km", distanceKm: 10, primary: { type: "Rua (GPS)", time: "52:00", date: "31/12/2026", hasData: true } }
  ];
  const ambigRes = mapPersonalRecordsToActivities(ambigPrs, ambigActs);
  assert.equal(Object.keys(ambigRes.byActivityId).length, 0);
  assert.equal(ambigRes.unmatched.length, 1);
});
