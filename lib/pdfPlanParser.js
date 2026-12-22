// Parser determinístico puro para planilhas PDF no modelo #Correr#Viver
// (grade de 1 página em 7 colunas Segunda..Domingo com cabeçalho Mês / Início / Término).
// Regras aplicadas (AGENTS.md + Pacote 2):
// 1. Sem Zonas de Pace automáticas (Z1..Z5 Pace)
// 2. Sem etapa de Cooldown / Desaquecimento
// 3. Rodagens, longões e provas em bloco único
// 4. Educativos e força específica APENAS em Obs: no topo
// 5. Warmup antes de séries/progressivos/rampas
// 6. Rampas por tempo em sintaxe limpa ("- Rampa (tiros de 200 metros) 15m") + distância estimada

const MONTHS_PT = {
  janeiro: 1, jan: 1,
  fevereiro: 2, fev: 2,
  marco: 3, mar: 3,
  abril: 4, abr: 4,
  maio: 5, mai: 5,
  junho: 6, jun: 6,
  julho: 7, jul: 7,
  agosto: 8, ago: 8,
  setembro: 9, set: 9,
  outubro: 10, out: 10,
  novembro: 11, nov: 11,
  dezembro: 12, dez: 12
};

const WEEKDAY_HEADERS = [
  { key: "segunda", col: 0, label: "Seg" },
  { key: "terca", col: 1, label: "Ter" },
  { key: "quarta", col: 2, label: "Qua" },
  { key: "quinta", col: 3, label: "Qui" },
  { key: "sexta", col: 4, label: "Sex" },
  { key: "sabado", col: 5, label: "Sáb" },
  { key: "domingo", col: 6, label: "Dom" }
];

function stripAccents(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function addDaysISO(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDM(iso) {
  const [, m, d] = String(iso || "").split("-");
  return d && m ? `${d}/${m}` : iso;
}

function isoToMonIdx(iso) {
  // 0 = Segunda .. 6 = Domingo
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return dow === 0 ? 6 : dow - 1;
}

function inferYearForMonth(monthNum, referenceDateISO = null, overrideYear = null) {
  if (overrideYear && Number.isFinite(Number(overrideYear))) return Number(overrideYear);
  const ref = referenceDateISO || new Date().toISOString().slice(0, 10);
  const [refY, refM] = ref.split("-").map(Number);
  if (!refY || !refM || !monthNum) return refY || new Date().getFullYear();
  // Se estamos em Nov/Dez e a planilha é de Jan/Fev/Mar, assume ano seguinte
  if (refM >= 11 && monthNum <= 3) return refY + 1;
  // Se estamos em Jan/Fev e a planilha é de Dez, assume ano anterior
  if (refM <= 2 && monthNum === 12) return refY - 1;
  return refY;
}

/**
 * Monta um treino de prova limpo quando o atleta confirma a distância de uma célula "Corrida".
 */
export function buildRaceWorkout(distanceKm, customName = "") {
  const kmNum = Number(String(distanceKm || "").replace(",", "."));
  const cleanKm = Number.isFinite(kmNum) && kmNum > 0 ? Math.round(kmNum * 10) / 10 : 0;
  const kmStr = cleanKm % 1 === 0 ? String(cleanKm) : String(cleanKm);
  const name = customName && customName.trim()
    ? customName.trim()
    : (cleanKm > 0 ? `Prova ${kmStr}km` : "Prova");
  const description = cleanKm > 0 ? `Prova\n- Prova ${kmStr}km` : "Prova\n- Prova";
  return {
    name,
    description,
    estimatedKm: cleanKm,
    blocks: cleanKm > 0 ? [`Prova ${kmStr}km (bloco único)`] : ["Prova"],
    needsConfirmation: cleanKm <= 0,
    isRacePlaceholder: true,
    warnings: cleanKm <= 0 ? ["Informe a distância exata da prova (ex.: 10 km)."] : []
  };
}

/**
 * Traduz o texto bruto de uma célula da grade #Correr#Viver para a sintaxe limpa do Intervals.icu / Garmin.
 */
export function parseCellWorkout(rawText, paceSecPerKm = 360) {
  const rawLines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return null;

  const joined = rawLines.join(" • ");
  const joinedNorm = stripAccents(joined);

  // Caso especial: célula escrita apenas como "Corrida" (prova sem distância explícita)
  if (/^corrida$/i.test(joinedNorm)) {
    return {
      rawText: rawLines.join("\n"),
      name: "Prova (confirmar distância)",
      description: "Prova\n- Prova",
      estimatedKm: 0,
      blocks: ["⚠️ Confirmar distância da prova"],
      needsConfirmation: true,
      isRacePlaceholder: true,
      warnings: ["Célula marcada apenas como 'Corrida': informe a distância exata (ex.: 7 km, 10 km) antes de enviar."]
    };
  }

  // Caso especial: célula já vem com "Prova 10k" / "Corrida 10km"
  const raceMatch = joinedNorm.match(/^(?:prova|corrida)\s+(\d+(?:[.,]\d+)?)\s*(?:km|k)\b/i);
  if (raceMatch) {
    const built = buildRaceWorkout(raceMatch[1]);
    return { ...built, rawText: rawLines.join("\n"), isRacePlaceholder: false };
  }

  // Caso simples: Longão em bloco único ("longo 15km", "longão 18k")
  const longMatch = joinedNorm.match(/^long(?:o|ao)\s+(\d+(?:[.,]\d+)?)\s*(?:km|k)?\b/i);
  if (longMatch && rawLines.length === 1) {
    const km = Number(longMatch[1].replace(",", "."));
    const kmTxt = km % 1 === 0 ? String(km) : String(km);
    return {
      rawText: rawLines.join("\n"),
      name: `Longão ${kmTxt}km`,
      description: `Longão\n- Longão ${kmTxt}km`,
      estimatedKm: Math.round(km * 10) / 10,
      blocks: [`Longão ${kmTxt}km (bloco único)`],
      needsConfirmation: false,
      isRacePlaceholder: false,
      warnings: []
    };
  }

  // Caso simples: Rodagem leve em bloco único ("6k leve", "4k leve", "6km regenerativo")
  const easyOnlyMatch = joinedNorm.match(/^(\d+(?:[.,]\d+)?)\s*(?:km|k)\s*(?:leve|regenerativo|solto|rodagem)?$/i);
  if (easyOnlyMatch && rawLines.length === 1) {
    const km = Number(easyOnlyMatch[1].replace(",", "."));
    const kmTxt = km % 1 === 0 ? String(km) : String(km);
    return {
      rawText: rawLines.join("\n"),
      name: `Rodagem ${kmTxt}k Leve`,
      description: `Rodagem\n- Rodagem ${kmTxt}km`,
      estimatedKm: Math.round(km * 10) / 10,
      blocks: [`Rodagem ${kmTxt}km (bloco único)`],
      needsConfirmation: false,
      isRacePlaceholder: false,
      warnings: []
    };
  }

  // Parser estruturado linha a linha (treinos compostos)
  const obsList = [];
  const sections = [];
  const nameParts = [];
  const blocks = [];
  const warnings = [];
  let estimatedKm = 0;
  let pending100x100 = false;
  let hasRampDrills = false;
  let unrecognizedLines = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const norm = stripAccents(line).replace(/[’`´]/g, "'");

    // 1) Educativos de rampa / força / educativos gerais -> SOMENTE Obs:
    if (/educativo.*rampa|rampa.*educativo/i.test(norm)) {
      hasRampDrills = true;
      continue;
    }
    if (/^educativos?\b/i.test(norm)) {
      obsList.push("Fazer educativos após o aquecimento.");
      blocks.push("Obs: Educativos");
      continue;
    }
    if (/forca\s*especifica/i.test(norm)) {
      obsList.push("Fazer força específica após o aquecimento.");
      blocks.push("Obs: Força específica");
      continue;
    }

    // 2) Aquecimento ("2k aquec", "aquec 2km")
    const warmMatch = norm.match(/(?:(\d+(?:[.,]\d+)?)\s*(?:km|k)\s*aquec|aquec\w*\s*(\d+(?:[.,]\d+)?)\s*(?:km|k))/i);
    if (warmMatch) {
      const km = Number((warmMatch[1] || warmMatch[2]).replace(",", "."));
      const kmTxt = km % 1 === 0 ? String(km) : String(km);
      sections.push(`Warmup\n- Aquecimento ${kmTxt}km`);
      nameParts.push(`${kmTxt}k Aquec`);
      blocks.push(`Aquec ${kmTxt}km`);
      estimatedKm += km;
      continue;
    }

    // 3) Tiros 100/100 + "N vezes" (pode vir em 1 ou 2 linhas)
    const pairInline = norm.match(/^(\d+)\s*\/\s*(\d+)\s+(?:x\s*|\(\s*)?(\d+)\s*(?:vezes|voltas|x)\b/i);
    if (pairInline) {
      const fastM = Number(pairInline[1]);
      const easyM = Number(pairInline[2]);
      const reps = Number(pairInline[3]);
      sections.push(`${reps}x\n- Forte ${fastM}mtr\n- Trote leve ${easyM}mtr`);
      nameParts.push(`${fastM}m/${easyM}m (${reps} voltas)`);
      blocks.push(`${reps}x ${fastM}m/${easyM}m`);
      estimatedKm += ((fastM + easyM) * reps) / 1000;
      continue;
    }
    const pairStart = norm.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (pairStart) {
      const fastM = Number(pairStart[1]);
      const easyM = Number(pairStart[2]);
      const nextNorm = i + 1 < rawLines.length ? stripAccents(rawLines[i + 1]) : "";
      const nextReps = nextNorm.match(/^(\d+)\s*(?:vezes|voltas|x)\b/i);
      const reps = nextReps ? Number(nextReps[1]) : 10;
      if (nextReps) i++;
      else warnings.push(`Repetições não encontradas após ${line}; assumido ${reps}x.`);
      sections.push(`${reps}x\n- Forte ${fastM}mtr\n- Trote leve ${easyM}mtr`);
      nameParts.push(`${fastM}m/${easyM}m (${reps} voltas)`);
      blocks.push(`${reps}x ${fastM}m/${easyM}m`);
      estimatedKm += ((fastM + easyM) * reps) / 1000;
      pending100x100 = false;
      continue;
    }
    if (pending100x100 && /^(\d+)\s*(?:vezes|voltas|x)\b/i.test(norm)) {
      pending100x100 = false;
      continue;
    }

    // 4) Rampa por tempo ("15' rampa 200m", "20' rampa 200m") -> sintaxe limpa Pacote 2
    const rampTimeMatch = norm.match(/(\d+)\s*(?:'|min|m)\s*rampa(?:\s*(\d+)\s*m(?:tr)?)?/i);
    if (rampTimeMatch) {
      const mins = Number(rampTimeMatch[1]);
      const distM = rampTimeMatch[2] ? Number(rampTimeMatch[2]) : null;
      const estRampKm = Math.round(((mins * 60) / paceSecPerKm) * 10) / 10;
      if (distM) {
        obsList.push(
          hasRampDrills
            ? `Fazer educativos de rampa e tiros de ${distM}m em rampa durante ${mins}'.`
            : `Fazer tiros de ${distM}m em rampa durante ${mins}'.`
        );
        hasRampDrills = false;
        sections.push(`Rampa\n- Rampa (tiros de ${distM} metros) ${mins}m`);
        nameParts.push(`${mins}' Rampa ${distM}m`);
        blocks.push(`Rampa ${mins}' (~${estRampKm.toFixed(1).replace(".", ",")} km est.)`);
      } else {
        if (hasRampDrills) {
          obsList.push(`Fazer educativos de rampa durante ${mins}'.`);
          hasRampDrills = false;
        }
        sections.push(`Rampa\n- Rampa ${mins}m`);
        nameParts.push(`${mins}' Rampa`);
        blocks.push(`Rampa ${mins}' (~${estRampKm.toFixed(1).replace(".", ",")} km est.)`);
      }
      estimatedKm += estRampKm;
      continue;
    }

    // 5) Séries intervaladas ("2x2k 3' int", "4x1k 2' rec", "6x400m 90s")
    const intKmMatch = norm.match(/(\d+)\s*x\s*(\d+(?:[.,]\d+)?)\s*(?:km|k)\b(?:\s*(\d+)\s*(?:'|min|m)\s*(?:int|rec|pausa)?)?/i);
    if (intKmMatch) {
      const reps = Number(intKmMatch[1]);
      const repKm = Number(intKmMatch[2].replace(",", "."));
      const repKmTxt = repKm % 1 === 0 ? String(repKm) : String(repKm);
      const recMin = intKmMatch[3] ? Number(intKmMatch[3]) : null;
      if (recMin) {
        sections.push(`${reps}x\n- Tiro ${repKmTxt}km\n- Recuperação ${recMin}m`);
        nameParts.push(`${reps}x${repKmTxt}k (rec ${recMin}')`);
        blocks.push(`${reps}x${repKmTxt}km (rec ${recMin}')`);
      } else {
        sections.push(`${reps}x\n- Tiro ${repKmTxt}km`);
        nameParts.push(`${reps}x${repKmTxt}k`);
        blocks.push(`${reps}x${repKmTxt}km`);
      }
      estimatedKm += reps * repKm;
      continue;
    }
    const intMtrMatch = norm.match(/(\d+)\s*x\s*(\d+)\s*m(?:tr)?\b(?:\s*(\d+)\s*(?:'|min|m|s)\s*(?:int|rec|pausa)?)?/i);
    if (intMtrMatch) {
      const reps = Number(intMtrMatch[1]);
      const repM = Number(intMtrMatch[2]);
      const recVal = intMtrMatch[3] ? Number(intMtrMatch[3]) : null;
      const recUnit = /s\b/i.test(norm.slice(norm.indexOf(intMtrMatch[3] || ""))) ? "s" : "m";
      if (recVal) {
        sections.push(`${reps}x\n- Tiro ${repM}mtr\n- Recuperação ${recVal}${recUnit}`);
        nameParts.push(`${reps}x${repM}m (rec ${recVal}${recUnit === "s" ? "s" : "'"})`);
        blocks.push(`${reps}x${repM}m`);
      } else {
        sections.push(`${reps}x\n- Tiro ${repM}mtr`);
        nameParts.push(`${reps}x${repM}m`);
        blocks.push(`${reps}x${repM}m`);
      }
      estimatedKm += (reps * repM) / 1000;
      continue;
    }

    // 6) Progressivo / Ritmo / Tempo ("4k progressivo", "5k progressivo", "4k ritmo")
    const progMatch = norm.match(/^(\d+(?:[.,]\d+)?)\s*(?:km|k)\s*(progressiv\w*|ritmo|tempo|forte)/i);
    if (progMatch) {
      const km = Number(progMatch[1].replace(",", "."));
      const kmTxt = km % 1 === 0 ? String(km) : String(km);
      const kind = /progressiv/i.test(progMatch[2]) ? "Progressivo" : "Ritmo";
      sections.push(`${kind}\n- ${kind} ${kmTxt}km`);
      nameParts.push(`${kmTxt}k ${kind}`);
      blocks.push(`${kind} ${kmTxt}km`);
      estimatedKm += km;
      continue;
    }

    // 7) Rodagem leve / complemento ("4k leve", "5k leve", "3k leve")
    const easyMatch = norm.match(/^(\d+(?:[.,]\d+)?)\s*(?:km|k)\s*(leve|solto|regenerativo|rodagem)?$/i);
    if (easyMatch) {
      const km = Number(easyMatch[1].replace(",", "."));
      const kmTxt = km % 1 === 0 ? String(km) : String(km);
      sections.push(`Rodagem\n- Rodagem ${kmTxt}km`);
      nameParts.push(`${kmTxt}k Leve`);
      blocks.push(`Rodagem ${kmTxt}km`);
      estimatedKm += km;
      continue;
    }

    // 8) Longão em célula multilinha ("longo 15km")
    const longMulti = norm.match(/^long(?:o|ao)\s+(\d+(?:[.,]\d+)?)\s*(?:km|k)?\b/i);
    if (longMulti) {
      const km = Number(longMulti[1].replace(",", "."));
      const kmTxt = km % 1 === 0 ? String(km) : String(km);
      sections.push(`Longão\n- Longão ${kmTxt}km`);
      nameParts.push(`Longão ${kmTxt}km`);
      blocks.push(`Longão ${kmTxt}km`);
      estimatedKm += km;
      continue;
    }

    // Linha não reconhecida -> vai para Obs e marca alerta âmbar para conferência
    unrecognizedLines++;
    obsList.push(line);
    warnings.push(`Trecho não reconhecido automaticamente: "${line}". Confira o bloco gerado.`);
  }

  if (hasRampDrills) {
    obsList.push("Fazer educativos de rampa.");
    blocks.unshift("Obs: Educativos Rampa");
  }

  // Se for um treino só de 100m/100m após aquecimento, manter nome curto padrão
  const onlyWarmAnd100 = nameParts.length === 2 && /Aquec/i.test(nameParts[0]) && /100m\/100m/i.test(nameParts[1]);
  const finalName = onlyWarmAnd100
    ? nameParts[1]
    : (nameParts.length > 0 ? nameParts.join(" + ") : rawLines[0]);

  const descParts = [];
  if (obsList.length > 0) descParts.push(`Obs: ${obsList.join(" ")}`);
  descParts.push(...sections);

  return {
    rawText: rawLines.join("\n"),
    name: finalName,
    description: descParts.join("\n\n"),
    estimatedKm: Math.round(estimatedKm * 10) / 10,
    blocks: blocks.length > 0 ? blocks : [finalName],
    needsConfirmation: sections.length === 0 || unrecognizedLines > 0,
    isRacePlaceholder: false,
    warnings
  };
}

function multiplyMatrix(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
  ];
}

function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function dedupeSortedCoords(arr, tol = 4, descending = false) {
  const sorted = [...arr].filter(Number.isFinite).sort((a, b) => (descending ? b - a : a - b));
  const out = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(out[out.length - 1] - v) > tol) {
      out.push(Math.round(v * 1000) / 1000);
    }
  }
  return out;
}

/**
 * Extrai as bordas reais horizontais (rowBoundsY) e verticais (colBoundsX) da grade do PDF
 * a partir de page.getOperatorList() do pdf.js (suporta linhas m/l e retângulos de célula re).
 */
export function extractGridGeometryFromOperatorList(opList, OPS = {}) {
  const fnArray = opList?.fnArray || [];
  const argsArray = opList?.argsArray || [];

  const OP_SAVE = OPS.save ?? 10;
  const OP_RESTORE = OPS.restore ?? 11;
  const OP_TRANSFORM = OPS.transform ?? 12;
  const OP_MOVE_TO = OPS.moveTo ?? 13;
  const OP_LINE_TO = OPS.lineTo ?? 14;
  const OP_CURVE_TO = OPS.curveTo ?? 15;
  const OP_CURVE_TO2 = OPS.curveTo2 ?? 16;
  const OP_CURVE_TO3 = OPS.curveTo3 ?? 17;
  const OP_CLOSE_PATH = OPS.closePath ?? 18;
  const OP_RECT = OPS.rectangle ?? 19;
  const OP_CONSTRUCT_PATH = OPS.constructPath ?? 91;

  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const hLines = [];
  const vLines = [];
  const rectYEdges = [];
  const rectXEdges = [];

  const recordSegment = (x1Raw, y1Raw, x2Raw, y2Raw) => {
    const [x1, y1] = applyMatrix(ctm, x1Raw, y1Raw);
    const [x2, y2] = applyMatrix(ctm, x2Raw, y2Raw);
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    if (dy <= 2 && dx >= 200) hLines.push((y1 + y2) / 2);
    else if (dx <= 2 && dy >= 80) vLines.push((x1 + x2) / 2);
  };

  const recordRect = (x, y, w, h) => {
    const [x1, y1] = applyMatrix(ctm, x, y);
    const [x2, y2] = applyMatrix(ctm, x + w, y + h);
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const rw = maxX - minX;
    const rh = maxY - minY;
    if (rw >= 40 && rh >= 12 && rw <= 760) {
      rectYEdges.push(minY, maxY);
      rectXEdges.push(minX, maxX);
    }
  };

  const walkPathOps = (ops, coords) => {
    if (!ops || !coords) return;
    let curX = 0;
    let curY = 0;
    let startX = 0;
    let startY = 0;
    let u = 0;
    for (let k = 0; k < ops.length; k++) {
      const subOp = ops[k] | 0;
      if (subOp === OP_MOVE_TO) {
        curX = coords[u++];
        curY = coords[u++];
        startX = curX;
        startY = curY;
      } else if (subOp === OP_LINE_TO) {
        const nx = coords[u++];
        const ny = coords[u++];
        recordSegment(curX, curY, nx, ny);
        curX = nx;
        curY = ny;
      } else if (subOp === OP_CURVE_TO) {
        u += 4;
        curX = coords[u++];
        curY = coords[u++];
      } else if (subOp === OP_CURVE_TO2 || subOp === OP_CURVE_TO3) {
        u += 2;
        curX = coords[u++];
        curY = coords[u++];
      } else if (subOp === OP_CLOSE_PATH) {
        recordSegment(curX, curY, startX, startY);
        curX = startX;
        curY = startY;
      } else if (subOp === OP_RECT) {
        const rx = coords[u++];
        const ry = coords[u++];
        const rw = coords[u++];
        const rh = coords[u++];
        recordRect(rx, ry, rw, rh);
        curX = rx;
        curY = ry;
      }
    }
  };

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];
    if (fn === OP_SAVE) {
      stack.push([...ctm]);
    } else if (fn === OP_RESTORE) {
      if (stack.length > 0) ctm = stack.pop();
    } else if (fn === OP_TRANSFORM && Array.isArray(args) && args.length >= 6) {
      ctm = multiplyMatrix(ctm, args);
    } else if (fn === OP_CONSTRUCT_PATH && Array.isArray(args)) {
      if (Array.isArray(args[0]) || ArrayBuffer.isView(args[0])) {
        walkPathOps(args[0], args[1]);
      } else if (typeof args[0] === "number" && args[1]?.[0]) {
        // Formato compacto de versões mais novas do pdf.js (args[1][0] intercalado)
        const buf = args[1][0];
        let u = 0;
        let curX = 0;
        let curY = 0;
        while (u < buf.length) {
          const op = buf[u++];
          if (op === OP_MOVE_TO) { curX = buf[u++]; curY = buf[u++]; }
          else if (op === OP_LINE_TO) {
            const nx = buf[u++]; const ny = buf[u++];
            recordSegment(curX, curY, nx, ny);
            curX = nx; curY = ny;
          } else if (op === OP_RECT) {
            const rx = buf[u++]; const ry = buf[u++]; const rw = buf[u++]; const rh = buf[u++];
            recordRect(rx, ry, rw, rh);
          } else if (op === OP_CURVE_TO) { u += 6; }
          else if (op === OP_CURVE_TO2 || op === OP_CURVE_TO3) { u += 4; }
        }
      }
    } else if (fn === OP_RECT && Array.isArray(args) && args.length >= 4) {
      recordRect(args[0], args[1], args[2], args[3]);
    }
  }

  let rowBoundsY = dedupeSortedCoords(hLines, 4, true);
  let colBoundsX = dedupeSortedCoords(vLines, 4, false);

  // Fallback para PDFs que desenham bordas apenas via retângulos de célula (re)
  if (rowBoundsY.length < 3 && rectYEdges.length >= 6) {
    const counts = [];
    for (const y of rectYEdges) {
      const hit = counts.find((c) => Math.abs(c.v - y) <= 3);
      if (hit) hit.n++;
      else counts.push({ v: y, n: 1 });
    }
    rowBoundsY = dedupeSortedCoords(counts.filter((c) => c.n >= 3).map((c) => c.v), 4, true);
  }
  if (colBoundsX.length < 8 && rectXEdges.length >= 8) {
    const counts = [];
    for (const x of rectXEdges) {
      const hit = counts.find((c) => Math.abs(c.v - x) <= 3);
      if (hit) hit.n++;
      else counts.push({ v: x, n: 1 });
    }
    colBoundsX = dedupeSortedCoords(counts.filter((c) => c.n >= 3).map((c) => c.v), 4, false);
  }

  return { rowBoundsY, colBoundsX };
}

/**
 * Extrai a grade completa de treinos a partir dos itens de texto com coordenadas (x, y) da página 1 do PDF #Correr#Viver.
 * `items`: [{ str, x, y, width?, height? }] (coordenadas nativas do pdf.js, Y crescendo para cima).
 * `rowBoundsY`: array decrescente de Y das linhas horizontais reais da tabela (extraído de getOperatorList).
 * `colBoundsX`: array crescente de X das linhas verticais reais da tabela (extraído de getOperatorList).
 */
export function parsePdfTextItemsToPlan(items = [], { referenceDateISO = null, overrideYear = null, rowBoundsY = null, colBoundsX = null } = {}) {
  const cleanItems = (Array.isArray(items) ? items : [])
    .map((it) => ({
      str: String(it?.str || "").trim(),
      x: Number(it?.x ?? 0),
      y: Number(it?.y ?? 0)
    }))
    .filter((it) => it.str.length > 0);

  if (cleanItems.length === 0) {
    return { ok: false, error: "Nenhum texto legível encontrado no PDF.", workouts: [], meta: {} };
  }

  const fullText = cleanItems.map((it) => it.str).join(" ");

  // 1) Metadados do cabeçalho: Mês, Início:DD/MM, Término:DD/MM
  const monthMatch = fullText.match(/M[êe]s\s*:\s*([A-Za-zÀ-ÿ]+)/i);
  const startMatch = fullText.match(/In[íi]cio\s*:\s*(\d{1,2})\s*\/\s*(\d{1,2})/i);
  const endMatch = fullText.match(/T[ée]rmino\s*:\s*(\d{1,2})\s*\/\s*(\d{1,2})/i);

  const monthNameRaw = monthMatch ? monthMatch[1] : null;
  const monthFromName = monthNameRaw ? MONTHS_PT[stripAccents(monthNameRaw)] || null : null;
  const startDay = startMatch ? Number(startMatch[1]) : null;
  const startMonth = startMatch ? Number(startMatch[2]) : monthFromName;
  const endDay = endMatch ? Number(endMatch[1]) : null;
  const endMonth = endMatch ? Number(endMatch[2]) : startMonth;

  if (!startDay || !startMonth) {
    return {
      ok: false,
      error: "Cabeçalho 'Início:DD/MM' não encontrado no PDF. Confirme se é o modelo #Correr#Viver.",
      workouts: [],
      meta: { monthName: monthNameRaw }
    };
  }

  const year = inferYearForMonth(monthFromName || startMonth, referenceDateISO, overrideYear);
  const startISO = `${year}-${pad2(startMonth)}-${pad2(startDay)}`;
  const endYear = endMonth && endMonth < startMonth ? year + 1 : year;
  const endISO = endDay && endMonth
    ? `${endYear}-${pad2(endMonth)}-${pad2(endDay)}`
    : `${year}-${pad2(startMonth)}-${pad2(new Date(year, startMonth, 0).getDate())}`;

  // 2) Localizar as 7 colunas (Segunda..Domingo)
  const colAnchors = [];
  for (const h of WEEKDAY_HEADERS) {
    const found = cleanItems.find((it) => stripAccents(it.str) === h.key);
    if (found) colAnchors.push({ ...h, x: found.x, y: found.y });
  }
  if (colAnchors.length < 7) {
    return {
      ok: false,
      error: `Cabeçalhos dos dias da semana incompletos (encontrados ${colAnchors.length}/7).`,
      workouts: [],
      meta: { startISO, endISO, year }
    };
  }
  colAnchors.sort((a, b) => a.col - b.col);
  const headerY = colAnchors.reduce((s, c) => s + c.y, 0) / colAnchors.length;

  // Rodapé ("Atleta:...") delimita o fim da grade
  const footerItem = cleanItems.find((it) => /^atleta\s*:/i.test(stripAccents(it.str)));
  const footerY = footerItem ? footerItem.y : -Infinity;

  // Itens dentro do corpo da tabela (estritamente abaixo do cabeçalho e acima do rodapé)
  const bodyItems = cleanItems.filter((it) => it.y < headerY - 6 && it.y > footerY + 6);

  // Atribuir cada item à sua coluna (priorizando bordas verticais reais colBoundsX do PDF)
  let colBoxes = null;
  if (Array.isArray(colBoundsX) && colBoundsX.length >= 8) {
    const sortedX = dedupeSortedCoords(colBoundsX, 4, false);
    const mapped = colAnchors.map((anc) => {
      for (let i = 0; i < sortedX.length - 1; i++) {
        if (anc.x >= sortedX[i] - 2 && anc.x < sortedX[i + 1] + 2) {
          return { left: sortedX[i], right: sortedX[i + 1] };
        }
      }
      return null;
    });
    if (mapped.every(Boolean)) colBoxes = mapped;
  }

  const assignCol = (x) => {
    if (colBoxes) {
      for (let i = 0; i < colBoxes.length; i++) {
        if (x >= colBoxes[i].left - 2 && x < colBoxes[i].right - 1) return i;
      }
    }
    for (let i = colAnchors.length - 1; i >= 0; i--) {
      if (x >= colAnchors[i].x - 10) return i;
    }
    return 0;
  };

  // Agrupar fragmentos na mesma linha visual (mesma coluna e |dy| <= 3.5)
  const colLines = Array.from({ length: 7 }, () => []);
  for (const it of bodyItems) {
    const c = assignCol(it.x);
    const list = colLines[c];
    const sameLine = list.find((l) => Math.abs(l.y - it.y) <= 3.5);
    if (sameLine) {
      sameLine.parts.push(it);
    } else {
      list.push({ col: c, y: it.y, parts: [it] });
    }
  }
  const mergedLines = [];
  for (let c = 0; c < 7; c++) {
    for (const l of colLines[c]) {
      l.parts.sort((a, b) => a.x - b.x);
      mergedLines.push({
        col: c,
        y: l.y,
        text: l.parts.map((p) => p.str).join(" ").trim()
      });
    }
  }

  // 3) Agrupar linhas nas semanas (rows) — PRIORIDADE ABSOLUTA às bordas horizontais reais do PDF
  let weekCells; // array of [col0Lines, ..., col6Lines]
  const usableRowBounds = Array.isArray(rowBoundsY)
    ? dedupeSortedCoords(
        rowBoundsY.filter((y) => y <= headerY - 1 && y >= footerY + 2),
        10,
        true
      )
    : [];

  if (usableRowBounds.length >= 2) {
    weekCells = [];
    for (let r = 0; r < usableRowBounds.length - 1; r++) {
      const yTop = usableRowBounds[r];
      const yBot = usableRowBounds[r + 1];
      const rowCols = Array.from({ length: 7 }, () => []);
      for (const l of mergedLines) {
        // Limite exclusivo na borda inferior para nunca duplicar linha entre semanas adjacentes
        if (l.y < yTop + 1 && l.y >= yBot - 1) {
          rowCols[l.col].push(l);
        }
      }
      if (rowCols.some((arr) => arr.length > 0)) {
        rowCols.forEach((arr) => arr.sort((a, b) => b.y - a.y));
        weekCells.push(rowCols);
      }
    }
  } else {
    // Fallback geométrico sem linhas vetoriais: detecta faixas [topY, botY] a partir de colunas multilinha
    // (ex.: Terça/Quinta com "2k aquec"), evitando que células centralizadas verticalmente ("6k leve", "longo")
    // criem falsas quebras de semana.
    const totalDaysSpan = Math.round((Date.parse(`${endISO}T12:00:00Z`) - Date.parse(`${startISO}T12:00:00Z`)) / 86400000) + 1;
    const firstColIdx = isoToMonIdx(startISO);
    const expectedWeeks = Math.max(1, Math.ceil((firstColIdx + totalDaysSpan) / 7));

    const steps = [];
    for (let c = 0; c < 7; c++) {
      const ys = mergedLines.filter((l) => l.col === c).map((l) => l.y).sort((a, b) => b - a);
      for (let i = 1; i < ys.length; i++) {
        const d = ys[i - 1] - ys[i];
        if (d > 4 && d < 24) steps.push(d);
      }
    }
    steps.sort((a, b) => a - b);
    const lineStep = steps.length > 0 ? steps[Math.floor(steps.length / 2)] : 14.65;

    // Agrupa blocos contínuos em cada coluna (sem partir linhas separadas por ~1 lineStep)
    const anchorTops = [];
    for (let c = 0; c < 7; c++) {
      const colItems = mergedLines.filter((l) => l.col === c).sort((a, b) => b.y - a.y);
      let blockStart = null;
      let blockCount = 0;
      for (let i = 0; i < colItems.length; i++) {
        const cur = colItems[i];
        const prev = i > 0 ? colItems[i - 1] : null;
        const gap = prev ? prev.y - cur.y : Infinity;
        const startsNewWorkout = /^(?:2k\s*aquec|\d+(?:[.,]\d+)?k\s*aquec)/i.test(stripAccents(cur.text));
        if (!prev || gap > lineStep * 1.45 || startsNewWorkout) {
          if (blockStart !== null && blockCount >= 2) anchorTops.push(blockStart);
          blockStart = cur.y;
          blockCount = 1;
        } else {
          blockCount++;
        }
      }
      if (blockStart !== null && blockCount >= 2) anchorTops.push(blockStart);
    }

    // Consolida topos de semana a partir dos blocos multilinha (sem incluir itens centralizados de 1 linha)
    anchorTops.sort((a, b) => b - a);
    const rowTops = [];
    for (const y of anchorTops) {
      const existing = rowTops.find((t) => Math.abs(t.y - y) <= 8);
      if (existing) {
        existing.count++;
        existing.y = (existing.y * (existing.count - 1) + y) / existing.count;
      } else {
        rowTops.push({ y, count: 1 });
      }
    }
    const strongTops = rowTops
      .sort((a, b) => b.y - a.y)
      .slice(0, expectedWeeks)
      .map((t) => t.y);

    // Se ainda não achou topos (ex.: planilha só com blocos de 1 linha), divide igualmente o span vertical
    if (strongTops.length === 0) {
      const maxY = Math.max(...mergedLines.map((l) => l.y));
      const minY = Math.min(...mergedLines.map((l) => l.y));
      if (maxY - minY < 12) {
        strongTops.push(maxY);
      } else {
        const band = (maxY - minY) / Math.max(1, expectedWeeks - 1);
        for (let r = 0; r < expectedWeeks; r++) strongTops.push(maxY - r * band);
      }
    }

    weekCells = Array.from({ length: strongTops.length }, () => Array.from({ length: 7 }, () => []));
    for (const l of mergedLines) {
      // Cada faixa vai de strongTops[r] + 6 até strongTops[r + 1] + 6 (exclusivo)
      let rowIdx = 0;
      for (let r = 0; r < strongTops.length; r++) {
        if (l.y <= strongTops[r] + 6) rowIdx = r;
      }
      weekCells[rowIdx][l.col].push(l);
    }
    for (const rowCols of weekCells) {
      rowCols.forEach((arr) => arr.sort((a, b) => b.y - a.y));
    }
  }

  // 4) Mapear (semana, coluna) -> data exata YYYY-MM-DD alinhada a Início:DD/MM
  const startMonIdx = isoToMonIdx(startISO);
  const week0MondayISO = addDaysISO(startISO, -startMonIdx);

  const workouts = [];
  for (let w = 0; w < weekCells.length; w++) {
    for (let c = 0; c < 7; c++) {
      const lines = weekCells[w][c];
      if (!lines || lines.length === 0) continue;
      const dateISO = addDaysISO(week0MondayISO, w * 7 + c);
      if (dateISO < startISO || dateISO > endISO) continue;
      const rawCellText = lines.map((l) => l.text).join("\n");
      const parsed = parseCellWorkout(rawCellText);
      if (!parsed) continue;
      workouts.push({
        weekIndex: w + 1,
        colIndex: c,
        dayShort: WEEKDAY_HEADERS[c].label,
        dateISO,
        dateBR: formatDM(dateISO),
        startTime: c === 6 ? "07:00:00" : "06:30:00",
        ...parsed
      });
    }
  }

  workouts.sort((a, b) => a.dateISO.localeCompare(b.dateISO));

  return {
    ok: true,
    meta: {
      monthName: monthNameRaw || "",
      year,
      startISO,
      endISO,
      startBR: formatDM(startISO),
      endBR: formatDM(endISO),
      weeksDetected: weekCells.length,
      workoutsCount: workouts.length,
      pendingConfirmations: workouts.filter((w) => w.needsConfirmation).length
    },
    workouts
  };
}
