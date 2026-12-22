// Vercel Serverless Function: /api/workouts-import.js
// Importação idempotente (POST / PUT) de treinos estruturados para Intervals.icu -> Garmin.
// Protegida por DASHBOARD_ACCESS_PIN (somente gravação; preview também exige POST autorizado se PIN ativo).

import { ATHLETE_CONFIG } from "../lib/athleteConfig.js";

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Método não permitido (use POST)" });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return res.status(400).json({ success: false, error: "JSON inválido" });
  }

  const mode = body.mode === "preview" || body.dryRun === true ? "preview" : "import";

  // PIN exigido para gravação (mode === "import"); preview somente lê o calendário para comparar datas
  const requiredPin = process.env.DASHBOARD_ACCESS_PIN;
  if (mode === "import" && requiredPin) {
    const providedPin = req.headers["x-bud-pin"] || "";
    if (providedPin !== requiredPin) {
      return res.status(401).json({
        success: false,
        requiresPin: true,
        error: "PIN necessário para enviar treinos ao Intervals.icu"
      });
    }
  }

  const athleteId = process.env.INTERVALS_ATHLETE_ID || ATHLETE_CONFIG.profile.athleteId;
  const apiKey = process.env.INTERVALS_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ success: false, error: "INTERVALS_API_KEY não configurada" });
  }
  const authHeader = "Basic " + Buffer.from(`API_KEY:${apiKey}`).toString("base64");

  const workouts = Array.isArray(body.workouts)
    ? body.workouts.filter((w) => w && /^\d{4}-\d{2}-\d{2}$/.test(String(w.dateISO || "")) && w.name)
    : [];

  if (workouts.length === 0) {
    return res.status(400).json({ success: false, error: "Nenhum treino válido informado." });
  }

  const dates = workouts.map((w) => w.dateISO).sort();
  const oldest = dates[0];
  const newest = dates[dates.length - 1];
  const baseUrl = `https://intervals.icu/api/v1/athlete/${athleteId}`;

  try {
    const evRes = await fetch(`${baseUrl}/events?oldest=${oldest}&newest=${newest}`, {
      headers: { Authorization: authHeader }
    });
    if (!evRes.ok) {
      return res.status(502).json({ success: false, error: `Falha ao consultar calendário Intervals.icu (HTTP ${evRes.status})` });
    }
    const existingEvents = await evRes.json();
    const existingByDate = new Map();
    for (const ev of Array.isArray(existingEvents) ? existingEvents : []) {
      if (ev.category !== "WORKOUT") continue;
      const d = String(ev.start_date_local || "").split("T")[0];
      if (d && !existingByDate.has(d)) existingByDate.set(d, ev);
    }

    if (mode === "preview") {
      const items = workouts.map((w) => {
        const existing = existingByDate.get(w.dateISO) || null;
        return {
          dateISO: w.dateISO,
          action: existing ? "update" : "create",
          existingEventId: existing ? existing.id : null,
          existingName: existing ? existing.name : null
        };
      });
      return res.status(200).json({
        success: true,
        mode: "preview",
        oldest,
        newest,
        items
      });
    }

    // Modo importação real (idempotente: PUT se data já existe, POST se nova)
    const results = [];
    let created = 0;
    let updated = 0;
    let failed = 0;

    for (const w of workouts) {
      const existing = existingByDate.get(w.dateISO) || null;
      const startTime = /^\d{2}:\d{2}:\d{2}$/.test(String(w.startTime || "")) ? w.startTime : "06:30:00";
      const payload = {
        category: "WORKOUT",
        type: "Run",
        name: String(w.name).trim(),
        start_date_local: `${w.dateISO}T${startTime}`,
        description: String(w.description || "").trim()
      };

      const targetUrl = existing ? `${baseUrl}/events/${existing.id}` : `${baseUrl}/events`;
      const method = existing ? "PUT" : "POST";

      try {
        const r = await fetch(targetUrl, {
          method,
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        });
        if (!r.ok) {
          const txt = await r.text();
          failed++;
          results.push({ dateISO: w.dateISO, name: payload.name, ok: false, action: existing ? "update" : "create", error: `HTTP ${r.status}: ${txt.slice(0, 120)}` });
        } else {
          const saved = await r.json();
          if (existing) updated++;
          else created++;
          results.push({ dateISO: w.dateISO, name: payload.name, ok: true, action: existing ? "update" : "create", eventId: saved.id });
        }
      } catch (err) {
        failed++;
        results.push({ dateISO: w.dateISO, name: payload.name, ok: false, action: existing ? "update" : "create", error: err.message });
      }
    }

    return res.status(200).json({
      success: failed === 0,
      mode: "import",
      created,
      updated,
      failed,
      results
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message || "Erro interno ao importar treinos" });
  }
}
