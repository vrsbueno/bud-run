import test from "node:test";
import assert from "node:assert/strict";

import {
  buildMonthlyCalendarGrids,
  matchPlanWeeksWithRuns,
  paginateActivities
} from "../lib/planCalendar.js";

test("Pacote B: casamento planejado x realizado (mesmo dia, 2 corridas no mesmo dia, realocação na mesma semana e fora da semana)", () => {
  const planWeeks = [
    {
      label: "Semana 1 (21/12 a 27/12)",
      startISO: "2026-12-21",
      endISO: "2026-12-27",
      isCurrent: true,
      totalKm: 32.5,
      workouts: [
        { dateISO: "2026-12-21", dateBR: "21/12", dayShort: "Seg", name: "Rodagem 6k Leve", distKm: 6.0 },
        { dateISO: "2026-12-22", dateBR: "22/12", dayShort: "Ter", name: "2k Aquec + 5k Progressivo", distKm: 7.0 },
        { dateISO: "2026-12-24", dateBR: "24/12", dayShort: "Qui", name: "2k Aquec + 15' Rampa 200m + 3k Leve", distKm: 7.5 },
        { dateISO: "2026-12-26", dateBR: "26/12", dayShort: "Sáb", name: "Longão 12km", distKm: 12.0 }
      ]
    },
    {
      label: "Semana 2 (28/12 a 03/01)",
      startISO: "2026-12-28",
      endISO: "2027-01-03",
      isCurrent: false,
      totalKm: 19.2,
      workouts: [
        { dateISO: "2026-12-28", dateBR: "28/12", dayShort: "Seg", name: "Rodagem 4k Leve", distKm: 4.0 }
      ]
    }
  ];

  const runs = [
    // 1) Mesmo dia exato (Seg 21/12)
    { date: "2026-12-21", distKm: 6.53, movingTimeSec: 2490, name: "Rodagem 6k Leve" },
    // 2) Duas corridas no mesmo dia (Ter 22/12: 2 km aquec + 5,2 km progressivo = 7,2 km)
    { date: "2026-12-22", distKm: 2.0, movingTimeSec: 780, name: "Aquecimento" },
    { date: "2026-12-22", distKm: 5.2, movingTimeSec: 1716, name: "Progressivo" },
    // 3) Realocação na mesma semana: Qui 24/12 não teve corrida, mas Sex 25/12 teve 7,6 km
    { date: "2026-12-25", distKm: 7.6, movingTimeSec: 2660, name: "Rampa realocada" },
    // 4) Corrida em outra semana (05/01 na Semana 3) NÃO pode casar com Seg 28/12 da Semana 2
    { date: "2027-01-05", distKm: 4.1, movingTimeSec: 1500, name: "Rodagem outra semana" }
  ];

  // Em 26/12 (Sábado), na Semana 1 só Qui 24/12 ficou sem corrida e só Sex 25/12 tem corrida avulsa -> casa 1x1
  const matchedW1 = matchPlanWeeksWithRuns(planWeeks, runs, "2026-12-26");
  const w1 = matchedW1[0].workouts;

  // 1) Mesmo dia
  assert.equal(w1[0].execution.status, "done");
  assert.equal(w1[0].execution.matchType, "exact");
  assert.equal(w1[0].execution.distanceLabel, "6,5 km");
  assert.equal(w1[0].execution.runCount, 1);

  // 2) Duas corridas somadas no mesmo dia
  assert.equal(w1[1].execution.status, "done");
  assert.equal(w1[1].execution.distKm, 7.2);
  assert.equal(w1[1].execution.runCount, 2);

  // 3) Realocação honesta na mesma semana (Qui 24/12 feito em Sex 25/12)
  assert.equal(w1[2].execution.status, "relocated");
  assert.equal(w1[2].execution.actualDateISO, "2026-12-25");
  assert.equal(w1[2].execution.actualDayShort, "Sex");
  assert.equal(w1[2].execution.actualDateBR, "25/12");

  // 4) Fora da semana NÃO liga: em 06/01, Seg 28/12 (Semana 2) não casa com corrida de 05/01 (Semana 3)
  const matchedW2 = matchPlanWeeksWithRuns(planWeeks, runs, "2027-01-06");
  assert.equal(matchedW2[1].workouts[0].execution.status, "missed");

  // Grade mensal mostra a corrida de 25/12 no dia real (25/12), não em 24/12
  const grids = buildMonthlyCalendarGrids(matchedW1, runs, "2026-12-26");
  const dec = grids.find((g) => g.yearMonth === "2026-12");
  const d24 = dec.days.find((d) => d.dateISO === "2026-12-24");
  const d25 = dec.days.find((d) => d.dateISO === "2026-12-25");
  assert.equal(d24.actual, null);
  assert.equal(d24.planned.relocatedTo, "Sex 25/12");
  assert.equal(d25.actual.distanceLabel, "7,6 km");
  assert.equal(d25.actual.isUnplannedDay, true);
});

test("Pacote B: paginação da Tabela de Atividades (30 por página, resto na última página, ordem decrescente)", () => {
  // 138 atividades em ordem decrescente (mais recente -> mais antiga)
  const items = Array.from({ length: 138 }, (_, i) => ({
    id: `run-${138 - i}`,
    dateISO: `2026-12-${String(21 - (i % 20)).padStart(2, "0")}`,
    seq: 138 - i
  }));

  const p1 = paginateActivities(items, 1, 30);
  assert.equal(p1.totalItems, 138);
  assert.equal(p1.totalPages, 5);
  assert.equal(p1.items.length, 30);
  assert.equal(p1.items[0].seq, 138);
  assert.equal(p1.items[29].seq, 109);
  assert.equal(p1.hasPrev, false);
  assert.equal(p1.hasNext, true);

  const p5 = paginateActivities(items, 5, 30);
  assert.equal(p5.page, 5);
  assert.equal(p5.items.length, 18); // 138 - 120 = 18
  assert.equal(p5.items[0].seq, 18);
  assert.equal(p5.items[17].seq, 1);
  assert.equal(p5.hasPrev, true);
  assert.equal(p5.hasNext, false);

  // Página fora do limite é clampada com segurança
  assert.equal(paginateActivities(items, 99, 30).page, 5);
  assert.equal(paginateActivities(items, 0, 30).page, 1);
});
