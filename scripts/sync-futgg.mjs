import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const base = "https://r2.fut.gg/27/";
const headers = {
  accept: "application/json",
  referer: "https://www.fut.gg/",
  "user-agent": "FC27-Trading-Radar/1.0 (public price reference sync)"
};

async function getJson(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

const manifest = await getJson(base + "manifest.json");
const version = manifest?._version;
const indexHash = manifest?.["player-prices-index"];
const pricesHash = manifest?.["player-prices-ps5-dyn"];
if (!version || !indexHash || !pricesHash) {
  throw new Error("FUT.GG manifest missing index or PS5 dynamic dataset.");
}

const indexUrl = base + `player-prices-index.v${version}.${indexHash}.json`;
const pricesUrl = base + `player-prices-ps5-dyn.v${version}.${pricesHash}.json`;
const [index, feed] = await Promise.all([getJson(indexUrl), getJson(pricesUrl)]);
const deltas = index?.d;
const values = feed?.p;
const statuses = feed?.s;
const firstId = Number(index?.id0);

if (!Number.isSafeInteger(firstId) || firstId <= 0 ||
    !Array.isArray(deltas) || !Array.isArray(values) ||
    !Array.isArray(statuses) || deltas.length + 1 !== values.length ||
    statuses.length !== values.length || values.length < 5000) {
  throw new Error("Invalid FUT.GG PS5 feed structure; refusing to publish.");
}

const pricesByEaId = {};
let eaId = firstId;
for (let i = 0; i < values.length; i++) {
  if (i > 0) {
    const delta = Number(deltas[i - 1]);
    if (!Number.isSafeInteger(delta) || delta <= 0) {
      throw new Error(`Invalid EA ID delta at index ${i}.`);
    }
    eaId += delta;
  }
  const status = Number(statuses[i]);
  const price = Number(values[i]);
  if (status === 0 && Number.isFinite(price) && price > 0) {
    pricesByEaId[String(eaId)] = Math.round(price);
  }
}
const count = Object.keys(pricesByEaId).length;
if (count < 1000) throw new Error(`Only ${count} valid PS5 prices; refusing to publish.`);

const capturedAt = new Date().toISOString();
const payload = {
  schema: "fc27-futgg-ps5-reference-v1",
  source: "FUT.GG PS5 Dynamic",
  sourceUrl: "https://www.fut.gg/",
  capturedAt,
  datasetVersion: String(version),
  pricedCards: count,
  warning: "Reference prices only; these are not live EA market listings.",
  pricesByEaId
};

await mkdir("data", { recursive: true });
const target = "data/futgg-ps5.json";

// Keep timestamped snapshots so the radar can build a real reference history.
// This is historical FUT.GG reference data, not a feed of live EA listings.
const historyDir = "data/history";
await mkdir(historyDir, { recursive: true });
const snapshotName = capturedAt.replace(/[:.]/g, "-") + ".json";
await writeFile(
  `${historyDir}/${snapshotName}`,
  JSON.stringify({
    schema: "fc27-futgg-ps5-snapshot-v1",
    capturedAt,
    datasetVersion: String(version),
    pricedCards: count,
    pricesByEaId
  })
);

// Retain seven days of snapshots (up to 28 runs at the 6-hour schedule).
const { readdir, unlink } = await import("node:fs/promises");
const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
for (const name of await readdir(historyDir)) {
  if (!name.endsWith(".json")) continue;
  const stamp = name.replace(/\.json$/, "").replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, "T$1:$2:$3.$4Z");
  const time = Date.parse(stamp);
  if (Number.isFinite(time) && time < cutoff) await unlink(`${historyDir}/${name}`);
}
// Build a compact per-card history for the radar (catalogue cards only).
// This is our own series of FUT.GG PS5 reference snapshots, not EA live sales.
let catalogueIds = null;
try {
  const catalogue = JSON.parse(await readFile("data/futgg-catalog.json", "utf8"));
  if (catalogue?.cardsByEaId) catalogueIds = new Set(Object.keys(catalogue.cardsByEaId));
} catch {}
const historyFiles = (await readdir(historyDir))
  .filter(name => name.endsWith(".json"))
  .sort();
const historySnapshots = [];
for (const name of historyFiles) {
  try {
    const snap = JSON.parse(await readFile(`${historyDir}/${name}`, "utf8"));
    const compact = {};
    for (const [id, value] of Object.entries(snap.pricesByEaId || {})) {
      if ((!catalogueIds || catalogueIds.has(id)) && Number(value) > 0) compact[id] = Number(value);
    }
    historySnapshots.push({ capturedAt: snap.capturedAt, pricesByEaId: compact });
  } catch (error) {
    console.warn(`Skipping invalid history snapshot ${name}: ${error.message}`);
  }
}
await writeFile("data/futgg-history.json", JSON.stringify({
  schema: "fc27-futgg-ps5-history-v1",
  source: "FUT.GG PS5 reference snapshots",
  snapshots: historySnapshots
}));

let previous = null;
try { previous = JSON.parse(await readFile(target, "utf8")); } catch {}
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
if (previous && previous.datasetVersion === payload.datasetVersion &&
    digest(previous.pricesByEaId) === digest(payload.pricesByEaId)) {
  console.log(`No price changes: ${count} valid PS5 reference prices, version ${version}.`);
} else {
  await writeFile(target, JSON.stringify(payload));
  console.log(`Published ${count} PS5 reference prices, version ${version}.`);
}