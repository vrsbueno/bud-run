import test from "node:test";
import assert from "node:assert/strict";

import {
  buildRaceWorkout,
  extractGridGeometryFromOperatorList,
  parseCellWorkout,
  parsePdfTextItemsToPlan
} from "../lib/pdfPlanParser.js";

// Coordenadas EXATAS do PDF real #Correr#Viver de Dezembro/2026 (incluindo células de 1 linha
// centralizadas verticalmente ex.: 6k leve em y=371.8 enquanto 2k aquec começa em y=386.45)
function buildRealDecemberPdfFixture() {
  const colX = [71.1, 154.35, 292.35, 389.1, 542.1, 633.6, 719.85];
  const items = [
    { str: "#Correr#Viver", x: 70.85, y: 493.108 },
    { str: "06/12 11k", x: 71.1, y: 463.05 },
    { str: "30/12 10k 04/04 21k", x: 154.35, y: 463.05 },
    { str: "Mês:Dezembro", x: 292.35, y: 463.05 },
    { str: "Início:", x: 389.1, y: 463.05 },
    { str: "01/12", x: 418.55, y: 463.05 },
    { str: "Término:", x: 542.1, y: 463.05 },
    { str: "31/12", x: 586.28, y: 463.05 },
    { str: "24/04 21k", x: 633.6, y: 463.05 },

    { str: "Segunda", x: colX[0], y: 447.9 },
    { str: "Terça", x: colX[1], y: 447.9 },
    { str: "Quarta", x: colX[2], y: 447.9 },
    { str: "Quinta", x: colX[3], y: 447.9 },
    { str: "Sexta", x: colX[4], y: 447.9 },
    { str: "Sábado", x: colX[5], y: 447.9 },
    { str: "Domingo", x: colX[6], y: 447.9 },

    // Semana 1 (y: 444.425 .. 398.125)
    { str: "2k aquec", x: colX[1], y: 432.75 },
    { str: "educativos", x: colX[1], y: 418.1 },
    { str: "4k leve", x: colX[1], y: 403.45 },
    { str: "2k aquec", x: colX[3], y: 432.75 },
    { str: "100/100", x: colX[3], y: 418.1 },
    { str: "20 vezes", x: colX[3], y: 403.45 },
    { str: "Corrida", x: colX[6], y: 418.1 },

    // Semana 2 (y: 398.125 .. 339.025) — note 6k leve & longo 15km centralizados em y=371.8!
    { str: "6k leve", x: colX[0], y: 371.8 },
    { str: "2k aquec", x: colX[1], y: 386.45 },
    { str: "educativos", x: colX[1], y: 371.8 },
    { str: "4k progressivo", x: colX[1], y: 357.15 },
    { str: "2k aquec", x: colX[3], y: 386.45 },
    { str: "Educativos Rampa", x: colX[3], y: 371.8 },
    { str: "15’ rampa 200m", x: colX[3], y: 357.15 },
    { str: "3k leve", x: colX[3], y: 342.5 },
    { str: "longo 15km", x: colX[5], y: 371.8 },

    // Semana 3 (y: 339.025 .. 279.925)
    { str: "6k leve", x: colX[0], y: 312.7 },
    { str: "2k aquec", x: colX[1], y: 327.35 },
    { str: "educativos", x: colX[1], y: 312.7 },
    { str: "5k leve", x: colX[1], y: 298.05 },
    { str: "2k aquec", x: colX[3], y: 327.35 },
    { str: "Educativos Rampa", x: colX[3], y: 312.7 },
    { str: "20’ rampa 200m", x: colX[3], y: 298.05 },
    { str: "2x2k 3’ int", x: colX[3], y: 283.4 },
    { str: "longo 18km", x: colX[5], y: 312.7 },

    // Semana 4 (y: 279.925 .. 220.825)
    { str: "6k leve", x: colX[0], y: 253.6 },
    { str: "2k aquec", x: colX[1], y: 268.25 },
    { str: "educativos", x: colX[1], y: 253.6 },
    { str: "5k progressivo", x: colX[1], y: 238.95 },
    { str: "2k aquec", x: colX[3], y: 268.25 },
    { str: "Educativos Rampa", x: colX[3], y: 253.6 },
    { str: "15’ rampa 200m", x: colX[3], y: 238.95 },
    { str: "3k leve", x: colX[3], y: 224.3 },
    { str: "longo 12km", x: colX[5], y: 253.6 },

    // Semana 5 (y: 220.825 .. 175.625)
    { str: "4k leve", x: colX[0], y: 194.5 },
    { str: "2k aquec", x: colX[1], y: 209.15 },
    { str: "100/100", x: colX[1], y: 194.5 },
    { str: "16 vezes", x: colX[1], y: 179.85 },
    { str: "Corrida", x: colX[3], y: 194.5 },

    { str: "Atleta:Victor Rafael", x: 71.1, y: 136.6 }
  ];

  // OperatorList fiel às bordas reais do PDF (8 verticais + 8 horizontais)
  const vXs = [65.7, 148.95, 286.95, 383.7, 536.7, 628.2, 714.45, 784.2];
  const hYs = [474.725, 459.575, 444.425, 398.125, 339.025, 279.925, 220.825, 175.625];
  const subOps = [];
  const coords = [];
  for (const x of vXs) {
    subOps.push(13, 14); // moveTo, lineTo
    coords.push(x, 474.475, x, 175.875);
  }
  for (const y of hYs) {
    subOps.push(13, 14);
    coords.push(65.45, y, 784.45, y);
  }
  const opList = { fnArray: [91], argsArray: [[subOps, coords]] };
  return { items, opList };
}

test("Pacote 4 (E1): segmentação pelas bordas reais da grade do PDF de Dezembro/2026 (18 treinos, zero fusão/partição)", () => {
  const { items, opList } = buildRealDecemberPdfFixture();
  const geom = extractGridGeometryFromOperatorList(opList);
  assert.equal(geom.colBoundsX.length, 8);
  assert.equal(geom.rowBoundsY.length, 8);

  // Valida tanto com bordas reais (caminho primário) quanto no fallback sem bordas
  for (const mode of [
    { label: "bordas reais", opts: { referenceDateISO: "2026-12-21", rowBoundsY: geom.rowBoundsY, colBoundsX: geom.colBoundsX } },
    { label: "fallback sem bordas", opts: { referenceDateISO: "2026-12-21" } }
  ]) {
    const res = parsePdfTextItemsToPlan(items, mode.opts);
    assert.equal(res.ok, true, mode.label);
    assert.equal(res.meta.monthName, "Dezembro", mode.label);
    assert.equal(res.meta.year, 2026, mode.label);
    assert.equal(res.meta.startISO, "2026-12-01", mode.label);
    assert.equal(res.meta.endISO, "2026-12-31", mode.label);
    assert.equal(res.workouts.length, 18, `${mode.label}: esperados 18 treinos`);
    assert.equal(res.meta.pendingConfirmations, 2, `${mode.label}: apenas 06/12 e 31/12 devem aguardar confirmação`);

    // Nenhum treino partido só com "2k aquec" e nenhum treino fundido > 12 km fora dos longões de sábado
    for (const w of res.workouts) {
      assert.notEqual(w.name.trim().toLowerCase(), "2k aquec", `${mode.label}: treino partido em ${w.dateISO}`);
      if (w.colIndex !== 5) {
        assert.ok(w.estimatedKm <= 12, `${mode.label}: treino fundido > 12km em ${w.dateISO} (${w.name} = ${w.estimatedKm}km)`);
      }
    }

    const byDate = Object.fromEntries(res.workouts.map((w) => [w.dateISO, w]));

    // Semana 1
    assert.equal(byDate["2026-12-01"].name, "2k Aquec + 4k Leve", mode.label);
    assert.equal(byDate["2026-12-03"].name, "100m/100m (20 voltas)", mode.label);
    assert.equal(byDate["2026-12-03"].estimatedKm, 6, mode.label);
    assert.equal(byDate["2026-12-06"].rawText, "Corrida", mode.label);
    assert.equal(byDate["2026-12-06"].needsConfirmation, true, mode.label);
    assert.equal(byDate["2026-12-06"].isRacePlaceholder, true, mode.label);

    // Semana 2
    assert.equal(byDate["2026-12-07"].name, "Rodagem 6k Leve", mode.label);
    assert.equal(byDate["2026-12-08"].name, "2k Aquec + 4k Progressivo", mode.label);
    assert.equal(byDate["2026-12-08"].rawText, "2k aquec\neducativos\n4k progressivo", mode.label);
    assert.equal(byDate["2026-12-10"].name, "2k Aquec + 15' Rampa 200m + 3k Leve", mode.label);
    assert.equal(byDate["2026-12-10"].estimatedKm, 7.5, mode.label);
    assert.equal(byDate["2026-12-12"].name, "Longão 15km", mode.label);

    // Semana 3
    assert.equal(byDate["2026-12-14"].name, "Rodagem 6k Leve", mode.label);
    assert.equal(byDate["2026-12-15"].name, "2k Aquec + 5k Leve", mode.label);
    assert.equal(byDate["2026-12-17"].name, "2k Aquec + 20' Rampa 200m + 2x2k (rec 3')", mode.label);
    assert.equal(byDate["2026-12-17"].estimatedKm, 9.3, mode.label);
    assert.equal(byDate["2026-12-19"].name, "Longão 18km", mode.label);

    // Semana 4
    assert.equal(byDate["2026-12-21"].name, "Rodagem 6k Leve", mode.label);
    assert.equal(byDate["2026-12-22"].name, "2k Aquec + 5k Progressivo", mode.label);
    assert.equal(byDate["2026-12-24"].name, "2k Aquec + 15' Rampa 200m + 3k Leve", mode.label);
    assert.match(byDate["2026-12-24"].description, /- Rampa \(tiros de 200 metros\) 15m/, mode.label);
    assert.equal(byDate["2026-12-24"].estimatedKm, 7.5, mode.label);
    assert.equal(byDate["2026-12-26"].name, "Longão 12km", mode.label);

    // Semana 5 (28/12 Seg -> 31/12 Qui)
    assert.equal(byDate["2026-12-28"].name, "Rodagem 4k Leve", mode.label);
    assert.equal(byDate["2026-12-28"].estimatedKm, 4, mode.label);
    assert.equal(byDate["2026-12-29"].name, "100m/100m (16 voltas)", mode.label);
    assert.equal(byDate["2026-12-29"].estimatedKm, 5.2, mode.label);
    assert.equal(byDate["2026-12-31"].rawText, "Corrida", mode.label);
    assert.equal(byDate["2026-12-31"].needsConfirmation, true, mode.label);
    assert.equal(byDate["2026-12-31"].isRacePlaceholder, true, mode.label);
  }

  // Confirmando "Corrida" de 31/12 como Prova 10km
  const resolved = buildRaceWorkout(10);
  assert.equal(resolved.name, "Prova 10km");
  assert.equal(resolved.description, "Prova\n- Prova 10km");
  assert.equal(resolved.estimatedKm, 10);
  assert.equal(resolved.needsConfirmation, false);
});

test("Pacote 4 (E1): virada de ano automática (Janeiro lido em Dez/2026 -> 2027) e regras Garmin", () => {
  const janItems = [
    { str: "Mês:Janeiro", x: 295, y: 472 },
    { str: "Início:01/01", x: 390, y: 472 },
    { str: "Término:31/01", x: 540, y: 472 },
    { str: "Segunda", x: 70, y: 454 },
    { str: "Terça", x: 155, y: 454 },
    { str: "Quarta", x: 295, y: 454 },
    { str: "Quinta", x: 390, y: 454 },
    { str: "Sexta", x: 540, y: 454 },
    { str: "Sábado", x: 635, y: 454 },
    { str: "Domingo", x: 725, y: 454 },
    { str: "longo 14km", x: 635, y: 420 },
    { str: "Atleta:Victor Rafael", x: 70, y: 92 }
  ];
  const res = parsePdfTextItemsToPlan(janItems, { referenceDateISO: "2026-12-21" });
  assert.equal(res.ok, true);
  assert.equal(res.meta.year, 2027);
  // 01/01/2027 é Sexta -> Sábado da semana 1 é 02/01/2027
  assert.equal(res.workouts[0].dateISO, "2027-01-02");
  assert.equal(res.workouts[0].name, "Longão 14km");

  // Verificação direta de parseCellWorkout para força específica
  const c = parseCellWorkout("2k aquec\nforça específica\n5k leve");
  assert.match(c.description, /^Obs: Fazer força específica após o aquecimento\./);
  assert.doesNotMatch(c.description, /Cooldown|Z\d\s*Pace/i);
});

