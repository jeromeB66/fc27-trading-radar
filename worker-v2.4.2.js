/**

 * FC27 MARKET RADAR V2.6.0

 * Version de test avec détection des anomalies de prix.

 * Les relevés bruts restent conservés dans la base D1.

 */

const VERSION = "3.0.3";

const PLATFORM = "PS5";

function num(value, fallback = null) {

  if (value === null || value === undefined || value === "") return fallback;

  const n = Number(value);

  return Number.isFinite(n) ? n : fallback;

}

function clamp(value, min, max) {

  return Math.min(max, Math.max(min, value));

}

function round(value, digits = 2) {

  return Number(Number(value || 0).toFixed(digits));

}

function median(numbers) {

  const sorted = [...numbers].sort((a, b) => a - b);

  if (!sorted.length) return null;

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2

    ? sorted[middle]

    : (sorted[middle - 1] + sorted[middle]) / 2;

}


// ======================================================

// FC27 MARKET RADAR V2 - MOTEUR GLOBAL

// BLOC 1 : PROFIL HISTORIQUE ET TENDANCES TEMPORELLES

// ======================================================

function v2ValidHistory(history) {

  return (Array.isArray(history) ? history : [])

    .map(item => ({

      price: Number(item.price),

      time: Date.parse(item.captured_at)

    }))

    .filter(item =>

      Number.isFinite(item.price) &&

      item.price > 0 &&

      Number.isFinite(item.time)

    )

    .sort((a, b) => a.time - b.time);

}

function v2Median(values) {

  const sorted = values

    .filter(value => Number.isFinite(value) && value > 0)

    .sort((a, b) => a - b);

  if (!sorted.length) return null;

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2

    ? sorted[middle]

    : (sorted[middle - 1] + sorted[middle]) / 2;

}

// Détection robuste des points isolés : médiane + MAD sur les logarithmes.
function v2IsLocalPriceAnomaly(price, neighborPrices) {
  const values = neighborPrices.filter(value => Number.isFinite(value) && value > 0);
  if (!Number.isFinite(price) || price <= 0 || values.length < 4) return false;
  const medianOf = list => {
    const sorted = [...list].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const logs = values.map(value => Math.log(value));
  const center = medianOf(logs);
  const deviations = logs.map(value => Math.abs(value - center));
  const mad = medianOf(deviations);
  const robustSigma = mad * 1.4826;
  const delta = Math.abs(Math.log(price) - center);
  const ratio = Math.max(price / Math.exp(center), Math.exp(center) / price);
  return ratio >= 1.15 && (
    robustSigma < 0.000001 ? delta >= Math.log(1.15) :
    delta / robustSigma >= 3.5
  );
}

function v2Variation(current, reference) {

  if (

    !Number.isFinite(current) ||

    !Number.isFinite(reference) ||

    reference <= 0

  ) return null;

  return Number(

    (((current - reference) / reference) * 100).toFixed(2)

  );

}

function v2WindowVariation(

  history,

  now,

  hours,

  toleranceHours

) {

  const target = now - hours * 3600000;

  const maxLag = toleranceHours * 3600000;

  const reference = [...history]

    .reverse()

    .find(item => item.time <= target);

  if (!reference) return null;

  if (target - reference.time > maxLag) {

    return null;

  }

  const latest = history[history.length - 1];

  return v2Variation(latest.price, reference.price);

}

function v2PrepareHistory(history) {
  const allRows = v2ValidHistory(history);
  // Les collectes planifiées reviennent toutes les 5 heures par carte.
  // Plusieurs collectes manuelles rapprochées ne doivent pas gonfler artificiellement
  // le nombre d'observations nécessaires à la qualification d'une stratégie.
  const MIN_SAMPLE_GAP_MS = 3 * 60 * 60 * 1000;
  const rawRows = [];
  let windowStart = null;
  let latestInWindow = null;
  for (const row of allRows) {
    if (windowStart === null) {
      windowStart = row.time;
      latestInWindow = row;
    } else if (row.time - windowStart < MIN_SAMPLE_GAP_MS) {
      latestInWindow = row;
    } else {
      rawRows.push(latestInWindow);
      windowStart = row.time;
      latestInWindow = row;
    }
  }
  if (latestInWindow) rawRows.push(latestInWindow);

  const anomalyIndexes = new Set();
  for (let i = 2; i < rawRows.length - 2; i++) {
    const neighbors = [
      rawRows[i - 2].price, rawRows[i - 1].price,
      rawRows[i + 1].price, rawRows[i + 2].price
    ];
    if (v2IsLocalPriceAnomaly(rawRows[i].price, neighbors)) anomalyIndexes.add(i);
  }

  let cleanRows = rawRows.filter((item, index) => !anomalyIndexes.has(index));
  const latest = rawRows[rawRows.length - 1] || null;
  let latestIsAnomaly = false;
  if (latest && cleanRows.length >= 4) {
    const previousRows = cleanRows.filter(item => item.time < latest.time).slice(-4);
    latestIsAnomaly = v2IsLocalPriceAnomaly(latest.price, previousRows.map(item => item.price));
  }
  if (latestIsAnomaly) cleanRows = cleanRows.filter(item => item.time < latest.time);

  return {
    rows: cleanRows,
    latest,
    latestIsAnomaly,
    anomalyCount: anomalyIndexes.size + (latestIsAnomaly ? 1 : 0),
    rawObservations: allRows.length,
    distinctObservations: rawRows.length
  };
}

function v2BuildMarketProfile(history, now = Date.now()) {

  const prepared = v2PrepareHistory(history);
  const rows = prepared.rows;
  const rawLatest = prepared.latest;

  if (!rows.length) {

    return {

      observations: 0,

      distinctObservations: 0,

      usedObservations: 0,

      anomalyCount: 0,

      latestIsAnomaly: false,

      currentPrice: null,

      recentMedian: null,

      weeklyMedian: null,

      variation6h: null,

      variation24h: null,

      variation72h: null,

      variation7d: null,

      volatility: null,

      lastUpdate: null,

      ageMinutes: null,

      freshness: "unknown",

      historyStatus: "insufficient"

    };

  }

  // En cas de dernier relevé aberrant, les calculs de prix et de fraîcheur
  // s'appuient sur le dernier point propre, jamais sur la valeur suspecte.
  const latest = rows[rows.length - 1];

  const last24h = rows.filter(

    item => item.time >= now - 24 * 3600000

  );

  const last7d = rows.filter(

    item => item.time >= now - 7 * 24 * 3600000

  );

  const recentMedian = v2Median(

    last24h.slice(-6).map(item => item.price)

  );

  const weeklyMedian = v2Median(

    last7d.map(item => item.price)

  );

  const returns = [];

  for (let i = 1; i < last24h.length; i++) {

    const previous = last24h[i - 1].price;

    const current = last24h[i].price;

    if (previous > 0) {

      returns.push(

        ((current - previous) / previous) * 100

      );

    }

  }

  const volatility = returns.length

    ? Math.sqrt(

        returns.reduce((sum, value) => sum + value * value, 0)

        / returns.length

      )

    : null;

  const ageMinutes = Math.max(

    0,

    Math.round((now - latest.time) / 60000)

  );

  // Rotation sur 5 lots : une carte revient environ toutes les 5 heures.
  const freshness =

    ageMinutes <= 330 ? "fresh" :

    ageMinutes <= 390 ? "aging" :

    "stale";

  const historyStatus =

    rows.length < 6 ? "insufficient" :

    rows.length < 24 ? "provisional" :

    "usable";

  return {

    observations: prepared.rawObservations,

    distinctObservations: prepared.distinctObservations,

    usedObservations: rows.length,

    anomalyCount: prepared.anomalyCount,

    latestIsAnomaly: prepared.latestIsAnomaly,

    currentPrice: Math.round(latest.price),

    recentMedian: recentMedian === null

      ? null

      : Math.round(recentMedian),

    weeklyMedian: weeklyMedian === null

      ? null

      : Math.round(weeklyMedian),

    variation6h: v2WindowVariation(

      rows, now, 6, 2

    ),

    variation24h: v2WindowVariation(

      rows, now, 24, 3

    ),

    variation72h: v2WindowVariation(

      rows, now, 72, 6

    ),

    variation7d: v2WindowVariation(

      rows, now, 168, 12

    ),

    volatility: volatility === null

      ? null

      : Number(volatility.toFixed(2)),

    lastUpdate: new Date(latest.time).toISOString(),

    ageMinutes,

    freshness,

    historyStatus

  };

}


// ======================================================

// FC27 MARKET RADAR V2

// BLOC 2 : MOTEUR DES STRATEGIES

// ======================================================

const V2_STRATEGIES = {

  easy_lazy: {

    label: "Easy Lazy",

    description: "Recherche de décotes et de retours vers le prix de référence",

    minHistory: 24,

    maxVolatility: 4.5,

    minDiscount: 3

  },

  millionaire: {

    label: "Millionnaire",

    description: "Recherche de mouvements de prix exploitables",

    minHistory: 12,

    maxVolatility: 8,

    minDiscount: 1

  },

  avion: {

    label: "Avion",

    description: "Recherche de variations rapides avec potentiel de rebond",

    minHistory: 8,

    maxVolatility: 15,

    minDiscount: 0

  },

  icons: {

    label: "Icons",

    description: "Analyse dédiée aux cartes Icon",

    minHistory: 12,

    maxVolatility: 10,

    minDiscount: 1

  },

  specials: {

    label: "Cartes spéciales",

    description: "Analyse des cartes promotionnelles",

    minHistory: 8,

    maxVolatility: 15,

    minDiscount: 0

  },

  gold: {

    label: "Gold",

    description: "Analyse dédiée aux cartes Gold",

    minHistory: 12,

    maxVolatility: 8,

    minDiscount: 1

  }

};

function v2GetCardCategory(card) {

  const text = [

    card?.rarityName,

    card?.group,

    card?.category,

    card?.type

  ]

    .filter(Boolean)

    .join(" ")

    .toLowerCase();

  if (

    text.includes("icon") ||

    text.includes("icône")

  ) return "icons";

  if (

    text.includes("special") ||

    text.includes("winter") ||

    text.includes("thunderstruck") ||

    text.includes("promo") ||

    text.includes("totw") ||

    text.includes("team of the week")

  ) return "specials";

  if (text.includes("gold")) return "gold";

  return "other";

}

function v2EvaluateStrategy(card, profile) {

  const category = v2GetCardCategory(card);

  const results = [];

  for (const [key, strategy] of Object.entries(V2_STRATEGIES)) {

    // Le seuil porte sur les observations réellement conservées après
    // nettoyage des anomalies, pas sur le nombre brut de relevés.
    const observations = profile?.usedObservations || 0;

    const volatility = profile?.volatility;

    const current = profile?.currentPrice;

    if (profile?.latestIsAnomaly) continue;

    const variation6h = profile?.variation6h;
    const variation24h = profile?.variation24h;

    // Avoid promoting cards in an uncontrolled short-term sell-off.
    if (
      (Number.isFinite(variation6h) && variation6h <= -25) ||
      (Number.isFinite(variation24h) && variation24h <= -30)
    ) continue;

    const reference = profile?.recentMedian;

    if (

      observations < strategy.minHistory ||

      current === null ||

      reference === null ||

      !Number.isFinite(current) ||

      !Number.isFinite(reference) ||

      reference <= 0

    ) continue;

    if (

      volatility !== null &&

      Number.isFinite(volatility) &&

      volatility > strategy.maxVolatility

    ) continue;

    // Easy Lazy est une tactique réservée aux cartes promotionnelles spéciales.
    // Les cartes rares standard ne doivent jamais y apparaître.
    if (key === "easy_lazy" && category !== "specials") continue;
    if (key === "gold" && category !== "gold") continue;

    if (

      key === "icons" &&

      category !== "icons"

    ) continue;

    if (

      key === "specials" &&

      category !== "specials"

    ) continue;

    const discount = ((reference - current) / reference) * 100;

    if (discount < strategy.minDiscount) continue;

    let score = 50;

    score += Math.min(25, discount * 2);

    if (variation24h !== null && variation24h > 0) {

      score += Math.min(10, variation24h);

    }

    if (Number.isFinite(variation6h) && variation6h < -5) {
      score -= Math.min(25, Math.abs(variation6h) * 0.8);
    }

    if (Number.isFinite(variation24h) && variation24h < -8) {
      score -= Math.min(25, Math.abs(variation24h) * 0.6);
    }

    if (profile.historyStatus !== "usable") score -= 15;

    if (volatility !== null && volatility < 3) {

      score += 10;

    }

    if (profile.freshness === "fresh") {

      score += 5;

    } else if (profile.freshness === "stale") {

      score -= 20;

    }

    score = Math.max(0, Math.min(100, Math.round(score)));

    results.push({

      key,

      label: strategy.label,

      score,

      discount: Number(discount.toFixed(2)),

      referencePrice: Math.round(reference),

      currentPrice: Math.round(current),

      volatility,

      variation24h,

      status:

        profile.freshness === "fresh"

          ? "to_verify"

          : "stale_data"

    });

  }

  return results.sort((a, b) => b.score - a.score);

}


// ======================================================

// FC27 MARKET RADAR V2

// BLOC 3 : CALCUL ACHAT / REVENTE / BENEFICE NET

// ======================================================

const V2_MARKET_TAX = 0.05;

function v2CalculateTrade(sellTarget, desiredProfit = 0, requiredMarginPercent = 2) {
  const sell = Number(sellTarget);
  const profitWanted = Number(desiredProfit);
  const marginWanted = Number(requiredMarginPercent);
  if (!Number.isFinite(sell) || sell <= 0 ||
      !Number.isFinite(profitWanted) || profitWanted < 0 ||
      !Number.isFinite(marginWanted) || marginWanted < 0) {
    return { valid: false, reason: "invalid_price" };
  }
  const netAfterTax = Math.floor(sell * (1 - V2_MARKET_TAX));
  const marginBuy = Math.floor(netAfterTax / (1 + marginWanted / 100));
  const profitBuy = netAfterTax - Math.ceil(profitWanted);
  const maxBuy = Math.max(0, Math.min(marginBuy, profitBuy));
  const profitAtMaxBuy = netAfterTax - maxBuy;
  return {
    valid: true,
    sellTarget: Math.floor(sell),
    taxRate: V2_MARKET_TAX,
    estimatedTax: Math.ceil(sell * V2_MARKET_TAX),
    netAfterTax,
    breakEven: netAfterTax,
    desiredProfit: profitAtMaxBuy,
    requiredMarginPercent: Number(marginWanted.toFixed(2)),
    maxBuy,
    profitAtMaxBuy,
    marginPercent: maxBuy > 0
      ? Number((profitAtMaxBuy / maxBuy * 100).toFixed(2))
      : null,
    warning: "Prix indicatif : vérifier le prix réel et les paliers du marché PS5."
  };
}

function v2BuildTradeTargets(profile, desiredProfit = 0) {
  const recentMedian = Number(profile?.recentMedian), weeklyMedian = Number(profile?.weeklyMedian);
  const currentPrice = Number(profile?.currentPrice), hasCurrentPrice = Number.isFinite(currentPrice) && currentPrice > 0;
  if (!Number.isFinite(recentMedian) || recentMedian <= 0) return { valid: false, reason: "missing_reference_price" };
  const referencePrice = Number.isFinite(weeklyMedian) && weeklyMedian > 0 ? Math.min(recentMedian, weeklyMedian) : recentMedian;
  const priceReferenceGapPercent = hasCurrentPrice
    ? Math.abs((currentPrice - referencePrice) / referencePrice) * 100
    : null;
  const priceReferenceDivergence = Number.isFinite(priceReferenceGapPercent) && priceReferenceGapPercent >= 35;
  const drop6h = Number(profile?.variation6h), drop24h = Number(profile?.variation24h), drop72h = Number(profile?.variation72h);
  const penalty6h = Number.isFinite(drop6h) ? clamp(-drop6h * 0.20, 0, 8) : 0;
  const penalty24h = Number.isFinite(drop24h) ? clamp(-drop24h * 0.35, 0, 12) : 0;
  const penalty72h = Number.isFinite(drop72h) ? clamp(-drop72h * 0.12, 0, 5) : 0;
  const trendPenalty = Math.min(22, penalty6h + penalty24h + penalty72h);
  const sellTarget = Math.max(1, Math.floor(referencePrice * (1 - trendPenalty / 100)));
  const volatility = profile?.volatility === null || profile?.volatility === undefined
    ? NaN
    : Number(profile.volatility);
  const volatilityRisk = Number.isFinite(volatility) ? clamp(volatility * 0.35, 0, 5) : 3;
  const requiredMarginPercent = 2 + volatilityRisk + clamp(trendPenalty * 0.25, 0, 5) +
    (profile?.historyStatus === "usable" ? 0 : 3);
  const trade = v2CalculateTrade(sellTarget, desiredProfit, requiredMarginPercent);
  if (!trade.valid) return trade;
  const estimatedProfitAtReference = hasCurrentPrice ? trade.netAfterTax - Math.floor(currentPrice) : null;
  const riskFlags = [];
  if (profile?.latestIsAnomaly) riskFlags.push("latest_price_anomaly");
  if (profile?.historyStatus !== "usable") riskFlags.push("history_not_usable");
  if (profile?.freshness !== "fresh") riskFlags.push("price_not_fresh");
  if (Number.isFinite(drop6h) && drop6h <= -12) riskFlags.push("sharp_6h_drop");
  if (Number.isFinite(drop24h) && drop24h <= -15) riskFlags.push("sharp_24h_drop");
  if (Number.isFinite(drop72h) && drop72h <= -22) riskFlags.push("sharp_72h_drop");
  if (Number.isFinite(volatility) && volatility >= 10) riskFlags.push("high_volatility");
  if (priceReferenceDivergence) riskFlags.push("price_reference_divergence");
  const riskBlocked = riskFlags.length > 0;
  const referenceTargetReached = hasCurrentPrice && Math.floor(currentPrice) <= trade.maxBuy && !riskBlocked;
  return {
    ...trade, referencePrice: Math.floor(referencePrice),
    trendPenaltyPercent: Number(trendPenalty.toFixed(2)),
    currentPrice: hasCurrentPrice ? Math.floor(currentPrice) : null,
    estimatedProfitAtCurrentPrice: priceReferenceDivergence ? null : estimatedProfitAtReference,
    estimatedProfitAtReference: priceReferenceDivergence ? null : estimatedProfitAtReference,
    priceReferenceGapPercent: Number.isFinite(priceReferenceGapPercent) ? Number(priceReferenceGapPercent.toFixed(1)) : null,
    priceReferenceDivergence,
    ...(priceReferenceDivergence ? {
      maxBuy: null,
      profitAtMaxBuy: null,
      desiredProfit: null,
      marginPercent: null
    } : {}),
    referenceTargetGap: hasCurrentPrice ? Math.floor(currentPrice) - trade.maxBuy : null,
    referenceTargetReached, buyableNow: false, verifiedInGame: false,
    priceSource: "FUT.GG PS5 Dynamic",
    riskLevel: riskFlags.length >= 2 ? "high" : riskFlags.length === 1 ? "medium" : "low",
    riskFlags,
    opportunityStatus: !hasCurrentPrice ? "missing_reference_price" :
      riskBlocked ? "blocked_by_market_risk" :
      referenceTargetReached ? "reference_target_reached_verify_in_game" : "watchlist_wait_for_target"
  };
}
function analyse(history) {

  const rows = Array.isArray(history)

    ? [...history].sort((a, b) =>

        Date.parse(a.captured_at || 0) - Date.parse(b.captured_at || 0)

      )

    : [];

  const valid = rows

    .map((item, index) => ({

      index,

      price: num(item.price),

      time: Date.parse(item.captured_at)

    }))

    .filter(item => item.price !== null && item.price > 0);

  if (!valid.length) {

    return {

      observations: 0,

      usedObservations: 0,

      anomalies: [],

      currentPrice: null,

      averagePrice: null,

      variation: null,

      mediumVariation: null,

      volatility: null,

      tradingScore: null,

      investmentScore: null,

      confidence: 0,

      status: "insufficient"

    };

  }
    // Détection robuste des points aberrants, sans toucher aux relevés bruts D1.
  const anomalyIndexes = new Set();

  for (let i = 2; i < valid.length - 2; i++) {
    const neighbors = [
      valid[i - 2].price, valid[i - 1].price,
      valid[i + 1].price, valid[i + 2].price
    ];
    if (v2IsLocalPriceAnomaly(valid[i].price, neighbors)) {
      anomalyIndexes.add(valid[i].index);
    }
  }

  const clean = valid.filter(

    item => !anomalyIndexes.has(item.index)

  );

  const latest = valid[valid.length - 1];

  const latestIsAnomaly = anomalyIndexes.has(latest.index);

  const values = clean.map(item => item.price);

  if (!values.length) {

    return {

      observations: valid.length,

      usedObservations: 0,

      anomalies: [...anomalyIndexes],

      currentPrice: Math.round(latest.price),

      averagePrice: null,

      variation: null,

      mediumVariation: null,

      volatility: null,

      tradingScore: null,

      investmentScore: null,

      confidence: 0,

      status: "review"

    };

  }

  const currentPrice = latest.price;

  const analysisCurrent = latestIsAnomaly

    ? values[values.length - 1]

    : currentPrice;

  const averagePrice =

    values.reduce((sum, value) => sum + value, 0) / values.length;

  const variation = values.length > 1 && values[0] > 0

    ? (analysisCurrent / values[0] - 1) * 100

    : 0;

  const recentStart = values[Math.max(0, values.length - 4)];

  const mediumVariation = recentStart > 0

    ? (analysisCurrent / recentStart - 1) * 100

    : 0;
    const returns = [];

  let movements = 0;

  for (let i = 1; i < values.length; i++) {

    if (values[i - 1] > 0) {

      const change =

        (values[i] / values[i - 1] - 1) * 100;

      returns.push(change);

      if (Math.abs(change) >= 0.1) {

        movements++;

      }

    }

  }

  const volatility = returns.length

    ? Math.sqrt(

        returns.reduce(

          (sum, value) => sum + value * value,

          0

        ) / returns.length

      )

    : 0;

  const times = clean

    .map(item => item.time)

    .filter(Number.isFinite);

  const spanHours = times.length >= 2

    ? Math.max(

        0,

        (Math.max(...times) - Math.min(...times)) / 3600000

      )

    : 0;

  const movementRatio = returns.length

    ? movements / returns.length

    : 0;

  const sampleQuality =

    Math.min(values.length / 24, 1) * 35;

  const timeQuality =

    Math.min(spanHours / 48, 1) * 35;

  const movementQuality =

    movementRatio * 30;

  const anomalyPenalty = Math.min(
    25,
    (anomalyIndexes.size / Math.max(valid.length, 1)) * 150
  );

  const confidence = Math.round(
    clamp(sampleQuality + timeQuality + movementQuality - anomalyPenalty, 0, 100)
  );

  const gap = averagePrice > 0

    ? ((averagePrice - analysisCurrent) / averagePrice) * 100

    : 0;

  const positiveMomentum =

    clamp(mediumVariation, 0, 15);

  const discount =

    clamp(gap, 0, 20);

  const stability =

    clamp(100 - volatility * 5, 0, 100);
      const hasEnoughData = values.length >= 5 && spanHours >= 4;

  const hasSignal =

    movementRatio >= 0.15 ||

    Math.abs(variation) >= 1 ||

    Math.abs(mediumVariation) >= 0.5;
  const tradingScore = Math.round(clamp(

    15 +

    positiveMomentum * 2.2 +

    discount * 1.5 +

    movementRatio * 20 +

    stability * 0.10 +

    confidence * 0.10,

    0,

    100

  ));

const premium = clamp(-gap, 0, 20);

const rebound = clamp(mediumVariation, 0, 5);

const recentDrop = clamp(-mediumVariation, 0, 15);

const investmentScore = Math.round(clamp(

  15 +

  discount * 2.5 +

  rebound * 2.0 +

  stability * 0.15 +

  confidence * 0.10 -

  premium * 1.5 -

  recentDrop * 2.5 -

  volatility * 0.5,

  0,

  100

));
const investmentScoreCapped =

  mediumVariation <= -3

    ? Math.min(investmentScore, 40)

    : mediumVariation <= -1

      ? Math.min(investmentScore, 55)

      : investmentScore;
  return {

    observations: valid.length,

    usedObservations: values.length,

    anomalies: [...anomalyIndexes],

    currentPrice: Math.round(currentPrice),

    averagePrice: Math.round(averagePrice),

    variation: round(variation),

    mediumVariation: round(mediumVariation),

    volatility: round(volatility),

    tradingScore: latestIsAnomaly || confidence < 25 || !hasEnoughData

      ? null : tradingScore,

    investmentScore: latestIsAnomaly || confidence < 25 || !hasEnoughData

      ? null : investmentScoreCapped,

    confidence: latestIsAnomaly ? 0 : confidence,

    status: latestIsAnomaly ? "review" :

      (!hasEnoughData || confidence < 60 || !hasSignal

        ? "provisional" : "usable")

  };

}

async function fetchFutggSnapshot(env) {
  // Source directe FUT.GG : manifest public R2 + index EA IDs + publication PS5.
  // Aucun appel Crawlora ni clé API payante pour les prix.
  const headers = {
    "Accept": "application/json",
    "Referer": "https://www.fut.gg/",
    "User-Agent": "Mozilla/5.0 FC27-Market-Radar"
  };
  const manifestResponse = await fetch("https://r2.fut.gg/27/manifest.json", { headers });
  if (!manifestResponse.ok) {
    throw new Error("FUT.GG manifest direct HTTP " + manifestResponse.status + ". Aucun fallback payant n'est utilisé.");
  }
  const manifest = await manifestResponse.json();
  const version = manifest?._version;
  const indexHash = manifest?.["player-prices-index"];
  const pricesHash = manifest?.["player-prices-ps5-dyn"];
  if (!version || !indexHash || !pricesHash) {
    throw new Error("Manifest FUT.GG incomplet : index ou flux PS5 dynamique absent.");
  }
  const indexUrl = "https://r2.fut.gg/27/player-prices-index.v" + version + "." + indexHash + ".json";
  const pricesUrl = "https://r2.fut.gg/27/player-prices-ps5-dyn.v" + version + "." + pricesHash + ".json";
  const [indexResponse, pricesResponse] = await Promise.all([
    fetch(indexUrl, { headers }),
    fetch(pricesUrl, { headers })
  ]);
  if (!indexResponse.ok || !pricesResponse.ok) {
    throw new Error("FUT.GG direct indisponible (index HTTP " + indexResponse.status +
      ", prix PS5 HTTP " + pricesResponse.status + ").");
  }
  const [index, prices] = await Promise.all([indexResponse.json(), pricesResponse.json()]);
  const deltas = index?.d, values = prices?.p, statuses = prices?.s, firstId = Number(index?.id0);
  if (!Number.isSafeInteger(firstId) || firstId <= 0 || !Array.isArray(deltas) ||
      !Array.isArray(values) || !Array.isArray(statuses) || deltas.length + 1 !== values.length ||
      statuses.length !== values.length || values.length < 5000) {
    throw new Error("Structure FUT.GG invalide : index, prix et statuts non alignés.");
  }
  const priceByEaId = new Map(), statusCounts = {};
  let eaId = firstId, pricedCount = 0;
  for (let i = 0; i < values.length; i++) {
    if (i > 0) {
      const delta = Number(deltas[i - 1]);
      if (!Number.isSafeInteger(delta) || delta <= 0) {
        throw new Error("Delta EA ID FUT.GG invalide à l'index " + i + ".");
      }
      eaId += delta;
    }
    const status = Number(statuses[i]);
    statusCounts[status] = (statusCounts[status] || 0) + 1;
    const price = Number(values[i]);
    if (status === 0 && Number.isFinite(price) && price > 0) {
      priceByEaId.set(String(eaId), Math.round(price));
      pricedCount++;
    }
  }
  if (priceByEaId.size < 1000) {
    throw new Error("Flux FUT.GG rejeté : moins de 1 000 prix PS5 échangeables valides.");
  }
  return {
    version: String(version),
    dataset: "player-prices-ps5-dyn",
    sourcePath: "FUT.GG direct R2 → PS5 Dynamic",
    indexEntries: deltas.length + 1,
    pricedCount,
    statusCounts,
    priceByEaId,
    raw: JSON.stringify(prices)
  };
}

async function collectMarket(env, startPage = 1, maxPages = 20) {
  if (!env.DB) throw new Error("Binding D1 DB absent.");
  if (!env.CRAWLORA_API_KEY) throw new Error("Secret CRAWLORA_API_KEY absent.");

  const feed = await fetchFutggSnapshot(env);
  const capturedAt = new Date().toISOString();
  const uniqueCards = new Map();
  let page = Math.max(1, Math.floor(Number(startPage) || 1));
  let total = null;
  let pagesFetched = 0;
  let nextPage = null;

  while (pagesFetched < maxPages) {
    const upstreamUrl = "https://api.crawlora.net/api/v1/futgg/fc27/players?page=" + page + "&count=100";
    let upstream, raw = "", payload;
    // Le catalogue Crawlora applique une limite de débit. Réessayer les erreurs temporaires.
    for (let attempt = 1; attempt <= 4; attempt++) {
      upstream = await fetch(upstreamUrl, {
        headers: { "Accept": "application/json", "x-api-key": env.CRAWLORA_API_KEY }
      });
      raw = await upstream.text();
      try { payload = JSON.parse(raw); } catch { payload = null; }
      if (upstream.ok && Number(payload?.code) === 200 && payload?.data) break;
      const retryable = [429, 500, 502, 503, 504].includes(upstream.status);
      if (!retryable || attempt === 4) {
        throw new Error("Crawlora catalogue page " + page + " HTTP " + upstream.status + " après " + attempt + " tentative(s).");
      }
      const retryAfter = Number(upstream.headers.get("Retry-After"));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 8000)
        : attempt * 1500;
      await new Promise(resolve => setTimeout(resolve, waitMs));
    }
    if (!upstream?.ok || Number(payload?.code) !== 200 || !payload?.data) {
      throw new Error("Réponse Crawlora catalogue page " + page + " invalide après nouvelles tentatives.");
    }

    // Endpoint catalogue confirmé : GET /futgg/fc27/players?page=N
    // Format : { code: 200, data: { data: [...], next, currentPage, total } }
    const pageCards = Array.isArray(payload.data?.data)
      ? payload.data.data
      : Array.isArray(payload.data)
        ? payload.data
        : Array.isArray(payload.cards)
          ? payload.cards
          : [];

    if (!pageCards.length) {
      if (page === 1) throw new Error("Catalogue vide : aucune carte reçue page 1.");
      nextPage = null;
      break;
    }

    total = num(payload.data?.total, total);
    const currentPage = num(payload.data?.currentPage, page);
    for (const card of pageCards) {
      const id = card?.eaId ?? card?.id;
      if (id === null || id === undefined || !/^\d+$/.test(String(id))) continue;
      const rarity = card.rarityName || card.cardType || "Unknown";
      uniqueCards.set(String(id), {
        id: String(id),
        name: String(card.commonName || card.name || card.cardName || "Carte inconnue"),
        rating: num(card.overall ?? card.rating),
        rarityId: num(card.rarityId ?? card.rarityEaId),
        rarityName: String(rarity),
        groupName: String(card.group || rarity),
        position: card.position ? String(card.position) : null,
        league: card.league?.name ? String(card.league.name) : null,
        nation: card.nation?.name ? String(card.nation.name) : null
      });
    }

    pagesFetched++;
    const apiNext = payload.data?.next;
    nextPage = apiNext === null || apiNext === undefined || apiNext === false
      ? null
      : Number(apiNext);
    if (!Number.isFinite(nextPage) || nextPage <= currentPage) {
      nextPage = total !== null && currentPage * pageCards.length < total
        ? currentPage + 1
        : null;
    }
    if (nextPage === null) break;
    page = nextPage;
  }

  const cards = [...uniqueCards.values()];
  // Tolérer quelques doublons/IDs invalides sur les pages, sans accepter un lot trop incomplet.
  // Le contrôle est proportionnel au nombre de pages réellement lues (80 cartes minimum par page).
  const minimumExpectedCards = Math.max(1, pagesFetched * 80);
  if (pagesFetched === 0 || cards.length < minimumExpectedCards) {
    throw new Error("Catalogue incomplet ou invalide : " + cards.length + " cartes uniques reçues sur " + pagesFetched + " page(s), minimum attendu " + minimumExpectedCards + ". Aucune écriture effectuée.");
  }
  const matched = cards.filter(card => feed.priceByEaId.has(card.id));
  // Le catalogue est la source de référence des fiches : une carte reste importable
  // même si le flux PS5 ne fournit pas encore de prix pour son EA ID.
  // Les snapshots de prix ne sont écrits que pour les correspondances réelles.
  if (matched.length === 0) {
    throw new Error("Aucune correspondance EA ID tarifée sur " + cards.length + " cartes. Aucune écriture effectuée.");
  }
  const statements = [];

  for (const card of cards) {
    statements.push(env.DB.prepare(`
      INSERT INTO cards
        (card_id, name, rating, card_type, platform, rarity_id, rarity_name, source_group,
         position, league, nation, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(card_id) DO UPDATE SET
        name = excluded.name,
        rating = COALESCE(excluded.rating, cards.rating),
        card_type = COALESCE(excluded.card_type, cards.card_type),
        rarity_id = COALESCE(excluded.rarity_id, cards.rarity_id),
        rarity_name = COALESCE(excluded.rarity_name, cards.rarity_name),
        source_group = excluded.source_group,
        position = COALESCE(excluded.position, cards.position),
        league = COALESCE(excluded.league, cards.league),
        nation = COALESCE(excluded.nation, cards.nation),
        last_seen_at = excluded.last_seen_at
    `).bind(card.id, card.name, card.rating, card.rarityName, PLATFORM,
      card.rarityId, card.rarityName, card.groupName, card.position, card.league, card.nation, capturedAt));

    const price = feed.priceByEaId.get(card.id);
    if (price) statements.push(env.DB.prepare(`
      INSERT INTO price_snapshots (card_id, price, source, captured_at) VALUES (?, ?, ?, ?)
    `).bind(card.id, price, "FUT.GG PS5 Dynamic", capturedAt));
  }

  for (let i = 0; i < statements.length; i += 80) {
    await env.DB.batch(statements.slice(i, i + 80));
  }

  await env.DB.prepare(`
    INSERT INTO market_raw_snapshots (source, platform, captured_at, http_status, card_count, payload, error)
    VALUES (?, ?, ?, ?, ?, ?, NULL)
  `).bind("FUT.GG PS5 Dynamic", PLATFORM, capturedAt, 200, matched.length, feed.raw.slice(0, 1000000)).run();

  return {
    ok: true, version: VERSION, source: "FUT.GG PS5 Dynamic",
    catalogueSource: "Crawlora FUT.GG Players API", datasetVersion: feed.version,
    dataset: feed.dataset, saved: true,
    pagesFetched, startPage, nextPage,
    catalogueCardsReceived: cards.length, matchedCards: matched.length,
    pricedCardsInFeed: feed.pricedCount,
    priceSnapshots: matched.length,
    totalCatalogueReported: total,
    complete: nextPage === null,
    instruction: nextPage === null ? "Catalogue terminé." : "Relancer /v2/collect?page=" + nextPage,
    statusCounts: feed.statusCounts, capturedAt
  };
}

/* Captures EA depuis le favori Safari iPhone. Les données sont stockées dans
   market_raw_snapshots pour réutiliser la table existante, sans migration D1. */
// Cache edge pour protéger D1 des actualisations répétées du cockpit mobile.
async function withEdgeJsonCache(key, ttlSeconds, loader) {
  let cache;
  try { cache = caches.default; } catch { return await loader(); }
  const cacheRequest = new Request("https://fc27-edge-cache.invalid/" + encodeURIComponent(key));
  let hit = null;
  try { hit = await cache.match(cacheRequest); } catch { return await loader(); }
  if (hit) {
    try { return await hit.json(); } catch {}
  }
  // Exécuter le chargement une seule fois : une erreur D1 ne doit jamais provoquer
  // une seconde lecture immédiate qui aggraverait le quota.
  const data = await loader();
  if (data && data.ok !== false) {
    const response = new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=" + ttlSeconds
      }
    });
    try { await cache.put(cacheRequest, response); } catch {}
  }
  return data;
}
async function invalidateEdgeCache(key) {
  try {
    await caches.default.delete(
      new Request("https://fc27-edge-cache.invalid/" + encodeURIComponent(key))
    );
  } catch {}
}

/* Cache durable R2 : D1 n'est plus nécessaire à chaque affichage.
   Les réponses déjà calculées restent disponibles si D1 atteint son quota.
   Le cache Edge reste un fallback si le binding R2 n'est pas encore configuré. */
async function withDurableJsonCache(env, key, ttlSeconds, loader) {
  const bucket = env.RADAR_CACHE;
  if (!bucket) return await withEdgeJsonCache(key, ttlSeconds, loader);

  let saved = null;
  try {
    const object = await bucket.get(key);
    if (object) {
      const body = await object.text();
      const data = JSON.parse(body);
      const savedAt = object.customMetadata?.savedAt || null;
      const ageMs = savedAt ? Date.now() - Date.parse(savedAt) : Infinity;
      saved = { data, savedAt, ageMs };
      if (ageMs >= 0 && ageMs <= ttlSeconds * 1000) {
        return { ...data, _cache: { source: "R2", stale: false, savedAt } };
      }
    }
  } catch (error) {
    console.error("R2 cache read error:", error?.message || error);
  }

  try {
    const data = await loader();
    if (data && data.ok !== false) {
      const savedAt = new Date().toISOString();
      try {
        await bucket.put(key, JSON.stringify(data), {
          httpMetadata: { contentType: "application/json; charset=utf-8" },
          customMetadata: { savedAt }
        });
      } catch (error) {
        console.error("R2 cache write error:", error?.message || error);
      }
    }
    return data;
  } catch (error) {
    if (saved) {
      return {
        ...saved.data,
        _cache: { source: "R2", stale: true, savedAt: saved.savedAt,
          reason: "D1 indisponible : réponse précédente conservée." }
      };
    }
    throw error;
  }
}
async function deleteDurableCache(env, key) {
  try { if (env.RADAR_CACHE) await env.RADAR_CACHE.delete(key); } catch {}
}

async function mobileCaptures(request, env, method) {
  const SOURCE = "iPhone EA Web App";
  if (method === "POST") {
    let body;
    try { body = await request.json(); }
    catch { return { ok: false, error: "JSON invalide." }; }
    const incoming = Array.isArray(body?.captures) ? body.captures : body?.capture ? [body.capture] : [];
    if (!incoming.length || incoming.length > 100) {
      return { ok: false, error: "Envoyer entre 1 et 100 captures." };
    }
    const saved = [];
    for (const capture of incoming) {
      const capturedAt = String(capture?.capturedAt || "");
      const rows = Array.isArray(capture?.rows) ? capture.rows.slice(0, 50) : [];
      let host = "";
      try { host = new URL(String(capture?.pageUrl || "")).hostname; } catch {}
      if (!Number.isFinite(Date.parse(capturedAt)) || !rows.length ||
          !(host === "ea.com" || host.endsWith(".ea.com"))) continue;
      const clean = {
        schema: "fc27-market-capture-v1",
        capturedAt,
        pageUrl: String(capture.pageUrl).slice(0, 500),
        maxBuy: num(capture.maxBuy),
        rows: rows.map(row => ({
          name: String(row?.name || "").slice(0, 100),
          rating: num(row?.rating),
          buyNow: num(row?.buyNow),
          leftSec: num(row?.leftSec)
        })).filter(row => row.name && row.rating !== null && row.buyNow !== null),
        source: "iphone-safari-bookmarklet"
      };
      if (!clean.rows.length) continue;
      await env.DB.prepare(`
        INSERT INTO market_raw_snapshots
          (source, platform, captured_at, http_status, card_count, payload, error)
        VALUES (?, ?, ?, ?, ?, ?, NULL)
      `).bind(SOURCE, PLATFORM, capturedAt, 200, clean.rows.length, JSON.stringify(clean)).run();
      saved.push({ capturedAt, listings: clean.rows.length });
    }
    return { ok: true, saved: saved.length, captures: saved };
  }

  const result = await env.DB.prepare(`
    SELECT captured_at, payload
    FROM market_raw_snapshots
    WHERE source = ?
    ORDER BY id DESC
    LIMIT 100
  `).bind(SOURCE).all();
  const captures = (result.results || []).map(row => {
    try { return JSON.parse(row.payload); } catch { return null; }
  }).filter(Boolean).reverse();
  return { ok: true, count: captures.length,
    listingCount: captures.reduce((sum, item) => sum + (item.rows || []).length, 0),
    captures };
}

async function getCards(url, env) {

  const limit = clamp(Math.floor(num(url.searchParams.get("limit"), 100)), 1, 200);

  const offset = Math.max(0, Math.floor(num(url.searchParams.get("offset"), 0)));

  const search = (url.searchParams.get("search") || "").trim();

  const type = (url.searchParams.get("type") || "").trim();

  const position = (url.searchParams.get("position") || "").trim();

  const league = (url.searchParams.get("league") || "").trim();

  const nation = (url.searchParams.get("nation") || "").trim();

  const minRating = num(url.searchParams.get("minRating"));

  const maxRating = num(url.searchParams.get("maxRating"));

  const minPrice = num(url.searchParams.get("minPrice"));

  const maxPrice = num(url.searchParams.get("maxPrice"));

  const conditions = [];

  const params = [];

  if (search) {

    conditions.push("c.name LIKE ?");

    params.push("%" + search + "%");

  }

  if (type) {

    conditions.push("c.rarity_name LIKE ?");

    params.push("%" + type + "%");

  }

  if (position) {

    conditions.push("c.position LIKE ?");

    params.push("%" + position + "%");

  }

  if (league) {

    conditions.push("c.league LIKE ?");

    params.push("%" + league + "%");

  }

  if (nation) {

    conditions.push("c.nation LIKE ?");

    params.push("%" + nation + "%");

  }

  if (minRating !== null) {

    conditions.push("c.rating >= ?");

    params.push(minRating);

  }

  if (maxRating !== null) {

    conditions.push("c.rating <= ?");

    params.push(maxRating);

  }

  const priceJoin = `

    LEFT JOIN (

      SELECT p.card_id, p.price, p.captured_at

      FROM price_snapshots p

      INNER JOIN (

        SELECT card_id, MAX(id) AS latest_id
        FROM price_snapshots
        WHERE source = 'FUT.GG PS5 Dynamic'
        GROUP BY card_id

      ) latest ON latest.latest_id = p.id

    ) latest_price ON latest_price.card_id = c.card_id

  `;

  if (minPrice !== null) {

    conditions.push("latest_price.price >= ?");

    params.push(minPrice);

  }

  if (maxPrice !== null) {

    conditions.push("latest_price.price <= ?");

    params.push(maxPrice);

  }

  const where = conditions.length

    ? "WHERE " + conditions.join(" AND ")

    : "";

  const countResult = await env.DB.prepare(`

    SELECT COUNT(*) AS total

    FROM cards c

    ${priceJoin}

    ${where}

  `).bind(...params).first();

  const rows = await env.DB.prepare(`

    SELECT

      c.card_id, c.name, c.rating, c.card_type,

      c.position, c.league, c.nation, c.platform,

      c.rarity_id, c.rarity_name, c.source_group,

      latest_price.price AS current_price,

      latest_price.captured_at AS price_updated_at

    FROM cards c

    ${priceJoin}

    ${where}

    ORDER BY

      CASE WHEN latest_price.price IS NULL THEN 1 ELSE 0 END,

      c.rating DESC,

      c.name ASC

    LIMIT ? OFFSET ?

  `).bind(...params, limit, offset).all();

  return {

    ok: true,

    count: countResult.total,

    limit,

    offset,

    cards: rows.results || []

  };

}
// Recherche groupée du catalogue mobile : un seul passage D1, quel que soit
// le nombre de cartes demandées (au lieu d'une requête SQL par joueur).
async function getCardsBatch(request, env) {
  let payload;
  try { payload = await request.json(); }
  catch { return { ok: false, error: "JSON invalide." }; }

  const wanted = Array.isArray(payload?.cards) ? payload.cards : [];
  const clean = [...new Map(
    wanted
      .filter(x => x && typeof x.name === "string" && x.name.trim() &&
        Number.isFinite(Number(x.rating)))
      .map(x => {
        const name = String(x.name).trim().slice(0, 100);
        const rating = Math.floor(Number(x.rating));
        return [name.toLowerCase() + "|" + rating, { name, rating }];
      })
  ).values()].slice(0, 150);

  if (!clean.length) return { ok: true, count: 0, requested: 0, cards: [] };

  // json_each est fourni par SQLite/D1. Le catalogue est parcouru une fois,
  // puis comparé à la liste JSON en mémoire côté moteur SQL.
  const sql = `
    WITH wanted AS (
      SELECT
        json_extract(value, '$.name') AS wanted_name,
        CAST(json_extract(value, '$.rating') AS INTEGER) AS wanted_rating
      FROM json_each(?)
    )
    SELECT
      c.card_id, c.name, c.rating, c.card_type, c.position, c.league,
      c.nation, c.platform, c.rarity_id, c.rarity_name, c.source_group,
      (
        SELECT p.price
        FROM price_snapshots p
        WHERE p.card_id = c.card_id
          AND p.source = 'FUT.GG PS5 Dynamic'
        ORDER BY p.id DESC
        LIMIT 1
      ) AS current_price
    FROM cards c
    WHERE EXISTS (
      SELECT 1 FROM wanted w
      WHERE c.rating = w.wanted_rating
        AND lower(c.name) LIKE '%' || lower(w.wanted_name) || '%'
    )
    ORDER BY c.rating DESC, c.name ASC
  `;

  const result = await env.DB.prepare(sql)
    .bind(JSON.stringify(clean))
    .all();

  return {
    ok: true,
    count: (result.results || []).length,
    requested: clean.length,
    cards: result.results || []
  };
}
async function getCard(url, env) {

  const id = url.searchParams.get("id");

  if (!id) {

    return { ok: false, error: "Paramètre id manquant." };

  }

  const card = await env.DB.prepare(`

    SELECT

      c.*,

      (

        SELECT p.price

        FROM price_snapshots p

        WHERE p.card_id = c.card_id
          AND p.source = 'FUT.GG PS5 Dynamic'

        ORDER BY p.id DESC

        LIMIT 1

      ) AS current_price

    FROM cards c

    WHERE c.card_id = ?

  `).bind(String(id)).first();

  if (!card) {

    return { ok: false, error: "Carte introuvable." };

  }

  const historyResult = await env.DB.prepare(`

    SELECT price, source, captured_at

    FROM price_snapshots

    WHERE card_id = ?

    ORDER BY id ASC

  `).bind(String(id)).all();

  const history = historyResult.results || [];

  const analysis = analyse(history);

  return {

    ok: true,

    card,

    analysis,

    history

  };

}

async function getRadar(url, env) {
  const type = url.searchParams.get("type") || "trading";
  if (!["trading", "investment"].includes(type)) {
    return { ok: false, error: "Type invalide : trading ou investment." };
  }

  // Une seule lecture D1 pour toutes les cartes : évite une requête par carte.
  const result = await env.DB.prepare(`
    SELECT
      c.card_id, c.name, c.rating, c.rarity_name, c.position, c.league, c.nation,
      p.price, p.captured_at
    FROM cards c
    LEFT JOIN price_snapshots p ON p.card_id = c.card_id
    ORDER BY c.card_id ASC, p.id ASC
  `).all();

  const histories = new Map();
  for (const row of result.results || []) {
    let entry = histories.get(row.card_id);
    if (!entry) {
      entry = {
        card: {
          card_id: row.card_id, name: row.name, rating: row.rating,
          rarity_name: row.rarity_name, position: row.position,
          league: row.league, nation: row.nation
        },
        history: []
      };
      histories.set(row.card_id, entry);
    }
    if (Number(row.price) > 0 && row.captured_at) entry.history.push({ price: row.price, captured_at: row.captured_at });
  }

  const cards = [];
  for (const { card, history } of histories.values()) {
    if (history.length < 2) continue;
    const analysis = analyse(history);
    const score = type === "trading" ? analysis.tradingScore : analysis.investmentScore;
    if (score === null) continue;
    cards.push({ ...card, ...analysis, score, radarType: type });
  }

  cards.sort((a, b) => b.score - a.score);
  return {
    ok: true, type, count: cards.length,
    message: "Classement calculé à partir de l'historique disponible. Scores indicatifs.",
    cards
  };
}

// ======================================================

// FC27 MARKET RADAR V2

// BLOC 4 : NOUVEAU RADAR CONNECTE A D1

// ======================================================


/* FC27 TRADING RADAR V3 — explainable decision engine.
   Uses PS5 reference history only; never infers live EA listings. */
function v3Decision(card, strategyFilter) {
  const profile = card.profile || {};
  const trade = card.trade || {};
  const category = card.category || "other";
  const strategy = card.bestStrategy || {};
  let strategyKey = strategy.key || strategyFilter || "avion";
  if (strategyKey === "all" || strategyKey === "overview") {
    strategyKey = category === "specials" ? "specials" :
      category === "icons" ? "icons" : category === "gold" ? "gold" : "avion";
  }
  const config = V2_STRATEGIES[strategyKey] || V2_STRATEGIES.avion;
  const used = Number(profile.usedObservations) || 0;
  const minHistory = Number(config.minHistory) || 8;
  const historyRatio = Math.min(1, used / minHistory);
  const age = profile.ageMinutes == null ? NaN : Number(profile.ageMinutes);
  const volatility = profile.volatility == null ? NaN : Number(profile.volatility);
  const riskFlags = Array.isArray(trade.riskFlags) ? [...trade.riskFlags] : [];
  const gap = trade.priceReferenceGapPercent == null ? NaN : Number(trade.priceReferenceGapPercent);
  const historyQualified = used >= minHistory && strategy.provisional !== true;
  let confidence = 20 + Math.round(historyRatio * 25);
  if (profile.freshness === "fresh") confidence += 20;
  else if (profile.freshness === "aging") confidence += 10;
  if (Number.isFinite(volatility)) {
    const cap = Number(config.maxVolatility) || 15;
    confidence += Math.round(15 * Math.max(0, 1 - volatility / cap));
  }
  if (Number.isFinite(gap)) confidence += gap < 15 ? 10 : gap < 35 ? 5 : 0;
  if (!profile.latestIsAnomaly) confidence += 5;
  if (profile.variation6h != null && Number.isFinite(Number(profile.variation6h)) && Number(profile.variation6h) > -12) confidence += 5;
  if (!historyQualified) confidence = Math.min(confidence, 59);
  if (profile.freshness !== "fresh") confidence = Math.min(confidence, 69);
  confidence = Math.max(0, Math.min(100, confidence));
  const missing = !trade.valid || !Number.isFinite(Number(profile.currentPrice)) ||
    !Number.isFinite(Number(trade.sellTarget)) || !Number.isFinite(Number(trade.maxBuy));
  const hardRisks = riskFlags.filter(flag =>
    flag !== "price_not_fresh" && flag !== "history_not_usable"
  );
  const referenceSafe = !trade.priceReferenceDivergence &&
    (!Number.isFinite(gap) || gap < 35);
  const targetReached = trade.referenceTargetReached === true;
  let signal = "watch";
  let reason = "Attendre un meilleur prix d'achat ou davantage d'historique.";
  if (missing) {
    signal = "no_data";
    reason = "Prix ou historique de référence manquant : aucune recommandation possible.";
  } else if (hardRisks.length || profile.latestIsAnomaly || !referenceSafe) {
    signal = "avoid";
    reason = "Risque détecté : " + (hardRisks.join(", ") || "référence de prix incohérente") + ".";
  } else if (!historyQualified || profile.freshness !== "fresh") {
    signal = "watch";
    reason = !historyQualified
      ? "Historique insuffisant pour qualifier cette carte : surveillance uniquement."
      : "Prix trop ancien : surveillance uniquement.";
  } else if (targetReached && confidence >= 75) {
    signal = "check";
    reason = "Seuil d'achat théorique atteint. Vérifier les annonces PS5 en jeu avant tout achat.";
  } else if (targetReached) {
    signal = "watch";
    reason = "Seuil atteint mais confiance trop faible : vérifier et attendre davantage de données.";
  }
  return {
    signal,
    label: signal === "check" ? "VERT · À VÉRIFIER EN JEU" :
      signal === "avoid" ? "ROUGE · À ÉVITER" :
      signal === "no_data" ? "GRIS · SANS DONNÉES" : "ORANGE · À SURVEILLER",
    confidence,
    confidenceLevel: confidence >= 80 ? "high" : confidence >= 60 ? "medium" : "low",
    reason,
    strategyUsed: strategyKey,
    historyQualified,
    referenceSafe,
    targetReached,
    liveListingsVerified: false,
    executionStatus: "manual_in_game_check_required",
    dataQuality: {
      source: "FUT.GG PS5 Dynamic",
      ageMinutes: Number.isFinite(age) ? age : null,
      observations: used,
      requiredObservations: minHistory,
      freshness: profile.freshness || "unknown",
      volatility: Number.isFinite(volatility) ? volatility : null,
      referenceGapPercent: Number.isFinite(gap) ? gap : null
    }
  };
}
async function getRadarV3(url, env) {
  const base = await getRadarV2(url, env);
  if (!base.ok) return base;
  const requestedStrategy = url.searchParams.get("strategy") || "all";
  const cards = (base.cards || []).map(card => {
    const decision = v3Decision(card, requestedStrategy);
    const bucket = decision.signal === "check" ? "opportunity_to_verify" :
      decision.signal === "avoid" ? "avoid" :
      decision.signal === "no_data" ? "no_data" : "watchlist";
    return { ...card, decision, bucket, marketStatus: decision.executionStatus };
  });
  const signalOrder = { check: 0, watch: 1, avoid: 2, no_data: 3 };
  cards.sort((a, b) => {
    const order = signalOrder[a.decision.signal] - signalOrder[b.decision.signal];
    if (order) return order;
    if (b.decision.confidence !== a.decision.confidence) return b.decision.confidence - a.decision.confidence;
    return Number(b.trade?.profitAtMaxBuy || 0) - Number(a.trade?.profitAtMaxBuy || 0);
  });
  const counts = { check: 0, watch: 0, avoid: 0, no_data: 0 };
  for (const card of cards) {
    const key = card.decision.signal;
    if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key]++;
  }
  return {
    ...base,
    version: VERSION,
    engine: "FC27 Trading Radar V3",
    methodology: "Historical PS5 reference prices + robust history + net resale calculation + explainable risk gates",
    liveMarketData: false,
    executionWarning: "Aucune annonce EA en direct n'est vérifiée par cette réponse. Le signal vert demande un contrôle manuel dans le marché PS5.",
    decisionCounts: counts,
    cards
  };
}

async function getRadarV2(url, env) {
  const strategyFilter = url.searchParams.get("strategy") || "all";
  const allowedStrategies = ["easy_lazy", "millionaire", "avion", "icons", "specials", "gold"];
  const strategyFilters = strategyFilter === "all" ? ["all"] : [...new Set(strategyFilter.split(",").filter(Boolean))];
  if (!strategyFilters.length || strategyFilters.some(key => key !== "all" && !allowedStrategies.includes(key)) ||
      (strategyFilters.includes("all") && strategyFilters.length > 1)) {
    return { ok: false, error: "Strategie inconnue." };
  }
  const overview = url.searchParams.get("view") === "all";
  const offsetValue = Number(url.searchParams.get("offset") || 0);
  const offset = Number.isFinite(offsetValue) ? Math.max(0, Math.floor(offsetValue)) : 0;
  const minProfitValue = Number(url.searchParams.get("minProfit") || 0);
  const minProfit = Number.isFinite(minProfitValue) ? Math.max(0, minProfitValue) : 0;

  // Lecture groupée de l'historique récent : 1 requête D1 au lieu d'une requête par carte.
  const result = await env.DB.prepare(`
    SELECT
      c.card_id, c.name, c.rating, c.rarity_name, c.source_group,
      p.price, p.captured_at
    FROM cards c
    LEFT JOIN price_snapshots p ON p.card_id = c.card_id
      AND p.source = 'FUT.GG PS5 Dynamic'
      AND datetime(p.captured_at) >= datetime('now', '-8 days')
    ORDER BY c.card_id ASC, p.captured_at ASC, p.id ASC
  `).all();

  const histories = new Map();
  for (const row of result.results || []) {
    let entry = histories.get(row.card_id);
    if (!entry) {
      entry = {
        card: {
          card_id: row.card_id, name: row.name, rating: row.rating,
          rarity_name: row.rarity_name, source_group: row.source_group
        },
        history: []
      };
      histories.set(row.card_id, entry);
    }
    // Une ligne LEFT JOIN sans snapshot conserve la carte au catalogue,
    // mais ne crée jamais de faux relevé de prix.
    if (row.price !== null && row.price !== undefined && row.captured_at) {
      entry.history.push({ price: row.price, captured_at: row.captured_at });
    }
  }

  const cards = [];
  for (const { card, history } of histories.values()) {
    if (history.length < 2 && !overview) continue;
    const profile = history.length ? v2BuildMarketProfile(history) : {
      observations: 0, usedObservations: 0, currentPrice: null, recentMedian: null,
      weeklyMedian: null, volatility: null, freshness: "missing", historyStatus: "insufficient"
    };
    const strategies = history.length >= 2 ? v2EvaluateStrategy(
      { rarityName: card.rarity_name, group: card.source_group }, profile
    ) : [];
    let matchingStrategies = overview ? strategies : strategies.filter(
      item => strategyFilters.includes("all") || strategyFilters.includes(item.key)
    );
    const trade = history.length ? v2BuildTradeTargets(profile, minProfit) : {
      valid: false, reason: "missing_reference_price", riskFlags: ["history_not_usable"],
      riskLevel: "high", currentPrice: null, sellTarget: null, maxBuy: null,
      profitAtMaxBuy: null, buyableNow: false
    };

    // Mode de démarrage : rendre visibles les cartes avec au moins 2 relevés
    // même si elles n'ont pas encore atteint le minimum d'une stratégie.
    // Elles restent en surveillance et ne peuvent pas devenir des signaux d'achat.
    if (!overview && !matchingStrategies.length && history.length >= 2 && trade.valid) {
      const provisionalKeys = strategyFilters.includes("all")
        ? ["avion"]
        : strategyFilters;
      matchingStrategies = provisionalKeys
        .filter(key => V2_STRATEGIES[key])
        .filter(key => key !== "easy_lazy" || v2GetCardCategory({
          rarityName: card.rarity_name, group: card.source_group
        }) === "specials")
        .filter(key => key !== "icons" || v2GetCardCategory({
          rarityName: card.rarity_name, group: card.source_group
        }) === "icons")
        .filter(key => key !== "specials" || v2GetCardCategory({
          rarityName: card.rarity_name, group: card.source_group
        }) === "specials")
        .filter(key => key !== "gold" || v2GetCardCategory({
          rarityName: card.rarity_name, group: card.source_group
        }) === "gold")
        .map(key => ({
          key,
          label: V2_STRATEGIES[key].label + " · en formation",
          score: 0,
          provisional: true
        }));
    }
    if (!matchingStrategies.length && overview) matchingStrategies = [{ key: "overview", label: "Vue générale", score: 0, provisional: true }];
    if (!matchingStrategies.length) continue;
    const category = v2GetCardCategory({ rarityName: card.rarity_name, group: card.source_group });
    if (!["specials", "icons", "gold"].includes(category)) continue;
    const isProvisional = history.length < 2 || matchingStrategies.some(item => item.provisional === true);
    const strategyQualified = history.length >= 2 && matchingStrategies.some(item => item.provisional !== true);
    // Le seuil d'historique dépend de la stratégie (8 pour Avion/Spéciales,
    // 12 pour Millionnaire/Icônes, 24 pour Easy Lazy). Ne pas afficher
    // "history_not_usable" comme blocage lorsqu'une stratégie a déjà validé
    // son propre minimum d'observations nettoyées.
    if (strategyQualified && trade.riskFlags?.includes("history_not_usable")) {
      trade.riskFlags = trade.riskFlags.filter(flag => flag !== "history_not_usable");
      trade.riskLevel = trade.riskFlags.length >= 2 ? "high" :
        trade.riskFlags.length === 1 ? "medium" : "low";
      // Le seuil propre à la stratégie est atteint : recalculer le déclenchement
      // sans l'ancien blocage générique de 24 relevés. Les autres risques restent actifs.
      trade.referenceTargetReached =
        Number.isFinite(Number(trade.currentPrice)) &&
        Number.isFinite(Number(trade.maxBuy)) &&
        Number(trade.currentPrice) <= Number(trade.maxBuy) &&
        trade.riskFlags.length === 0;
      trade.opportunityStatus = trade.riskFlags.length
        ? "blocked_by_market_risk"
        : trade.referenceTargetReached
          ? "reference_target_reached_verify_in_game"
          : "watchlist_wait_for_target";
    }
    const hardRiskFlags = (trade.riskFlags || []).filter(flag =>
      !["price_not_fresh"].includes(flag)
    );
    const blocked = !trade.valid || hardRiskFlags.length > 0;
    // Une carte provisoire reste strictement en surveillance, même si le calcul
    // de prix semble valide : l'historique ne permet pas encore un signal.
    const bucket = !trade.valid ? "no_data" : isProvisional ? "watchlist" : blocked ? "avoid" :
      trade.referenceTargetReached ? "opportunity_to_verify" : "watchlist";
    if (isProvisional) {
      trade.provisional = true;
      trade.buyableNow = false;
    }

    cards.push({
      ...card, profile, strategies: matchingStrategies,
      bestStrategy: matchingStrategies[0], trade, bucket,
      marketStatus: isProvisional ? "reference_history_building" :
        profile.freshness === "fresh" && strategyQualified
          ? "reference_fresh_verify_in_game" : "reference_history_building",
      priceSource: "FUT.GG PS5 Dynamic",
      priceIsLiveListing: false,
      category,
      tradeable: "not_verified"
    });
  }

  const bucketOrder = { opportunity_to_verify: 0, watchlist: 1, avoid: 2, no_data: 3 };
  cards.sort((a, b) => {
    const bucketDiff = bucketOrder[a.bucket] - bucketOrder[b.bucket];
    if (bucketDiff) return bucketDiff;
    const aProfit = Number(a.trade?.estimatedProfitAtReference ?? -Infinity);
    const bProfit = Number(b.trade?.estimatedProfitAtReference ?? -Infinity);
    if (aProfit !== bProfit) return bProfit - aProfit;
    return (b.bestStrategy?.score || 0) - (a.bestStrategy?.score || 0);
  });

  const totalCandidates = cards.length;
  const opportunitiesToVerify = cards.filter(card => card.bucket === "opportunity_to_verify").length;
  const watchlist = cards.filter(card => card.bucket === "watchlist").length;
  const blocked = cards.filter(card => card.bucket === "avoid").length;
  // Limite la réponse mobile sans supprimer de données en base.
  const requestedLimit = Number(url.searchParams.get("limit") || 500);
  const responseLimit = Number.isFinite(requestedLimit)
    ? Math.max(1, Math.min(500, Math.floor(requestedLimit)))
    : 500;
  const returnedCards = cards.slice(offset, offset + responseLimit);

  return {
    ok: true, version: VERSION, radar: "V2", strategy: strategyFilter,
    count: returnedCards.length, totalCandidates, offset,
    nextOffset: offset + returnedCards.length < totalCandidates ? offset + returnedCards.length : null,
    truncated: offset + returnedCards.length < totalCandidates,
    opportunitiesToVerify, watchlist, blocked,
    noData: cards.filter(card => card.bucket === "no_data").length,
    view: overview ? "all" : "strategies",
    generatedAt: new Date().toISOString(), source: "FUT.GG PS5 Dynamic",
    responseLimit,
    warning: "Prix de référence publiés par FUT.GG, pas des annonces en direct. Le prix d'achat maximum est un seuil à vérifier sur le marché PS5 en jeu. Aucune carte n'est déclarée achetable automatiquement.",
    cards: returnedCards
  };
}
async function getRadarDiagnostics(env) {
  // Une seule agrégation D1. Le résumé et les tranches sont calculés en mémoire
  // à partir du résultat groupé, sans relire price_snapshots une seconde fois.
  const result = await env.DB.prepare(
    "SELECT card_id, COUNT(*) AS observations, MAX(captured_at) AS last_update " +
    "FROM price_snapshots WHERE source = ? " +
    "AND datetime(captured_at) >= datetime('now', '-8 days') GROUP BY card_id"
  ).bind("FUT.GG PS5 Dynamic").all();

  const rows = result.results || [];
  const summary = {
    cardsWithPrices: rows.length,
    totalSnapshots: 0,
    averageObservations: 0,
    oneObservation: 0,
    twoToSeven: 0,
    eightToEleven: 0,
    twelveToTwentyThree: 0,
    twentyFourPlus: 0,
    updatedLastSixHours: 0,
    lastUpdate: null
  };
  const bands = { "1": 0, "2-7": 0, "8-11": 0, "12-23": 0, "24+": 0 };
  for (const row of rows) {
    const count = Number(row.observations) || 0;
    summary.totalSnapshots += count;
    if (count === 1) { summary.oneObservation++; bands["1"]++; }
    else if (count <= 7) { summary.twoToSeven++; bands["2-7"]++; }
    else if (count <= 11) { summary.eightToEleven++; bands["8-11"]++; }
    else if (count <= 23) { summary.twelveToTwentyThree++; bands["12-23"]++; }
    else { summary.twentyFourPlus++; bands["24+"]++; }
    if (row.last_update && (!summary.lastUpdate || row.last_update > summary.lastUpdate)) summary.lastUpdate = row.last_update;
    if (row.last_update && Date.parse(row.last_update) >= Date.now() - 6 * 60 * 60 * 1000) summary.updatedLastSixHours++;
  }
  summary.averageObservations = rows.length ? Math.round((summary.totalSnapshots / rows.length) * 100) / 100 : 0;
  const distribution = Object.entries(bands).filter(([, cards]) => cards > 0).map(([historyBand, cards]) => ({ historyBand, cards }));
  return {
    ok: true,
    version: VERSION,
    source: "FUT.GG PS5 Dynamic",
    summary,
    distribution,
    strategyMinimums: { avion: 8, millionaire: 12, icons: 12, easy_lazy: 24, specials: 8 },
    note: "Relevés bruts des 8 derniers jours, avant dédoublonnage des fenêtres de 3 h et nettoyage des anomalies. Les seuils réellement qualifiés sont calculés par le radar."
  };
}

async function getAnalytics(env) {

  const totals = await env.DB.prepare(`

    SELECT

      (SELECT COUNT(*) FROM cards) AS totalCards,

      (SELECT COUNT(*) FROM price_snapshots) AS totalPriceSnapshots,

      (SELECT COUNT(DISTINCT card_id) FROM price_snapshots) AS cardsWithPrices,

      (SELECT COUNT(*) FROM market_events) AS totalEvents,

      (SELECT MAX(captured_at) FROM price_snapshots) AS lastPriceUpdate,

      (SELECT COUNT(*) FROM price_snapshots WHERE source = 'FUT.GG PS5 Dynamic') AS futggPriceSnapshots,

      (SELECT COUNT(DISTINCT card_id) FROM price_snapshots WHERE source = 'FUT.GG PS5 Dynamic') AS futggCardsWithPrices,

      (SELECT MAX(captured_at) FROM price_snapshots WHERE source = 'FUT.GG PS5 Dynamic') AS lastFutggPriceUpdate

  `).first();

  const sources = await env.DB.prepare(`

    SELECT source_group, COUNT(*) AS count

    FROM cards

    GROUP BY source_group

    ORDER BY count DESC

  `).all();

  return {

    ok: true,

    version: VERSION,

    totals,

    catalogueSources: sources.results || []

  };

}

async function getEvents(env) {

  const result = await env.DB.prepare(`

    SELECT id, title, event_type, status, confidence,

           source, event_date, notes, created_at

    FROM market_events

    ORDER BY

      CASE WHEN event_date IS NULL THEN 1 ELSE 0 END,

      event_date ASC,

      id DESC

    LIMIT 100

  `).all();

  return {

    ok: true,

    count: (result.results || []).length,

    events: result.results || []

  };

}

export default {

  async fetch(request, env) {

    const cors = {

      "Access-Control-Allow-Origin": "*",

      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",

      "Access-Control-Allow-Headers": "Content-Type"

    };

    const json = (data, status = 200) =>

      new Response(JSON.stringify(data), {

        status,

        headers: {

          ...cors,

          "Content-Type": "application/json; charset=utf-8"

        }

      });

    if (request.method === "OPTIONS") {

      return new Response(null, { headers: cors });

    }

    const url = new URL(request.url);

    try {

      if (!env.DB) throw new Error("Binding D1 DB absent.");


      // FUTBIN detail proxy: the Anakin API key stays in the Worker secret.
      if (url.pathname === "/v2/futbin/player-detail") {
        const origin = request.headers.get("Origin") || "";
        if (origin && origin !== "https://jeromeb66.github.io") {
          return json({ ok: false, error: "Origine non autorisée." }, 403);
        }
        if (!env.ANAKIN_API_KEY) {
          return json({ ok: false, error: "Secret ANAKIN_API_KEY absent dans Cloudflare Worker." }, 503);
        }
        const headers = { "X-API-Key": env.ANAKIN_API_KEY, "Content-Type": "application/json" };
        if (request.method === "POST") {
          const body = await request.json();
          const playerId = String(body.player_id || "").trim();
          const slug = String(body.player_slug || "").trim().toLowerCase();
          if (!/^\\d{1,9}$/.test(playerId) || !/^[a-z0-9-]{2,120}$/.test(slug)) {
            return json({ ok: false, error: "Identifiant ou slug FUTBIN invalide." }, 400);
          }
          const upstream = await fetch("https://api.anakin.io/v1/wire/task", {
            method: "POST", headers,
            body: JSON.stringify({ action_id: "act_futbin_com_player_detail_fc27", params: { game_year: "27", player_id: playerId, player_slug: slug } }),
            signal: AbortSignal.timeout(25000)
          });
          const payload = await upstream.json();
          if (!upstream.ok || !payload.job_id) return json({ ok: false, error: "Impossible de lancer la fiche FUTBIN.", upstreamStatus: upstream.status, details: payload }, 502);
          return json({ ok: true, status: payload.status || "queued", job_id: payload.job_id });
        }
        if (request.method === "GET") {
          const jobId = String(url.searchParams.get("job_id") || "").trim();
          if (!/^[a-zA-Z0-9_-]{6,160}$/.test(jobId)) return json({ ok: false, error: "Identifiant de tâche invalide." }, 400);
          const upstream = await fetch("https://api.anakin.io/v1/wire/jobs/" + encodeURIComponent(jobId), {
            headers: { "X-API-Key": env.ANAKIN_API_KEY }, signal: AbortSignal.timeout(25000)
          });
          const payload = await upstream.json();
          if (!upstream.ok) return json({ ok: false, error: "Lecture de la fiche FUTBIN impossible.", upstreamStatus: upstream.status }, 502);
          if (payload.status === "completed") return json({ ok: true, status: "completed", credits_used: payload.credits_used ?? null, result: payload.data?.data ?? payload.data ?? payload });
          if (payload.status === "failed") return json({ ok: false, status: "failed", error: payload.error?.message || payload.error || "La récupération FUTBIN a échoué." }, 502);
          return json({ ok: true, status: payload.status || "running", retry_after_ms: payload.retry_after_ms || 2500 });
        }
        return json({ ok: false, error: "Méthode non autorisée." }, 405);
      }

      if (url.pathname === "/v2/futgg-test") {
        const feed = await fetchFutggSnapshot(env);
        return json({
          ok: true, source: "FUT.GG", dataset: feed.dataset, version: feed.version,
          indexEntries: feed.indexEntries, pricedCards: feed.pricedCount,
          statusCounts: feed.statusCounts, decoded: feed.priceByEaId.size,
          sample: [...feed.priceByEaId.entries()].slice(0, 5)
        });
      }
      if (url.pathname === "/v2/catalogue-test") {
        const response = await env.OLD_API.fetch("https://fc27-trading-api.internal/prices?dataset=player-prices-ps5");
        const raw = await response.text();
        let payload;
        try { payload = JSON.parse(raw); } catch {}
        const groups = payload?.groups && typeof payload.groups === "object" ? payload.groups : {};
        const groupSummary = Object.entries(groups).map(([name, cards]) => ({
          group: name, count: Array.isArray(cards) ? cards.length : 0,
          sample: Array.isArray(cards) && cards[0] ? {
            keys: Object.keys(cards[0]), id: cards[0].eaId ?? cards[0].id ?? null,
            name: cards[0].name ?? cards[0].commonName ?? null
          } : null
        }));
        return json({
          ok: response.ok, httpStatus: response.status,
          contentType: response.headers.get("content-type"),
          payloadKeys: payload && typeof payload === "object" ? Object.keys(payload) : [],
          groups: groupSummary,
          rawPreview: payload ? undefined : raw.slice(0, 500)
        });
      }
      if (url.pathname === "/v2/health") {
        // Healthcheck sans lecture D1 : il doit rester disponible même si le quota est épuisé.
        return json({
          ok: true,
          service: "FC27 Market Radar V2",
          version: VERSION,
          status: "online",
          databaseBinding: Boolean(env.DB),
          databaseReads: "not_performed",
          durableCache: Boolean(env.RADAR_CACHE),
          oldApiBinding: Boolean(env.OLD_API),
          history: "enabled",
          radarPriceSource: "FUT.GG PS5 Dynamic",
          priceIsLiveMarket: false,
          routes: [

            "/v2/health",

            "/v2/collect",

            "/v2/cards",
            "/v2/cards/batch (POST)",
            "/v2/mobile-captures (GET/POST)",

            "/v2/card?id=231747",

            "/v2/analytics",

            "/v2/radar?type=trading",

            "/v2/radar?type=investment",

            "/v2/events"

          ],

          timestamp: new Date().toISOString()

        });

      }

      if (url.pathname === "/v2/catalogue-crawlora-test") {
        if (!env.CRAWLORA_API_KEY) throw new Error("Secret CRAWLORA_API_KEY absent.");
        const upstreamUrl = "https://api.crawlora.net/api/v1/futgg/fc27/players?page=1&count=100";
        const upstream = await fetch(upstreamUrl, {
          headers: { "Accept": "application/json", "x-api-key": env.CRAWLORA_API_KEY }
        });
        const raw = await upstream.text();
        let payload;
        try { payload = JSON.parse(raw); } catch {}
        const cards = Array.isArray(payload?.data?.data) ? payload.data.data
          : Array.isArray(payload?.data) ? payload.data
          : Array.isArray(payload?.cards) ? payload.cards : [];
        const sample = cards[0] || null;
        return json({
          ok: upstream.ok && Number(payload?.code) === 200 && cards.length > 0,
          httpStatus: upstream.status,
          contentType: upstream.headers.get("content-type"),
          payloadKeys: payload && typeof payload === "object" ? Object.keys(payload) : [],
          dataKeys: payload?.data && typeof payload.data === "object" && !Array.isArray(payload.data) ? Object.keys(payload.data) : [],
          pageCards: cards.length,
          currentPage: payload?.data?.currentPage ?? null,
          next: payload?.data?.next ?? null,
          total: payload?.data?.total ?? null,
          sampleKeys: sample && typeof sample === "object" ? Object.keys(sample) : [],
          sample: sample ? {
            eaId: sample.eaId ?? null, id: sample.id ?? null,
            name: sample.commonName ?? sample.name ?? sample.cardName ?? null,
            rating: sample.overall ?? sample.rating ?? null,
            rarityName: sample.rarityName ?? null
          } : null,
          rawPreview: payload ? undefined : raw.slice(0, 500)
        });
      }

      if (url.pathname === "/v2/collect") {

        const startPage = Math.max(1, Math.floor(num(url.searchParams.get("page"), 1)));
        return json(await collectMarket(env, startPage, 5));

      }

      if (url.pathname === "/v2/mobile-captures" && (request.method === "GET" || request.method === "POST")) {
        if (request.method === "GET") {
          const data = await withDurableJsonCache(
            env, "captures/recent-v1.json", 120,
            () => mobileCaptures(request, env, "GET")
          );
          return json(data);
        }
        const data = await mobileCaptures(request, env, "POST");
        if (data.ok && data.saved > 0) {
          await invalidateEdgeCache("mobile-captures-v1");
          await deleteDurableCache(env, "captures/recent-v1.json");
        }
        return json(data);
      }

      if (url.pathname === "/v2/cards/batch" && request.method === "POST") {
        const rawBody = await request.text();
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawBody));
        const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
        const cachedRequest = new Request(request.url, {
          method: "POST",
          headers: request.headers,
          body: rawBody
        });
        const data = await withDurableJsonCache(
          env, "batch/" + hash + ".json", 1800,
          () => getCardsBatch(cachedRequest, env)
        );
        return json(data);
      }

      if (url.pathname === "/v2/cards") {

        return json(await getCards(url, env));

      }

      if (url.pathname === "/v2/card") {
        const cardId = String(url.searchParams.get("id") || "").replace(/[^0-9]/g, "");
        const result = await withDurableJsonCache(
          env, "cards/" + cardId + "/history-v1.json", 21600,
          () => getCard(url, env)
        );
        return json(result, result.ok ? 200 : 400);
      }

      if (url.pathname === "/v2/radar-diagnostics") {
        return json(await getRadarDiagnostics(env));
      }

      if (url.pathname === "/v2/analytics") {

        return json(await getAnalytics(env));

      }


// FC27 MARKET RADAR V2 - NOUVELLE ROUTE

if (url.pathname === "/v3/radar") {
  const cacheKey = "radar/v3-" + encodeURIComponent(url.searchParams.toString() || "default") + ".json";
  const result = await withDurableJsonCache(
    env, cacheKey, 900, () => getRadarV3(url, env)
  );
  return json(result, result.ok ? 200 : 400);
}

if (url.pathname === "/v2/radar-pro") {
  const cacheKey = "radar/pro-v2-" + encodeURIComponent(url.searchParams.toString() || "default") + ".json";
  const result = await withDurableJsonCache(
    env, cacheKey, 900, () => getRadarV2(url, env)
  );
  return json(result, result.ok ? 200 : 400);
}
      if (url.pathname === "/v2/radar") {
        const cacheKey = "radar/legacy-v2-" + encodeURIComponent(url.searchParams.toString() || "default") + ".json";
        const result = await withDurableJsonCache(
          env, cacheKey, 900, () => getRadar(url, env)
        );
        return json(result, result.ok ? 200 : 400);
      }

      if (url.pathname === "/v2/events") {

        return json(await getEvents(env));

      }

      return json({

        ok: false,

        error: "Route inconnue",

        path: url.pathname

      }, 404);

    } catch (error) {

      return json({

        ok: false,

        version: VERSION,

        error: error.message

      }, 500);

    }

  },

  async scheduled(controller, env, ctx) {

    // Rotation horaire des 100 pages du catalogue : chaque groupe de 20 pages
    // reçoit un nouveau snapshot toutes les 5 heures, au lieu de relire toujours
    // les pages 1 à 20. Cela permet de construire l'historique pour tout le catalogue.
    const hourSlot = Math.floor(Date.now() / 3600000);
    const startPage = ((hourSlot % 5) * 20) + 1;

    ctx.waitUntil(

      collectMarket(env, startPage, 20).catch(error => {

        console.error("FC27 Market Radar collection error:", error);

      })

    );

  }

};
