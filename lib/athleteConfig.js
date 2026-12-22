// Fonte única de verdade (SSOT) do atleta Victor Rafael para todo o ecossistema BUD Run.
// Qualquer parâmetro de perfil, metas, zonas, tênis, nutrição, musculação ou saúde deve ser lido daqui.

export const ATHLETE_CONFIG = {
  configUpdatedAt: "2026-12-13",
  updatedLabel: "13/12/2026",
  timezone: "America/Sao_Paulo",

  profile: {
    name: "Victor Rafael",
    athleteId: "i779517",
    weightKg: 75,
    heightM: 1.69,
    bodyFatPct: 17,
    restingHrProfileBpm: 54,
    lthrBpm: 177,
    maxHrBpm: 195,
    thresholdPaceSecPerKm: 336, // 5'36"/km (2.97619 m/s), derivado dos PRs atuais de 10 km (55:29) e 15 km (1:25:24)
    treadmillIncline: "0,5% a 1,0%",
    jointFocus: ["Patela (condromalácia)", "Tíbia (canelite)"],
    estimatedTdeeWeeklyAvgKcal: 2720,
    tdeeFormulaNote: "TMB Mifflin-St Jeor (~1.680 kcal) + NEAT (~450 kcal) + gasto médio diário amortizado de 5x musculação + ~32 km/sem de corrida (~590 kcal/dia) ≈ 2.720 kcal/dia."
  },

  personalRecords: [
    {
      dist: "Melhor 1 km",
      distanceKm: 1,
      primary: { type: "Rua (GPS)", time: "4'39\"", pace: "4'39\" /km", paceSecPerKm: 279, timeSec: 279, date: "08/11/2026", source: "Intervals.icu (Trecho Ubatuba 9,74 km)" },
      secondary: { type: "Esteira", time: "4'51\"", pace: "4'51\" /km", paceSecPerKm: 291, timeSec: 291, date: "26/11/2026", source: "Intervals.icu (Trecho Pirâmide 7,10 km)", hasData: true }
    },
    {
      dist: "Melhor 3 km",
      distanceKm: 3,
      primary: { type: "Esteira", time: "14:30", pace: "4'49\" /km", paceSecPerKm: 289, timeSec: 870, date: "24/11/2026", source: "Intervals.icu (Teste 3k — 3,01 km)" },
      secondary: { type: "Rua (GPS)", time: "14:54", pace: "4'58\" /km", paceSecPerKm: 298, timeSec: 894, date: "08/11/2026", source: "Intervals.icu (Trecho Ubatuba 9,74 km)", hasData: true }
    },
    {
      dist: "Melhor 5 km",
      distanceKm: 5,
      primary: { type: "Rua (GPS)", time: "25:20", pace: "5'04\" /km", paceSecPerKm: 304, timeSec: 1520, date: "08/11/2026", source: "Intervals.icu (Trecho Ubatuba 9,74 km)" },
      secondary: { type: "Esteira", time: "25:42", pace: "5'08\" /km", paceSecPerKm: 308, timeSec: 1542, date: "26/11/2026", source: "Intervals.icu (Trecho Pirâmide 7,10 km)", hasData: true }
    },
    {
      dist: "Melhor 10 km",
      distanceKm: 10,
      primary: { type: "Rua (GPS)", time: "56:27", pace: "5'39\" /km", paceSecPerKm: 339, timeSec: 3387, date: "21/11/2026", source: "Intervals.icu (Trecho Longão 17,01 km)" },
      secondary: { type: "Esteira", time: "1:03:51", pace: "6'23\" /km", paceSecPerKm: 383, timeSec: 3831, date: "28/11/2026", source: "Intervals.icu (Trecho Longão 12,00 km)", hasData: true }
    },
    {
      dist: "Melhor 15 km",
      distanceKm: 15,
      primary: { type: "Rua (GPS)", time: "1:25:24", pace: "5'42\" /km", paceSecPerKm: 342, timeSec: 5124, date: "21/11/2026", source: "Intervals.icu (Trecho Longão 17,01 km)" },
      secondary: { type: "Esteira", time: "Sem registro", pace: "-", paceSecPerKm: null, timeSec: null, date: "-", source: "Máx. na esteira: 12,00 km (28/11/2026)", hasData: false }
    },
    {
      dist: "Meia Maratona",
      distanceKm: 21.0975,
      isTarget: true,
      title: "Prova-Alvo",
      targetMeta: "Meta: Sub 2h00",
      targetPace: "Ritmo: (< 5'41\")",
      date: "04/04/2027 • SP",
      note: "Sem meia ou maratona registrada (máx. 17,01 km)"
    }
  ],

  targetRaces: [
    {
      dateISO: "2026-12-31",
      dateBR: "31/12/2026",
      name: "Prova 10 km",
      distanceKm: 10,
      targetTimeSec: 3180,
      targetPaceSecPerKm: 318,
      goal: "Meta: Sub 53min (< 5'18\"/km)",
      badge: "Meta 10K",
      shoe: "Corre Grafeno 3",
      surface: "Asfalto",
      source: "Confirmado pelo atleta"
    },
    {
      dateISO: "2027-04-04",
      dateBR: "04/04/2027",
      name: "Meia Maratona de SP (21,1 km)",
      distanceKm: 21.0975,
      targetTimeSec: 7200,
      targetPaceSecPerKm: 341,
      goal: "Meta: Sub 2h00 (< 5'41\"/km)",
      badge: "Prova-Alvo A",
      shoe: "Megablast",
      surface: "Asfalto",
      isPrimaryGoal: true,
      source: "Confirmado pelo atleta"
    },
    {
      dateISO: "2027-04-24",
      dateBR: "24/04/2027",
      name: "Desafio 28 Praias (28 km)",
      distanceKm: 28,
      targetTimeSec: null,
      targetPaceSecPerKm: null,
      goal: "Completar forte e íntegro (Trail)",
      badge: "Trail 28K",
      shoe: "Trabuco 14",
      surface: "Trail",
      source: "Confirmado pelo atleta"
    }
  ],

  trainingZones: [
    { zone: "Z1", name: "Regenerativo", paceRange: "6'25\"–7'00\" /km", minPaceSec: 385, maxPaceSec: 420, hrRange: "< 140 bpm", minHr: 0, maxHr: 139, bucket: "low", purpose: "Soltar as pernas e recuperar segunda-feira" },
    { zone: "Z2", name: "Aeróbico / Longão", paceRange: "5'50\"–6'25\" /km", minPaceSec: 350, maxPaceSec: 384, hrRange: "140–149 bpm", minHr: 140, maxHr: 149, bucket: "low", purpose: "Base cardiovascular, resistência capilar e longões" },
    { zone: "Z3", name: "Ritmo / Meia (~5'41\")", paceRange: "5'36\"–5'50\" /km", minPaceSec: 336, maxPaceSec: 349, hrRange: "150–162 bpm", minHr: 150, maxHr: 162, bucket: "moderate", purpose: "Sustentação específica de Meia Maratona" },
    { zone: "Z4", name: "Limiar / Meta 10K", paceRange: "5'18\"–5'36\" /km", minPaceSec: 318, maxPaceSec: 335, hrRange: "163–176 bpm", minHr: 163, maxHr: 176, bucket: "high", purpose: "Progressivos fortes e ritmo alvo de 10 km" },
    { zone: "Z5", name: "VO2máx / Tiros", paceRange: "4'40\"–5'17\" /km", minPaceSec: 280, maxPaceSec: 317, hrRange: "177–195 bpm", minHr: 177, maxHr: 195, bucket: "high", purpose: "Tiros curtos, rampas e economia de corrida" }
  ],

  periodization16Weeks: [
    {
      id: "fase-1",
      label: "Semanas 1–3",
      startISO: "2026-12-14",
      endISO: "2027-01-03",
      phase: "Base Específica & Prova 10K (Sub-53)",
      weeklyKmTarget: "28–37 km",
      focus: "Construir longão até 18 km (19/12), polir na semana final e buscar Sub-53 nos 10 km em 31/12."
    },
    {
      id: "fase-2",
      label: "Semanas 4–8",
      startISO: "2027-01-04",
      endISO: "2027-02-07",
      phase: "Construção Aeróbica & Proteção Articular",
      weeklyKmTarget: "32–38 km",
      focus: "Aumentar tempo em Z2 com progressão <= 10%/semana, preservando patela e tíbia com inclinação 0,5%–1% na esteira."
    },
    {
      id: "fase-3",
      label: "Semanas 9–13",
      startISO: "2027-02-08",
      endISO: "2027-03-14",
      phase: "Especificidade Meia Maratona (< 5'41\"/km)",
      weeklyKmTarget: "36–44 km",
      focus: "Blocos em ritmo-alvo de prova dentro dos longões de 18–21 km + teste de géis e hidratação."
    },
    {
      id: "fase-4",
      label: "Semanas 14–16",
      startISO: "2027-03-15",
      endISO: "2027-04-04",
      phase: "Polimento (Taper) & Meia Maratona de SP",
      weeklyKmTarget: "22–32 km",
      focus: "Reduzir volume em 30–40% mantendo estímulos curtos de ritmo para chegar leve e forte em 04/04/2027."
    },
    {
      id: "fase-5",
      label: "Pós-Meia (3 sem)",
      startISO: "2027-04-05",
      endISO: "2027-04-24",
      phase: "Recuperação + Transição Trail (28 Praias)",
      weeklyKmTarget: "22–30 km",
      focus: "Semana 1 regenerativa após a Meia, depois estímulos de subida/trilha com Trabuco 14 rumo a 24/04/2027."
    }
  ],

  shoeSnapshotDateISO: "2026-12-13",
  shoes: [
    { id: "79900", name: "Superblast 2", rule: "Longões acima de 12 km e qualquer treino", initialKm: 107.6, warnKm: 560, maxKm: 700, missingFromPrint: false },
    { id: "79901", name: "Megablast", rule: "SOMENTE provas de asfalto acima de 10 km", initialKm: 0, warnKm: 450, maxKm: 600, missingFromPrint: false },
    { id: "80283", name: "Trabuco 14", rule: "Provas e treinos de Trail (ex.: Desafio 28 Praias)", initialKm: 13.9, warnKm: 480, maxKm: 600, missingFromPrint: false },
    { id: "79902", name: "Nimbus 28", rule: "Regenerativos de segunda-feira e qualquer treino", initialKm: 84.1, warnKm: 520, maxKm: 650, missingFromPrint: false },
    { id: "79903", name: "Corre Grafeno 3", rule: "Provas até 10 km e qualquer treino", initialKm: 100.4, warnKm: 400, maxKm: 500, missingFromPrint: false },
    { id: "79904", name: "Novablast 5 Verde", rule: "Longões até 12 km e qualquer treino", initialKm: 224.1, warnKm: 480, maxKm: 600, missingFromPrint: false },
    { id: "79905", name: "Novablast 5 Preto", rule: "Qualquer treino da semana (não usar em longões)", initialKm: 105.5, warnKm: 480, maxKm: 600, missingFromPrint: false }
  ],

  nutrition: {
    updatedAt: "2026-12-20",
    creatineDailyG: 6,
    creatineRule: "6 g/dia em dose única no café da manhã.",
    fixedProteinsNote: "Proteínas fixas: 140g peito de frango no almoço e 120g coxão mole no jantar.",
    lockedPremises: {
      cuscuzDryG: 50,
      fixedCoffeesRule: "Café da manhã e café da tarde mantêm quantidades-base imutáveis.",
      magicToastRule: "Somente quando precisar de mais energia/carboidrato para os treinos de musculação e corrida — não é item diário fixo.",
      bananinhaRule: "Sempre e somente intra-treino (10–15 min antes da esteira ou opcional em longão < 14 km).",
      dulceOrJamG: 15,
      lunchRiceCookedG: 210,
      dinnerLightCarbCookedRangeG: "120–150 g",
      longRunCarbScalingRule: "Sexta (jantar carb-loading: 80–140g macarrão cru c/ atum ou 2–6 esfihas) e Sábado (intra-treino 23–81g C + almoço pós-longão) escalam proporcionalmente à distância do longão de sábado, até os tetos de 3.000 kcal / 410g C (Sex) e 2.855 kcal / 385g C (Sáb), mantendo soma das refeições = cabeçalho."
    },
    dayTemplates: {
      double: { proteinG: 160, carbsG: 300, fatG: 65, kcal: 2425, waterL: "3,5 L" },
      wednesday: { proteinG: 160, carbsG: 210, fatG: 65, kcal: 2065, waterL: "3,2 L" },
      friday: { proteinG: 160, carbsG: 410, fatG: 80, kcal: 3000, waterL: "3,5 L" },
      saturday: { proteinG: 160, carbsG: 385, fatG: 75, kcal: 2855, waterL: "3,5 L + 500–650 ml/h" },
      sunday: { proteinG: 160, carbsG: 175, fatG: 65, kcal: 1925, waterL: "3,2 L" },
      sunday_ceiling: { proteinG: 160, carbsG: 235, fatG: 75, kcal: 2255, waterL: "3,2 L" },
      race_eve: { proteinG: 160, carbsG: 350, fatG: 65, kcal: 2625, waterL: "3,5 L" },
      race_day: { proteinG: 160, carbsG: 340, fatG: 70, kcal: 2630, waterL: "3,5 L" }
    }
  },

  gym: {
    updatedAt: "2026-12-13",
    plannedSessionsPerWeek: 5,
    abdomenRule: "Abdômen fixo na Segunda (Série A) e completo na Quarta (Série C). Na Sexta (Série B), só entra se não houver Longão no sábado.",
    workouts: {
      A: {
        title: "Série A (Peito, Tríceps e Abdômen) — Segunda e Quinta",
        days: ["Seg", "Qui"],
        note: "Dica: na quinta-feira (antes da esteira), deixe 1–2 reps na reserva no Strip Set / Declinado para preservar energia na corrida.",
        exercises: [
          { name: "Supino Inclinado", target: "3 x 6~8", sets: 3, group: "Peito" },
          { name: "Supino Reto Máquina", target: "3 x 8~10 (Strip set na última)", sets: 3, group: "Peito" },
          { name: "Supino Declinado + Crucifixo", target: "3 x 10~12 + Falha", sets: 3, group: "Peito" },
          { name: "Voador Máquina", target: "2 x 10~12 (3\" pico de contração)", sets: 2, group: "Peito" },
          { name: "Tríceps Coice", target: "3 x 8", sets: 3, group: "Tríceps" },
          { name: "Tríceps Lateral Polia Unilateral", target: "3 x 8", sets: 3, group: "Tríceps" },
          { name: "Tríceps Paralelo", target: "3 x Max", sets: 3, group: "Tríceps" },
          { name: "Abdominal Polia Alta em Pé", target: "3 x 20", sets: 3, group: "Abdômen" }
        ]
      },
      B: {
        title: "Série B (Costas e Bíceps) — Terça e Sexta",
        days: ["Ter", "Sex"],
        note: "",
        exercises: [
          { name: "Puxador Frente Supinada", target: "3 x 8~10 (Cadência 3\"~5\" fase excêntrica)", sets: 3, group: "Costas" },
          { name: "Remada Polia", target: "3 x 8~10", sets: 3, group: "Costas" },
          { name: "Puxador Delta", target: "3 x 8~10", sets: 3, group: "Costas" },
          { name: "Remada no Banco Inclinado (H)", target: "3 x 10~15", sets: 3, group: "Costas" },
          { name: "Voador Inverso", target: "3 x 10~15 (3\"~5\" Pico de contração)", sets: 3, group: "Costas" },
          { name: "Rosca Agachado Polia (V)", target: "3 x 8", sets: 3, group: "Bíceps" },
          { name: "Rosca no Banco Inclinado", target: "3 x 10~15", sets: 3, group: "Bíceps" },
          { name: "Rosca Corda Polia", target: "2 x Max (Strip Set)", sets: 2, group: "Bíceps" }
        ],
        conditionalBlock: {
          title: "⚠️ Abdômen — Somente na Sexta quando NÃO tiver Longão no sábado",
          exercises: [
            { name: "Abdominal Elevação Pernas Barra Fixa", target: "4 x 10", sets: 4, group: "Abdômen" },
            { name: "Abdominal Prancha", target: "3 x 1'30\" (Descanso 1'30\")", sets: 3, group: "Abdômen" }
          ]
        }
      },
      C: {
        title: "Série C (Perna, Ombro e Abdômen) — Quarta-feira (Sem Corrida)",
        days: ["Qua"],
        note: "Ajuste articular: descida controlada de 3\" no Leg 45 e Afundo Smith + Panturrilha 2x+2x para proteger patela (condromalácia) e tíbia (canelite). Abdômen completo na Quarta.",
        exercises: [
          { name: "Leg 45", target: "3 x 10 (Descida controlada 3\")", sets: 3, group: "Quadríceps" },
          { name: "Afundo Smith", target: "3 x 10 (Descida controlada 3\")", sets: 3, group: "Quadríceps" },
          { name: "Extensora Unilateral", target: "3 x 10", sets: 3, group: "Quadríceps" },
          { name: "Flexora", target: "3 x 10", sets: 3, group: "Posterior" },
          { name: "Glúteo na Polia / Elevação Pélvica", target: "3 x 8", sets: 3, group: "Glúteo" },
          { name: "Panturrilha Smith", target: "2 x 10~15 (3\"~5\" pico)", sets: 2, group: "Panturrilha" },
          { name: "Panturrilha Sentada", target: "2 x 10~15 (3\"~5\" pico)", sets: 2, group: "Panturrilha" },
          { name: "Remada Alta", target: "3 x 6/7/8/Max (Cluster 5\"~10\")", sets: 3, group: "Ombros" },
          { name: "Elevação Lateral Banco", target: "4 x 10~15 (3\"~5\" pico)", sets: 4, group: "Ombros" },
          { name: "Elevação Frontal Polia Corda", target: "3 x 10~15 (Cadência 3\"~5\")", sets: 3, group: "Ombros" },
          { name: "Encolhimento Máquina", target: "2 x Max (Strip Set)", sets: 2, group: "Ombros" },
          { name: "Abdominal Elevação Pernas Barra Fixa", target: "4 x 10", sets: 4, group: "Abdômen" },
          { name: "Abdominal Prancha", target: "3 x 1'30\" (Descanso 1'30\")", sets: 3, group: "Abdômen" }
        ]
      }
    }
  },

  supplements: [
    { product: "Creatina Monohidratada", dose: "6 g", frequency: "Dose única no café (07h15; Sáb 06h15; Dom 08h30)", reason: "Força muscular e suporte cognitivo" },
    { product: "Vitamina D3 + K2 (MK7)", dose: "5.000 UI D3 + K2", frequency: "1x/dia no almoço (12h00; Dom 12h30)", reason: "Saúde óssea (tíbia) e imunidade" },
    { product: "Ômega-3 (EPA/DHA)", dose: "Conforme rótulo", frequency: "1x/dia no almoço (12h00; Dom 12h30)", reason: "Modulação inflamatória articular e cardiovascular" },
    { product: "UC-II (Colágeno Tipo II)", dose: "40 mg", frequency: "1x/dia no café (07h15; Sáb 06h15; Dom 08h30)", reason: "Suporte articular de cartilagem patelar" },
    { product: "Betaína HCl + Pepsina", dose: "Conforme rótulo", frequency: "Almoço (12h00; Dom 12h30)", reason: "Conforto digestivo proteico" },
    { product: "Whey Protein Isolado/Conc.", dose: "30 g", frequency: "Jantar / Sobremesa", reason: "Fechar meta diária de 160 g de proteína" },
    { product: "Évora PW (Pré-Treino)", dose: "1 dose (~200 mg caf.)", frequency: "Seg/Ter/Qua/Qui (17h00)", reason: "Foco na musculação pré-esteira" },
    { product: "Pó de Beterraba", dose: "5–10 g", frequency: "Sábado pré-longão (06h15) / Provas (90 min antes)", reason: "Óxido nítrico 90 min antes" }
  ],

  december2026Fallback: [
    { name: "Rodagem 6k Leve", start_date_local: "2026-11-30T06:30:00", type: "Run", distance: 6000, moving_time: 2160, description: "Rodagem\n- Rodagem 6km" },
    { name: "2k Aquec + 4k Leve", start_date_local: "2026-12-01T06:30:00", type: "Run", distance: 6000, moving_time: 2160, description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nRodagem\n- Rodagem 4km" },
    { name: "100m/100m (20 voltas)", start_date_local: "2026-12-03T06:30:00", type: "Run", distance: 6000, moving_time: 2160, description: "Warmup\n- Aquecimento 2km\n\n20x\n- Forte 100mtr\n- Trote leve 100mtr" },
    { name: "Prova 7km", start_date_local: "2026-12-06T07:00:00", type: "Run", distance: 7000, moving_time: 2340, description: "Prova\n- Prova 7km" },
    { name: "Rodagem 6k Leve", start_date_local: "2026-12-07T06:30:00", type: "Run", distance: 6000, moving_time: 2160, description: "Rodagem\n- Rodagem 6km" },
    { name: "2k Aquec + 4k Progressivo", start_date_local: "2026-12-08T06:30:00", type: "Run", distance: 6000, moving_time: 2100, description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nProgressivo\n- Progressivo 4km" },
    { name: "2k Aquec + 15' Rampa 200m + 3k Leve", start_date_local: "2026-12-10T06:30:00", type: "Run", distance: 5000, moving_time: 2700, description: "Obs: Fazer educativos de rampa e tiros de 200m em rampa durante 15'.\n\nWarmup\n- Aquecimento 2km\n\nRampa\n- Rampa 200m 15m\n\nRodagem\n- Rodagem 3km" },
    { name: "Longão 15km", start_date_local: "2026-12-12T06:30:00", type: "Run", distance: 15000, moving_time: 5400, description: "Longão\n- Longão 15km" },
    { name: "Rodagem 6k Leve", start_date_local: "2026-12-14T06:30:00", type: "Run", distance: 6000, moving_time: 2160, description: "Rodagem\n- Rodagem 6km" },
    { name: "2k Aquec + 5k Leve", start_date_local: "2026-12-15T06:30:00", type: "Run", distance: 7000, moving_time: 2520, description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nRodagem\n- Rodagem 5km" },
    { name: "2k Aquec + 20' Rampa 200m + 2x2k (rec 3')", start_date_local: "2026-12-17T06:30:00", type: "Run", distance: 6000, moving_time: 3300, description: "Obs: Fazer educativos de rampa e tiros de 200m em rampa durante 20'.\n\nWarmup\n- Aquecimento 2km\n\nRampa\n- Rampa 200m 20m\n\n2x\n- Tiro 2km\n- Recuperação 3m" },
    { name: "Longão 18km", start_date_local: "2026-12-19T06:30:00", type: "Run", distance: 18000, moving_time: 6480, description: "Longão\n- Longão 18km" },
    { name: "Rodagem 6k Leve", start_date_local: "2026-12-21T06:30:00", type: "Run", distance: 6000, moving_time: 2160, description: "Rodagem\n- Rodagem 6km" },
    { name: "2k Aquec + 5k Progressivo", start_date_local: "2026-12-22T06:30:00", type: "Run", distance: 7000, moving_time: 2460, description: "Obs: Fazer educativos após o aquecimento.\n\nWarmup\n- Aquecimento 2km\n\nProgressivo\n- Progressivo 5km" },
    { name: "2k Aquec + 15' Rampa 200m + 3k Leve", start_date_local: "2026-12-24T06:30:00", type: "Run", distance: 7000, moving_time: 2700, description: "Obs: Fazer educativos de rampa e tiros de 200m em rampa durante 15'.\n\nWarmup\n- Aquecimento 2km\n\nRampa\n- Rampa 200m 15m\n\nRodagem\n- Rodagem 3km" },
    { name: "Longão 12km", start_date_local: "2026-12-26T06:30:00", type: "Run", distance: 12000, moving_time: 4320, description: "Longão\n- Longão 12km" },
    { name: "Rodagem 4k Leve", start_date_local: "2026-12-28T06:30:00", type: "Run", distance: 4000, moving_time: 1440, description: "Rodagem\n- Rodagem 4km" },
    { name: "100m/100m (16 voltas)", start_date_local: "2026-12-29T06:30:00", type: "Run", distance: 5200, moving_time: 1920, description: "Warmup\n- Aquecimento 2km\n\n16x\n- Forte 100mtr\n- Trote leve 100mtr" },
    { name: "Prova 10km", start_date_local: "2026-12-31T07:00:00", type: "Run", distance: 10000, moving_time: 3300, description: "Prova\n- Prova 10km" }
  ]
};
