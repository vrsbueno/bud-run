// Persistência sincronizada (Supabase PostgREST) para Check-in 15s e trocas de tênis.

function getConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, key, configured: Boolean(url && key) };
}

export function isSupabaseConfigured() {
  return getConfig().configured;
}

function buildHeaders(key, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra
  };
}

function mapRowToClient(row) {
  if (!row) return null;
  const out = { dateISO: row.date_iso };
  if (row.sleep_hours != null) out.sleepHours = Number(row.sleep_hours);
  if (row.fatigue != null) out.fatigue = Number(row.fatigue);
  if (row.soreness != null) out.soreness = Number(row.soreness);
  if (row.patellar_pain != null) out.patellarPain = Number(row.patellar_pain);
  if (row.tibial_pain != null) out.tibialPain = Number(row.tibial_pain);
  if (row.illness != null) out.illness = Boolean(row.illness);
  if (row.caffeine_mg != null) out.caffeineMg = Number(row.caffeine_mg);
  if (row.alcohol_category != null) out.alcoholCategory = row.alcohol_category;
  return out;
}

export async function fetchCheckins(athleteId) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false, items: [] };
  try {
    const res = await fetch(
      `${url}/rest/v1/bud_run_checkins?athlete_id=eq.${encodeURIComponent(athleteId)}&order=date_iso.asc&limit=90`,
      { headers: buildHeaders(key) }
    );
    if (!res.ok) return { ok: false, configured: true, items: [], error: `HTTP ${res.status}` };
    const rows = await res.json();
    return { ok: true, configured: true, items: Array.isArray(rows) ? rows.map(mapRowToClient) : [] };
  } catch (err) {
    return { ok: false, configured: true, items: [], error: err.message };
  }
}

export async function upsertCheckins(athleteId, items = []) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false };
  const valid = (Array.isArray(items) ? items : []).filter((c) => c && c.dateISO);
  if (valid.length === 0) return { ok: true, configured: true };

  try {
    await Promise.all(valid.map(async (c) => {
      const payload = {
        athlete_id: athleteId,
        date_iso: c.dateISO,
        updated_at: new Date().toISOString()
      };
      if ("sleepHours" in c) payload.sleep_hours = c.sleepHours ?? null;
      if ("fatigue" in c) payload.fatigue = c.fatigue ?? null;
      if ("soreness" in c) payload.soreness = c.soreness ?? null;
      if ("patellarPain" in c) payload.patellar_pain = c.patellarPain ?? null;
      if ("tibialPain" in c) payload.tibial_pain = c.tibialPain ?? null;
      if ("illness" in c) payload.illness = c.illness ?? null;
      if ("caffeineMg" in c) payload.caffeine_mg = c.caffeineMg ?? null;
      if ("alcoholCategory" in c) payload.alcohol_category = c.alcoholCategory ?? null;

      const res = await fetch(`${url}/rest/v1/bud_run_checkins?on_conflict=athlete_id,date_iso`, {
        method: "POST",
        headers: buildHeaders(key, { Prefer: "resolution=merge-duplicates" }),
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Supabase checkin upsert HTTP ${res.status}: ${txt}`);
      }
    }));
    return { ok: true, configured: true };
  } catch (err) {
    return { ok: false, configured: true, error: err.message };
  }
}

export async function fetchShoeOverrides(athleteId) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false, map: {} };
  try {
    const res = await fetch(
      `${url}/rest/v1/bud_run_shoe_overrides?athlete_id=eq.${encodeURIComponent(athleteId)}&select=activity_id,shoe_name`,
      { headers: buildHeaders(key) }
    );
    if (!res.ok) return { ok: false, configured: true, map: {}, error: `HTTP ${res.status}` };
    const rows = await res.json();
    const map = {};
    for (const r of Array.isArray(rows) ? rows : []) {
      if (r.activity_id && r.shoe_name) map[r.activity_id] = r.shoe_name;
    }
    return { ok: true, configured: true, map };
  } catch (err) {
    return { ok: false, configured: true, map: {}, error: err.message };
  }
}

export async function upsertShoeOverride(athleteId, activityId, shoeName) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false };
  try {
    const res = await fetch(`${url}/rest/v1/bud_run_shoe_overrides?on_conflict=athlete_id,activity_id`, {
      method: "POST",
      headers: buildHeaders(key, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        athlete_id: athleteId,
        activity_id: String(activityId),
        shoe_name: String(shoeName),
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) return { ok: false, configured: true, error: `HTTP ${res.status}` };
    return { ok: true, configured: true };
  } catch (err) {
    return { ok: false, configured: true, error: err.message };
  }
}

export async function fetchPersonalRecords(athleteId) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false, items: [] };
  try {
    const res = await fetch(
      `${url}/rest/v1/bud_run_personal_records?athlete_id=eq.${encodeURIComponent(athleteId)}`,
      { headers: buildHeaders(key) }
    );
    if (!res.ok) return { ok: false, configured: true, items: [] };
    const rows = await res.json();
    const items = (Array.isArray(rows) ? rows : []).map((r) => ({
      distanceKm: Number(r.distance_km),
      surface: r.surface,
      timeSec: Number(r.time_sec),
      time: r.time_label,
      pace: r.pace_label,
      paceSecPerKm: Number(r.pace_sec_per_km),
      date: r.record_date,
      source: r.source,
      activityId: r.activity_id || null,
      hasData: true
    }));
    return { ok: true, configured: true, items };
  } catch {
    return { ok: false, configured: true, items: [] };
  }
}

export async function upsertPersonalRecord(athleteId, rec) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false };
  try {
    const res = await fetch(`${url}/rest/v1/bud_run_personal_records?on_conflict=athlete_id,distance_km,surface`, {
      method: "POST",
      headers: buildHeaders(key, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        athlete_id: athleteId,
        distance_km: rec.distanceKm,
        surface: rec.surface,
        time_sec: rec.timeSec,
        time_label: rec.time,
        pace_label: rec.pace,
        pace_sec_per_km: rec.paceSecPerKm,
        record_date: rec.date,
        source: rec.source,
        activity_id: rec.activityId || null,
        updated_at: new Date().toISOString()
      })
    });
    return { ok: res.ok, configured: true };
  } catch {
    return { ok: false, configured: true };
  }
}

export async function fetchScannedRunIds(athleteId) {
  const { url, key, configured } = getConfig();
  if (!configured) return { ok: false, configured: false, ids: new Set() };
  try {
    const res = await fetch(
      `${url}/rest/v1/bud_run_scanned_runs?athlete_id=eq.${encodeURIComponent(athleteId)}&select=activity_id`,
      { headers: buildHeaders(key) }
    );
    if (!res.ok) return { ok: false, configured: true, ids: new Set() };
    const rows = await res.json();
    return { ok: true, configured: true, ids: new Set((Array.isArray(rows) ? rows : []).map((r) => String(r.activity_id))) };
  } catch {
    return { ok: false, configured: true, ids: new Set() };
  }
}

export async function markRunsScanned(athleteId, activityIds = []) {
  const { url, key, configured } = getConfig();
  if (!configured || !activityIds.length) return { ok: false, configured };
  try {
    const payload = activityIds.map((id) => ({
      athlete_id: athleteId,
      activity_id: String(id),
      scanned_at: new Date().toISOString()
    }));
    const res = await fetch(`${url}/rest/v1/bud_run_scanned_runs?on_conflict=athlete_id,activity_id`, {
      method: "POST",
      headers: buildHeaders(key, { Prefer: "resolution=ignore-duplicates" }),
      body: JSON.stringify(payload)
    });
    return { ok: res.ok, configured: true };
  } catch {
    return { ok: false, configured: true };
  }
}
}

