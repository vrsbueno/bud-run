import test from "node:test";
import assert from "node:assert/strict";

import {
  buildRaceWorkout,
  parseCellWorkout,
  parsePdfTextItemsToPlan
} from "../lib/pdfPlanParser.js";

// Grade fiel ao PDF #Correr#Viver de Dezembro/2026 enviado pelo Victor
function buildDecemberPdfItems() {
  const colX = [70, 155, 295, 390, 540, 635, 725];
  const items = [
    { str: "#Correr#Viver", x: 70, y: 500 },
    { str: "06/12 11k", x: 70, y: 472 },
    { str: "30/12 10k 04/04 21k", x: 155, y: 472 },
    { str: "Mês:Dezembro", x: 295, y: 472 },
    { str: "Início:01/12", x: 390, y: 472 },
    { str: "Término:31/12", x: 540, y: 472 },
    { str: "24/04 21k", x: 635, y: 472 },

    { str: "Segunda", x: colX[0], y: 454 },
    { str: "Terça", x: colX[1], y: 454 },
    { str: "Quarta", x: colX[2], y: 454 },
    { str: "Quinta", x: colX[3], y: 454 },
    { str: "Sexta", x: colX[4], y: 454 },
    { str: "Sábado", x: colX[5], y: 454 },
    { str: "Domingo", x: colX[6], y: 454 },

    // Semana 1 (01/12 Ter -> 06/12 Dom)
    { str: "2k aquec", x: colX[1], y: 432 },
    { str: "educativos", x: colX[1], y: 418 },
    { str: "4k leve", x: colX[1], y: 404 },
    { str: "2k aquec", x: colX[3], y: 432 },
    { str: "100/100", x: colX[3], y: 418 },
    { str: "20 vezes", x: colX[3], y: 404 },
    { str: "Corrida", x: colX[6], y: 420 },

    // Semana 2 (07/12 Seg -> 13/12 Dom)
    { str: "6k leve", x: colX[0], y: 372 },
    { str: "2k aquec", x: colX[1], y: 372 },
    { str: "educativos", x: colX[1], y: 358 },
    { str: "4k progressivo", x: colX[1], y: 344 },
    { str: "2k aquec", x: colX[3], y: 372 },
    { str: "Educativos Rampa", x: colX[3], y: 358 },
    { str: "15’ rampa 200m", x: colX[3], y: 344 },
    { str: "3k leve", x: colX[3], y: 330 },
    { str: "longo 15km", x: colX[5], y: 360 },

    // Semana 3 (14/12 Seg -> 20/12 Dom)
    { str: "6k leve", x: colX[0], y: 300 },
    { str: "2k aquec", x: colX[1], y: 300 },
    { str: "educativos", x: colX[1], y: 286 },
    { str: "5k leve", x: colX[1], y: 272 },
    { str: "2k aquec", x: colX[3], y: 300 },
    { str: "Educativos Rampa", x: colX[3], y: 286 },
    { str: "20’ rampa 200m", x: colX[3], y: 272 },
    { str: "2x2k 3’ int", x: colX[3], y: 258 },
    { str: "longo 18km", x: colX[5], y: 288 },

    // Semana 4 (21/12 Seg -> 27/12 Dom)
    { str: "6k leve", x: colX[0], y: 228 },
    { str: "2k aquec", x: colX[1], y: 228 },
    { str: "educativos", x: colX[1], y: 214 },
    { str: "5k progressivo", x: colX[1], y: 200 },
    { str: "2k aquec", x: colX[3], y: 228 },
    { str: "Educativos Rampa", x: colX[3], y: 214 },
    { str: "15’ rampa 200m", x: colX[3], y: 200 },
    { str: "3k leve", x: colX[3], y: 186 },
    { str: "longo 12km", x: colX[5], y: 216 },

    // Semana 5 (28/12 Seg -> 31/12 Qui)
    { str: "4k leve", x: colX[0], y: 156 },
    { str: "2k aquec", x: colX[1], y: 156 },
    { str: "100/100", x: colX[1], y: 142 },
    { str: "16 vezes", x: colX[1], y: 128 },
    { str: "Corrida", x: colX[3], y: 146 },

    { str: "Atleta:Victor Rafael", x: 70, y: 92 }
  ];
  return items;
}

test("Pacote 4 (E1): lê integralmente a grade #Correr#Viver de Dezembro/2026 com 18 treinos e datas exatas", () => {
  const res = parsePdfTextItemsToPlan(buildDecemberPdfItems(), { referenceDateISO: "2026-12-21" });
  assert.equal(res.ok, true);
  assert.equal(res.meta.monthName, "Dezembro");
  assert.equal(res.meta.year, 2026);
  assert.equal(res.meta.startISO, "2026-12-01");
  assert.equal(res.meta.endISO, "2026-12-31");
  assert.equal(res.workouts.length, 18);
  assert.equal(res.meta.pendingConfirmations, 2); // 06/12 e 31/12 ("Corrida")

  const byDate = Object.fromEntries(res.workouts.map((w) => [w.dateISO, w]));

  // Padrão 1: Rodagem leve em bloco único
  assert.equal(byDate["2026-12-07"].name, "Rodagem 6k Leve");
  assert.equal(byDate["2026-12-07"].description, "Rodagem\n- Rodagem 6km");
  assert.equal(byDate["2026-12-07"].estimatedKm, 6);

  // Padrão 2: 2k aquec + educativos + 4k progressivo (educativos só em Obs:)
  assert.equal(byDate["2026-12-08"].name, "2k Aquec + 4k Progressivo");
  assert.match(byDate["2026-12-08"].description, /^Obs: Fazer educativos após o aquecimento\./);
  assert.match(byDate["2026-12-08"].description, /Warmup\n- Aquecimento 2km/);
  assert.match(byDate["2026-12-08"].description, /Progressivo\n- Progressivo 4km/);
  assert.doesNotMatch(byDate["2026-12-08"].description, /Z\d\s*Pace|Cooldown/i);

  // Padrão 3: 100/100 20 vezes e 16 vezes
  assert.equal(byDate["2026-12-03"].name, "100m/100m (20 voltas)");
  assert.match(byDate["2026-12-03"].description, /20x\n- Forte 100mtr\n- Trote leve 100mtr/);
  assert.equal(byDate["2026-12-03"].estimatedKm, 6);
  assert.equal(byDate["2026-12-29"].name, "100m/100m (16 voltas)");
  assert.equal(byDate["2026-12-29"].estimatedKm, 5.2);

  // Padrão 4: Rampa 200m por tempo -> sintaxe limpa Pacote 2 (sem "200m 15m") + km estimado
  assert.equal(byDate["2026-12-24"].name, "2k Aquec + 15' Rampa 200m + 3k Leve");
  assert.match(byDate["2026-12-24"].description, /- Rampa \(tiros de 200 metros\) 15m/);
  assert.doesNotMatch(byDate["2026-12-24"].description, /- Rampa 200m 15m/);
  assert.equal(byDate["2026-12-24"].estimatedKm, 7.5);

  // Padrão 5: 20' rampa + 2x2k 3' int
  assert.equal(byDate["2026-12-17"].name, "2k Aquec + 20' Rampa 200m + 2x2k (rec 3')");
  assert.match(byDate["2026-12-17"].description, /2x\n- Tiro 2km\n- Recuperação 3m/);
  assert.equal(byDate["2026-12-17"].estimatedKm, 9.3);

  // Padrão 6: Longão em bloco único
  assert.equal(byDate["2026-12-19"].name, "Longão 18km");
  assert.equal(byDate["2026-12-19"].description, "Longão\n- Longão 18km");
  assert.equal(byDate["2026-12-19"].estimatedKm, 18);

  // Células "Corrida" exigem confirmação de distância antes do envio
  assert.equal(byDate["2026-12-06"].needsConfirmation, true);
  assert.equal(byDate["2026-12-06"].isRacePlaceholder, true);
  assert.equal(byDate["2026-12-31"].needsConfirmation, true);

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
