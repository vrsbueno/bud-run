// Corrige a origem dos cálculos de carga no Intervals.icu (P0.3):
// 1. Define threshold_pace = 2.97619 m/s (5'36"/km) em sportSettings (Run/VirtualRun/TrailRun) para habilitar pace_load.
// 2. Preenche icu_training_load nas 2 atividades sem carga (2026-10-31 e 2026-11-05) quando aceito pela API.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, "..", ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) process.env[trimmed.slice(0, eq).trim()] ??= trimmed.slice(eq + 1).trim();
  }
}

const ATHLETE_ID = process.env.INTERVALS_ATHLETE_ID || "i779517";
const API_KEY = process.env.INTERVALS_API_KEY;
if (!API_KEY) {
  console.error("INTERVALS_API_KEY não configurada.");
  process.exit(1);
}
const AUTH = "Basic " + Buffer.from(`API_KEY:${API_KEY}`).toString("base64");

async function main() {
  // 1. Atualizar threshold_pace no sportSettings de corrida (id=3212498)
  const sportRes = await fetch(`https://intervals.icu/api/v1/athlete/${ATHLETE_ID}/sport-settings/3212498`, {
    method: "PUT",
    headers: { Authorization: AUTH, "Content-Type": "application/json" },
    body: JSON.stringify({
      threshold_pace: 2.97619, // 5'36"/km
      pace_units: "MINS_KM",
      load_order: "POWER_PACE_HR"
    })
  });
  const sportJson = await sportRes.json().catch(() => ({}));
  console.log("PUT sport-settings/3212498:", sportRes.status, {
    threshold_pace: sportJson.threshold_pace,
    pace_units: sportJson.pace_units,
    load_order: sportJson.load_order
  });

  // 2. Atualizar icu_training_load nas duas atividades que estavam com null
  const missingLoadUpdates = [
    { id: "i217609881", date: "2026-11-05", name: "Tiros 100/100 10x", rTSS: 32 },
    { id: "i204388517", date: "2026-10-31", name: "Longo 15km", rTSS: 136 }
  ];

  for (const item of missingLoadUpdates) {
    const res = await fetch(`https://intervals.icu/api/v1/activity/${item.id}`, {
      method: "PUT",
      headers: { Authorization: AUTH, "Content-Type": "application/json" },
      body: JSON.stringify({ icu_training_load: item.rTSS })
    });
    const body = await res.json().catch(() => ({}));
    console.log(`PUT /activity/${item.id} (${item.date}):`, res.status, "icu_training_load ->", body.icu_training_load);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

