// Renderizadores SVG leves (0 dependências externas) com eixos, escala, linha de meta/baseline e tooltip.

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildSparklineSVG(values = [], color = "#38bdf8", w = 120, h = 28) {
  const nums = values.filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
  if (nums.length < 2) {
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><text x="4" y="18" fill="#64748b" font-size="9">Sem série</text></svg>`;
  }
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = Math.max(1, max - min);
  const pts = nums.map((v, i) => {
    const x = 4 + (i / (nums.length - 1)) * (w - 8);
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = pts[pts.length - 1].split(",");
  return `
    <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(" ")}"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${color}"/>
    </svg>
  `;
}

/**
 * Renderiza um gráfico de linhas multi-série com eixos, escala, linha de referência e tooltip interativo.
 */
export function buildLineChartHTML({
  id,
  title,
  plainSummary,
  series = [], // [{ name, color, points: [{ label, value, tip }] }]
  refLine = null, // { value, label, color }
  unit = "",
  emptyState = null
}) {
  const allPts = series.flatMap((s) => (s.points || []).filter((p) => p.value != null && Number.isFinite(Number(p.value))));
  if (allPts.length === 0) {
    return `
      <div class="chart-box">
        <div class="chart-head"><div class="chart-title">${esc(title)}</div></div>
        <div class="chart-plain">${esc(plainSummary || "")}</div>
        <div class="empty-state"><strong>Sem dados disponíveis ainda</strong>${esc(emptyState || "Nenhuma medição sincronizada.")}</div>
      </div>
    `;
  }

  const vals = allPts.map((p) => Number(p.value));
  if (refLine && Number.isFinite(refLine.value)) vals.push(refLine.value);
  let minY = Math.min(...vals);
  let maxY = Math.max(...vals);
  if (minY === maxY) { minY -= 5; maxY += 5; }
  const padY = (maxY - minY) * 0.12;
  minY = Math.floor((minY - padY) * 10) / 10;
  maxY = Math.ceil((maxY + padY) * 10) / 10;

  const W = 920;
  const H = 220;
  const ML = 52;
  const MR = 16;
  const MT = 16;
  const MB = 30;
  const PW = W - ML - MR;
  const PH = H - MT - MB;

  const xLabels = (series[0]?.points || []).map((p) => p.label);
  const count = Math.max(1, xLabels.length);
  const getX = (idx) => (count === 1 ? ML + PW / 2 : ML + (idx / (count - 1)) * PW);
  const getY = (val) => MT + PH - ((val - minY) / Math.max(0.001, maxY - minY)) * PH;

  // Grade Y (3 níveis)
  const yTicks = [minY, Math.round(((minY + maxY) / 2) * 10) / 10, maxY];
  const gridSvg = yTicks.map((t) => {
    const y = getY(t);
    return `
      <line x1="${ML}" y1="${y.toFixed(1)}" x2="${W - MR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.16)" stroke-dasharray="3,3"/>
      <text x="${ML - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="11">${t}${esc(unit)}</text>
    `;
  }).join("");

  // Eixo X (início, meio, fim)
  const xIdxSet = new Set([0, Math.floor((count - 1) / 2), count - 1]);
  const xTicksSvg = Array.from(xIdxSet).map((idx) => {
    if (!xLabels[idx]) return "";
    const x = getX(idx);
    return `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#94a3b8" font-size="11">${esc(xLabels[idx])}</text>`;
  }).join("");

  // Linha de meta/baseline
  let refSvg = "";
  if (refLine && Number.isFinite(refLine.value)) {
    const ry = getY(refLine.value);
    refSvg = `
      <line x1="${ML}" y1="${ry.toFixed(1)}" x2="${W - MR}" y2="${ry.toFixed(1)}" stroke="${refLine.color || "#fbbf24"}" stroke-width="1.5" stroke-dasharray="5,4"/>
      <text x="${W - MR - 4}" y="${(ry - 5).toFixed(1)}" text-anchor="end" fill="${refLine.color || "#fbbf24"}" font-size="11" font-weight="700">${esc(refLine.label)}</text>
    `;
  }

  // Séries e pontos interativos
  const linesSvg = series.map((s) => {
    const segs = [];
    let cur = [];
    (s.points || []).forEach((p, idx) => {
      if (p.value == null || !Number.isFinite(Number(p.value))) {
        if (cur.length > 0) { segs.push(cur); cur = []; }
      } else {
        cur.push(`${getX(idx).toFixed(1)},${getY(Number(p.value)).toFixed(1)}`);
      }
    });
    if (cur.length > 0) segs.push(cur);
    return segs.map((pts) =>
      pts.length > 1
        ? `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(" ")}"/>`
        : ""
    ).join("");
  }).join("");

  const hitPointsSvg = (xLabels || []).map((lbl, idx) => {
    const tipParts = series.map((s) => {
      const pt = s.points[idx];
      if (!pt || pt.value == null) return null;
      return `${s.name}: ${pt.tip || `${pt.value}${unit}`}`;
    }).filter(Boolean);
    if (tipParts.length === 0) return "";
    const firstValid = series.map((s) => s.points[idx]).find((pt) => pt && pt.value != null);
    const cx = getX(idx);
    const cy = getY(Number(firstValid.value));
    const tipText = `${lbl} • ${tipParts.join(" | ")}`;
    return `
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="${series[0].color}" opacity="0.85"/>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="14" fill="transparent" class="chart-hit" data-tip="${esc(tipText)}"/>
    `;
  }).join("");

  const legendHtml = series.map((s) => `
    <span class="legend-item"><span class="legend-dot" style="background:${s.color};"></span>${esc(s.name)}</span>
  `).join("");

  return `
    <div class="chart-box" data-chart-id="${esc(id)}">
      <div class="chart-head">
        <div class="chart-title">${esc(title)}</div>
        <div class="chart-legend">${legendHtml}</div>
      </div>
      <div class="chart-plain">${esc(plainSummary)}</div>
      <div class="chart-svg-wrap">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">
          ${gridSvg}
          ${refSvg}
          ${linesSvg}
          ${hitPointsSvg}
          ${xTicksSvg}
        </svg>
        <div class="chart-tooltip"></div>
      </div>
    </div>
  `;
}

/**
 * Gráfico de barras agrupadas (ex.: Planejado x Realizado semanal).
 */
export function buildBarChartHTML({
  id,
  title,
  plainSummary,
  bars = [], // [{ label, planned, actual, status, tip }]
  unit = " km"
}) {
  if (!bars || bars.length === 0) {
    return `
      <div class="chart-box">
        <div class="chart-head"><div class="chart-title">${esc(title)}</div></div>
        <div class="empty-state"><strong>Sem dados</strong>Nenhuma semana encontrada.</div>
      </div>
    `;
  }

  const maxY = Math.max(20, ...bars.map((b) => Math.max(b.planned || 0, b.actual || 0))) * 1.15;
  const W = 920;
  const H = 220;
  const ML = 46;
  const MR = 14;
  const MT = 16;
  const MB = 32;
  const PW = W - ML - MR;
  const PH = H - MT - MB;

  const getY = (val) => MT + PH - (val / maxY) * PH;
  const yTicks = [0, Math.round(maxY / 2), Math.round(maxY)];
  const gridSvg = yTicks.map((t) => {
    const y = getY(t);
    return `
      <line x1="${ML}" y1="${y.toFixed(1)}" x2="${W - MR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.16)" stroke-dasharray="3,3"/>
      <text x="${ML - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="11">${t}</text>
    `;
  }).join("");

  const groupW = PW / bars.length;
  const barW = Math.min(28, groupW * 0.34);

  const barsSvg = bars.map((b, idx) => {
    const gx = ML + idx * groupW + groupW / 2;
    const pVal = b.planned || 0;
    const aVal = b.actual || 0;
    const py = getY(pVal);
    const ay = getY(aVal);
    const pH = Math.max(0, MT + PH - py);
    const aH = Math.max(0, MT + PH - ay);
    const actColor = b.status === "planned" ? "rgba(56,189,248,0.25)" : "#10b981";
    const tip = `${b.label} • Plan: ${pVal.toFixed(1)}${unit} | Real: ${b.status === "planned" ? "Planejado" : `${aVal.toFixed(1)}${unit}`}${b.tip ? ` (${b.tip})` : ""}`;
    return `
      <rect x="${(gx - barW - 1).toFixed(1)}" y="${py.toFixed(1)}" width="${barW.toFixed(1)}" height="${pH.toFixed(1)}" rx="2" fill="rgba(56,189,248,0.45)"/>
      <rect x="${(gx + 1).toFixed(1)}" y="${ay.toFixed(1)}" width="${barW.toFixed(1)}" height="${aH.toFixed(1)}" rx="2" fill="${actColor}"/>
      <text x="${gx.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#94a3b8" font-size="11">${esc(b.shortLabel || b.label)}</text>
      <rect x="${(gx - groupW / 2).toFixed(1)}" y="${MT}" width="${groupW.toFixed(1)}" height="${PH}" fill="transparent" class="chart-hit" data-tip="${esc(tip)}"/>
    `;
  }).join("");

  return `
    <div class="chart-box" data-chart-id="${esc(id)}">
      <div class="chart-head">
        <div class="chart-title">${esc(title)}</div>
        <div class="chart-legend">
          <span class="legend-item"><span class="legend-dot" style="background:rgba(56,189,248,0.6);"></span>Planejado</span>
          <span class="legend-item"><span class="legend-dot" style="background:#10b981;"></span>Realizado</span>
        </div>
      </div>
      <div class="chart-plain">${esc(plainSummary)}</div>
      <div class="chart-svg-wrap">
        <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">
          ${gridSvg}
          ${barsSvg}
        </svg>
        <div class="chart-tooltip"></div>
      </div>
    </div>
  `;
}

/**
 * Conecta tooltips interativos (mouse e toque) nos gráficos SVG renderizados.
 */
export function bindChartTooltips(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll(".chart-box").forEach((box) => {
    const tipEl = box.querySelector(".chart-tooltip");
    const svgWrap = box.querySelector(".chart-svg-wrap");
    if (!tipEl || !svgWrap) return;

    const showTip = (hit, clientX, clientY) => {
      const txt = hit.getAttribute("data-tip");
      if (!txt) return;
      tipEl.textContent = txt;
      tipEl.style.display = "block";
      const rect = svgWrap.getBoundingClientRect();
      const left = Math.max(4, Math.min(rect.width - tipEl.offsetWidth - 4, clientX - rect.left - tipEl.offsetWidth / 2));
      const top = Math.max(0, clientY - rect.top - 34);
      tipEl.style.left = `${left}px`;
      tipEl.style.top = `${top}px`;
    };

    box.querySelectorAll(".chart-hit").forEach((hit) => {
      hit.addEventListener("mouseenter", (e) => showTip(hit, e.clientX, e.clientY));
      hit.addEventListener("mousemove", (e) => showTip(hit, e.clientX, e.clientY));
      hit.addEventListener("touchstart", (e) => {
        const t = e.touches[0];
        if (t) showTip(hit, t.clientX, t.clientY);
      }, { passive: true });
    });

    svgWrap.addEventListener("mouseleave", () => { tipEl.style.display = "none"; });
  });
}

