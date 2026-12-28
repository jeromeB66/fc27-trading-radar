const API_KEY = process.env.ANAKIN_API_KEY || "";
const API = "https://api.anakin.io/v1/wire";
const ACTION = "act_futbin_com_market_player_listing";
const PLAYER = "Moukoko";

if (!API_KEY) throw new Error("Secret ANAKIN_API_KEY absent dans GitHub Actions.");

const headers = { "X-API-Key": API_KEY, "Content-Type": "application/json" };

async function readJson(response, label) {
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error(label + " : réponse non JSON (" + response.status + "): " + raw.slice(0, 1000)); }
  if (!response.ok) throw new Error(label + " HTTP " + response.status + ": " + JSON.stringify(data).slice(0, 1500));
  return data;
}

console.log("1/2 Envoi de l'action FUTBIN Market Player Listing (1 crédit annoncé)...");
const submitted = await readJson(await fetch(API + "/task", {
  method: "POST",
  headers,
  body: JSON.stringify({ action_id: ACTION, params: {} }),
  signal: AbortSignal.timeout(60000)
}), "Envoi Anakin");

const jobId = submitted.job_id;
if (!jobId) throw new Error("Anakin n'a pas retourné de job_id: " + JSON.stringify(submitted).slice(0, 2000));
console.log("Tâche créée:", jobId, "| statut:", submitted.status);

let job = submitted;
for (let attempt = 0; attempt < 30; attempt++) {
  if (job.status === "completed" || job.status === "failed") break;
  await new Promise(resolve => setTimeout(resolve, 2000));
  job = await readJson(await fetch(API + "/jobs/" + encodeURIComponent(jobId), {
    headers: { "X-API-Key": API_KEY },
    signal: AbortSignal.timeout(60000)
  }), "Lecture du résultat");
}
if (job.status !== "completed") {
  throw new Error("Tâche Anakin non terminée ou échouée: " + JSON.stringify(job).slice(0, 2500));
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
const matches = rows.filter(row => JSON.stringify(row).toLowerCase().includes(PLAYER.toLowerCase()));
console.log("2/2 SUCCÈS : données FUTBIN reçues.");
console.log(JSON.stringify({
  status: job.status,
  creditsUsed: job.credits_used ?? null,
  resultStatus: job.data?.status ?? null,
  topLevelKeys: Object.keys(payload ?? {}),
  matchingMoukokoObjects: matches.slice(0, 5),
  sample: matches.length ? undefined : JSON.stringify(payload).slice(0, 5000)
}, null, 2));
