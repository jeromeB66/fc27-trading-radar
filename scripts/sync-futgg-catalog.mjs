import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// Re-run the optional catalogue sync on the next push so a newly added repository secret is picked up.
const API = "https://api.crawlora.net/api/v1/futgg/fc27/players";
const OUT = "data/futgg-catalog.json";
const KEY = process.env.CRAWLORA_API_KEY;

// Refresh the metadata catalogue weekly; price references have their own 6-hour schedule.
try {
  const existing = JSON.parse(await readFile(OUT, "utf8"));
  const ageMs = Date.now() - Date.parse(existing.capturedAt || "");
  if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 7 * 24 * 60 * 60 * 1000) {
    console.log(`Catalogue is fresh (${existing.cardCount} cards, ${existing.capturedAt}); weekly refresh not due.`);
    process.exit(0);
  }
} catch {}

if (!KEY) {
  console.log("CRAWLORA_API_KEY absent: catalogue sync skipped. No paid service or billing is activated.");
  process.exit(0);
}

const bands = [
  [70, 79],
  [80, 84],
  [85, 89],
  [90, 99],
];
const MAX_PAGES_PER_BAND = 4;
const cards = new Map();

// Crawlora Free allows 5 requests/minute. Keep a safe 12.5s gap between calls.
let nextRequestAt = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchPage(min, max, page) {
  const waitMs = Math.max(0, nextRequestAt - Date.now());
  if (waitMs) await sleep(waitMs);
  nextRequestAt = Date.now() + 12_500;
  const url = new URL(API);
  url.searchParams.set("overall__gte", String(min));
  url.searchParams.set("overall__lte", String(max));
  url.searchParams.set("show_holographics", "true");
  url.searchParams.set("page", String(page));
  url.searchParams.set("count", "100");

  let response;
  for (let attempt = 1; attempt <= 4; attempt++) {
    response = await fetch(url, {
      headers: { "x-api-key": KEY, accept: "application/json" },
      signal: AbortSignal.timeout(30000),
    });
    if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 4) break;
    const retryAfter = Number(response.headers.get("retry-after"));
    const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : attempt * 5000;
    console.log(`Temporary Crawlora HTTP ${response.status}; retry ${attempt}/3 in ${delay}ms.`);
    await sleep(delay);
  }
  if (!response.ok) {
    const body = (await response.text()).slice(0, 500);
    throw new Error(`Crawlora HTTP ${response.status} for OVR ${min}-${max}, page ${page}: ${body}`);
  }
  const json = await response.json();
  const payload = json?.data;
  const rows = payload?.data;
  if (!Array.isArray(rows)) {
    throw new Error(`Unexpected Crawlora response for OVR ${min}-${max}, page ${page}`);
  }
  return { rows, next: payload.next, currentPage: payload.currentPage, total: payload.total };
}

for (const [min, max] of bands) {
  let page = 1;
  let pages = 0;
  while (true) {
    const result = await fetchPage(min, max, page);
    pages++;
    for (const raw of result.rows) {
      const eaId = Number(raw.eaId);
      const overall = Number(raw.overall);
      const name = String(raw.commonName || raw.cardName || "").trim();
      if (!Number.isSafeInteger(eaId) || eaId <= 0 || !Number.isFinite(overall) || !name) continue;
      cards.set(eaId, {
        eaId,
        name,
        cardName: raw.cardName ?? null,
        rating: overall,
        rarityName: raw.rarityName ?? null,
        rarityEaId: raw.rarityEaId ?? null,
        position: raw.position ?? null,
        isEvolutionPlayerItem: raw.isEvolutionPlayerItem === true,
        isProvisional: raw.isProvisional === true,
        basePlayerEaId: raw.basePlayerEaId ?? null,
        url: raw.url ?? null,
        cardImageUrl: raw.cardImageUrl ?? null,
      });
    }
    if (result.rows.length === 0 || result.next == null || result.next === false) break;
    if (pages >= MAX_PAGES_PER_BAND) {
      console.log(`OVR ${min}-${max}: capped at ${MAX_PAGES_PER_BAND} pages to keep the free sync short and stable.`);
      break;
    }
    page++;
  }
  console.log(`OVR ${min}-${max}: ${pages} page(s)`);
}

if (cards.size < 500) {
  throw new Error(`Catalogue validation failed: only ${cards.size} cards found (minimum 500)`);
}

const output = {
  schema: "fc27-futgg-card-catalog-v1",
  source: "FUT.GG FC27 player catalogue via Crawlora free API tier",
  sourceUrl: "https://www.fut.gg/",
  capturedAt: new Date().toISOString(),
  cardCount: cards.size,
  idField: "eaId",
  warning: "Card metadata only. Market prices are loaded separately from the FUT.GG PS5 dynamic price feed.",
  cardsByEaId: Object.fromEntries([...cards.entries()].sort((a, b) => a[0] - b[0])),
};

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(output));
console.log(`Published ${output.cardCount} card metadata records to ${OUT}`);