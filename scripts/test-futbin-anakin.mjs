const EA_ID = "67349697";
const PLAYER_NAME = "Moukoko";
const BASE = "https://www.futbin.com";
const ANAKIN = "https://api.anakin.io/v1/url-scraper/scrape";
const API_KEY = process.env.ANAKIN_API_KEY || "";

async function scrape(url) {
  const response = await fetch(ANAKIN, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(API_KEY ? { "X-API-Key": API_KEY } : {}),
    },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(60000),
  });
  const body = await response.json();
  if (!response.ok || body.status === "failed") {
    throw new Error(`Anakin HTTP ${response.status}: ${JSON.stringify(body).slice(0, 900)}`);
  }
  return body;
}

function stringsDeep(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach(v => stringsDeep(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach(v => stringsDeep(v, out));
  return out;
}

function objectsDeep(value, out = []) {
  if (Array.isArray(value)) value.forEach(v => objectsDeep(v, out));
  else if (value && typeof value === "object") {
    out.push(value);
    Object.values(value).forEach(v => objectsDeep(v, out));
  }
  return out;
}

function findPlayerId(payload) {
  const strings = stringsDeep(payload);
  const candidates = [];
  for (const s of strings) {
    for (const match of s.matchAll(/(?:\/players\/|player\/|\b)(\d{4,9})(?:\.png|\/|\b)/g)) {
      if (match[1] !== EA_ID) candidates.push(match[1]);
    }
  }
  const objects = objectsDeep(payload);
  for (const obj of objects) {
    const serialized = JSON.stringify(obj);
    if (!serialized.includes(EA_ID)) continue;
    const id = obj.id ?? obj.player_id ?? obj.futbin_id;
    if (id != null && String(id) !== EA_ID) return String(id);
  }
  // Prefer IDs attached to objects whose name/rating resembles the requested card.
  for (const obj of objects) {
    const serialized = JSON.stringify(obj).toLowerCase();
    if (serialized.includes("moukoko") && (obj.id || obj.player_id)) {
      const id = String(obj.id ?? obj.player_id);
      if (id !== EA_ID) return id;
    }
  }
  return candidates[0] ?? null;
}

function findSeries(value, depth = 0) {
  if (depth > 8 || value == null) return null;
  if (Array.isArray(value)) {
    const pairs = value.filter(x => Array.isArray(x) && x.length >= 2 && Number.isFinite(Number(x[0])) && Number(x[1]) > 0);
    if (pairs.length >= 2) return pairs;
    for (const child of value) { const found = findSeries(child, depth + 1); if (found) return found; }
  } else if (typeof value === "object") {
    for (const child of Object.values(value)) { const found = findSeries(child, depth + 1); if (found) return found; }
  } else if (typeof value === "string") {
    try { return findSeries(JSON.parse(value), depth + 1); } catch {}
  }
  return null;
}

if (!API_KEY) throw new Error("Secret ANAKIN_API_KEY absent dans GitHub Actions.");
console.log("1/3 Recherche FUTBIN via Anakin avec clé privée...");
const searchUrl = new URL("/search", BASE);
searchUrl.searchParams.set("year", "27");
searchUrl.searchParams.set("term", PLAYER_NAME);
const search = await scrape(searchUrl.toString());
console.log("Réponse Anakin recherche:", JSON.stringify({
  status: search.status,
  keys: Object.keys(search),
  credits: search.trial?.remaining_credits ?? null,
  preview: stringsDeep(search).slice(0, 3).map(s => s.slice(0, 250))
}));
const futbinId = findPlayerId(search);
if (!futbinId) {
  throw new Error("Recherche reçue mais ID FUTBIN introuvable pour EA ID " + EA_ID + ". Réponse brute: " + JSON.stringify(search).slice(0, 2500));
}
console.log("2/3 ID FUTBIN candidat:", futbinId, "| EA ID recherché:", EA_ID);
const graphUrl = new URL("/27/playerGraph", BASE);
graphUrl.searchParams.set("type", "daily_graph");
graphUrl.searchParams.set("year", "27");
graphUrl.searchParams.set("player", futbinId);
const graph = await scrape(graphUrl.toString());
const series = findSeries(graph);
if (!series) {
  throw new Error("ID trouvé mais aucune série de courbe exploitable. Réponse: " + JSON.stringify(graph).slice(0, 2500));
}
const points = series.map(([t, p]) => ({ timestamp: Number(t), price: Number(String(p).replace(/[, ]/g, "")) }))
  .filter(p => Number.isFinite(p.timestamp) && p.price > 0).sort((a,b)=>a.timestamp-b.timestamp);
if (points.length < 2) throw new Error("Courbe reçue mais moins de deux points valides.");
console.log("3/3 SUCCÈS COURBE:", JSON.stringify({
  player: PLAYER_NAME,
  eaResourceId: EA_ID,
  futbinId,
  points: points.length,
  first: points[0],
  last: points.at(-1),
  sample: points.slice(-5),
  anakinCreditsLeft: graph.trial?.remaining_credits ?? search.trial?.remaining_credits ?? "non communiqué"
}, null, 2));
