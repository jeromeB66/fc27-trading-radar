import { mkdir, readFile, writeFile } from "node:fs/promises";

const API_KEY = process.env.ANAKIN_API_KEY || "";
const API = "https://api.anakin.io/v1/wire";
const ACTION = "act_futbin_com_pgp_rankings";
const PARAMS = {
  pages: 5,
  start_page: 1,
  game_year: "27",
  version: "gold",
  position: "LB,CB,RB,CAM,CM,CDM,RM,LM,ST,RW,LW",
  pos_type: "all",
  sort: "games_ps",
  order: "desc"
};

if (!API_KEY) throw new Error("Secret ANAKIN_API_KEY absent dans GitHub Actions.");
const headers = { "X-API-Key": API_KEY, "Content-Type": "application/json" };

async function readJson(response, label) {
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); }
  catch { throw new Error(label + " : réponse non JSON (" + response.status + "): " + raw.slice(0, 1000)); }
  if (!response.ok) throw new Error(label + " HTTP " + response.status + ": " + JSON.stringify(data).slice(0, 1500));
  return data;
}

console.log("Collecte des classements FUTBIN FC 27...");
const submitted = await readJson(await fetch(API + "/task", {
  method: "POST",
  headers,
  body: JSON.stringify({ action_id: ACTION, params: PARAMS }),
  signal: AbortSignal.timeout(60000)
}), "Envoi Anakin");

const jobId = submitted.job_id;
if (!jobId) throw new Error("Anakin n'a pas retourné de job_id: " + JSON.stringify(submitted).slice(0, 2000));
console.log("Tâche Anakin créée:", jobId);

let job = submitted;
for (let attempt = 0; attempt < 60; attempt++) {
  if (job.status === "completed" || job.status === "failed") break;
  await new Promise(resolve => setTimeout(resolve, 2000));
  job = await readJson(await fetch(API + "/jobs/" + encodeURIComponent(jobId), {
    headers: { "X-API-Key": API_KEY },
    signal: AbortSignal.timeout(60000)
  }), "Lecture du résultat");
}
if (job.status !== "completed") {
  throw new Error("Tâche Anakin échouée ou non terminée: " + JSON.stringify(job.error || job).slice(0, 2500));
}

const payload = job.data?.data ?? job.data ?? job;
const objects = [];
function walk(value) {
  if (Array.isArray(value)) value.forEach(walk);
  else if (value && typeof value === "object") {
    if (value.player_name && value.player_id != null) objects.push(value);
    Object.values(value).forEach(walk);
  }
}
walk(payload);

const unique = new Map();
for (const row of objects) {
  const key = [row.player_id, row.revision || "", row.rating || ""].join("|");
  if (!unique.has(key)) unique.set(key, row);
}
const players = [...unique.values()];
if (players.length < 10) {
  throw new Error("Résultat FUTBIN incomplet : seulement " + players.length + " joueurs reconnus. Publication annulée.");
}

const output = {
  schema: "fc27-futbin-pgp-rankings-v1",
  source: "FUTBIN via Anakin Wire",
  gameYear: "27",
  capturedAt: new Date().toISOString(),
  action: ACTION,
  parameters: PARAMS,
  creditsUsed: job.credits_used ?? null,
  playerCount: players.length,
  warning: "Prix FUTBIN de référence, pas des annonces EA PS5 en direct. Vérifier le marché en jeu avant achat.",
  players
};

await mkdir("data", { recursive: true });
const target = "data/futbin-pgp-rankings.json";
let previous = null;
try { previous = JSON.parse(await readFile(target, "utf8")); } catch {}
await writeFile(target, JSON.stringify(output));
console.log("Publication terminée :", players.length, "joueurs ; crédits Anakin :", output.creditsUsed);
console.log("Exemples :", JSON.stringify(players.slice(0, 3)));
