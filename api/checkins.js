// Vercel Serverless Function: /api/checkins.js
// Sincroniza Check-in 15s e trocas de tênis com Supabase entre dispositivos.

import { ATHLETE_CONFIG } from "../lib/athleteConfig.js";
import {
  fetchCheckins,
  fetchShoeOverrides,
  isSupabaseConfigured,
  upsertCheckins,
  upsertShoeOverride
} from "../lib/supabaseStore.js";

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  const requiredPin = process.env.DASHBOARD_ACCESS_PIN;
  if (req.method === "POST" && requiredPin) {
    const providedPin = req.headers["x-bud-pin"] || "";
    if (providedPin !== requiredPin) {
      return res.status(401).json({ success: false, requiresPin: true, error: "PIN necessário para gravar alterações" });
    }
  }

  const athleteId = process.env.INTERVALS_ATHLETE_ID || ATHLETE_CONFIG.profile.athleteId;
  if (!isSupabaseConfigured()) {
    return res.status(200).json({
      success: true,
      configured: false,
      checkins: [],
      shoeOverrides: {}
    });
  }

  try {
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      if (Array.isArray(body.checkins) && body.checkins.length > 0) {
        const upRes = await upsertCheckins(athleteId, body.checkins);
        if (!upRes.ok) {
          return res.status(502).json({ success: false, configured: true, error: upRes.error || "Falha ao gravar check-in" });
        }
      }
      if (body.shoeOverride?.activityId && body.shoeOverride?.shoeName) {
        const shRes = await upsertShoeOverride(athleteId, body.shoeOverride.activityId, body.shoeOverride.shoeName);
        if (!shRes.ok) {
          return res.status(502).json({ success: false, configured: true, error: shRes.error || "Falha ao gravar tênis" });
        }
      }
    }

    const [chkRes, shoeRes] = await Promise.all([
      fetchCheckins(athleteId),
      fetchShoeOverrides(athleteId)
    ]);

    return res.status(200).json({
      success: true,
      configured: true,
      checkins: chkRes.items || [],
      shoeOverrides: shoeRes.map || {}
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message || "Erro interno" });
  }
}

