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
  try { data = JSON.parse(raw); } catch {
    throw new Error(label + " : réponse non JSON (" + response.status + "): " + raw.slice(0, 1000));
  }
  if (!response.ok) throw new Error(label + " HTTP " + response.status + ": " + JSON.stringify(data).slice(0, 1500));
  return data;
}

console.log("Envoi de l'action FUTBIN PGP Rankings...");
console.log("Paramètres:", JSON.stringify(PARAMS));
const submitted = await readJson(await fetch(API + "/task", {
  method: "POST",
  headers,
  body: JSON.stringify({ action_id: ACTION, params: PARAMS }),
  signal: AbortSignal.timeout(60000)
}), "Envoi Anakin");

const jobId = submitted.job_id;
if (!jobId) throw new Error("Anakin n'a pas retourné de job_id: " + JSON.stringify(submitted).slice(0, 2000));
console.log("Tâche créée:", jobId, "| statut:", submitted.status);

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
  const detail = job.error?.message || JSON.stringify(job);
  throw new Error("Tâche Anakin non terminée ou échouée: " + detail.slice(0, 2500));
}

const payload = job.data?.data ?? job.data ?? job;
function walk(value, out = []) {
  if (Array.isArray(value)) value.forEach(v => walk(v, out));
  else if (value && typeof value === "object") {
    out.push(value);
    Object.values(value).forEach(v => walk(v, out));
  }
  return out;
}
const rows = walk(payload);
const playerRows = rows.filter(row =>
  row && typeof row === "object" &&
  (row.player_name || row.name || row.player || row.rating || row.games_ps)
);
console.log("SUCCÈS : données FUTBIN PGP Rankings reçues.");
console.log(JSON.stringify({
  status: job.status,
  creditsUsed: job.credits_used ?? null,
  topLevelKeys: Object.keys(payload ?? {}),
  candidatePlayerObjects: playerRows.slice(0, 20),
  sample: playerRows.length ? undefined : JSON.stringify(payload).slice(0, 10000)
}, null, 2));
