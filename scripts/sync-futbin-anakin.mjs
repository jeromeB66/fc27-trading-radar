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

async function collectVersion(version) {
  const params = { ...PARAMS, version };
  for (let attempt = 1; attempt <= 3; attempt++) {
    console.log("Collecte FUTBIN FC 27 · filtre", version, "· essai", attempt, "/ 3");
    const submitted = await readJson(await fetch(API + "/task", {
      method: "POST",
      headers,
      body: JSON.stringify({ action_id: ACTION, params }),
      signal: AbortSignal.timeout(60000)
    }), "Envoi Anakin (" + version + ")");
    const jobId = submitted.job_id;
    if (!jobId) throw new Error("Anakin n'a pas retourné de job_id: " + JSON.stringify(submitted).slice(0, 1000));
    let job = submitted;
    for (let poll = 0; poll < 60; poll++) {
      if (job.status === "completed" || job.status === "failed") break;
      await new Promise(resolve => setTimeout(resolve, 2000));
      job = await readJson(await fetch(API + "/jobs/" + encodeURIComponent(jobId), {
        headers: { "X-API-Key": API_KEY },
        signal: AbortSignal.timeout(60000)
      }), "Lecture du résultat (" + version + ")");
    }
    if (job.status !== "completed") {
      const failure = JSON.stringify(job.error || job);
      const blocked = /BLOCKED|blocked_by_site|auth_expired/i.test(failure);
      if (blocked && attempt < 3) {
        const match = failure.match(/retry_after_seconds[^0-9]*(\d+)/i);
        const wait = Math.max(65, Number(match?.[1] || 60) + 5);
        console.warn("FUTBIN bloque temporairement", version, "· nouvelle tentative dans", wait, "secondes.");
        await new Promise(resolve => setTimeout(resolve, wait * 1000));
        continue;
      }
      throw new Error("Collecte " + version + " non terminée: " + failure.slice(0, 1200));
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
      if (!unique.has(key)) unique.set(key, { ...row, requested_version: version });
    }
    if (!unique.size) throw new Error("Le filtre " + version + " a répondu sans carte exploitable.");
    const rows = [...unique.values()];
    // Ne jamais étiqueter comme spéciale ou icône une carte Gold simplement
    // parce que l'API a accepté le paramètre. Exiger une révision/type explicite.
    const verified = version === "gold" ? rows : rows.filter(row => {
      const identity = [row.revision, row.card_type, row.card_name, row.rarity, row.version]
        .filter(Boolean).join(" ").toLowerCase();
      if (version === "icon") return /icon|ic[oô]ne/.test(identity);
      return identity && !/^normal$/.test(String(row.revision || "").trim().toLowerCase())
        && !/\bgold\b/.test(identity) && !/\bnormal\b/.test(identity);
    });
    if (version !== "gold" && verified.length < 10) {
      throw new Error("Filtre " + version + " non validé : " + verified.length +
        " cartes avec un type/révision explicite sur " + rows.length +
        ". FUTBIN/Anakin semble avoir ignoré le filtre ; données non publiées pour éviter les faux positifs.");
    }
    console.log("Filtre", version, ":", verified.length, "cartes validées.");
    return { players: verified, creditsUsed: job.credits_used ?? null, params };
  }
  throw new Error("Collecte " + version + " abandonnée après 3 essais.");
}

const results = {};
const failures = {};
for (const version of ["gold", "special", "icon"]) {
  try {
    results[version] = await collectVersion(version);
  } catch (error) {
    failures[version] = String(error?.message || error);
    console.warn("Filtre", version, "indisponible :", failures[version]);
  }
}
if (!results.gold || results.gold.players.length < 10) {
  throw new Error("Résultat Gold incomplet : publication annulée. " + (failures.gold || ""));
}
const allPlayers = Object.values(results).flatMap(result => result.players);
const unique = new Map();
for (const row of allPlayers) {
  const key = [row.player_id, row.revision || "", row.rating || "", row.requested_version].join("|");
  if (!unique.has(key)) unique.set(key, row);
}
const players = [...unique.values()];
const goldPlayers = results.gold.players;
const output = {
  schema: "fc27-futbin-pgp-rankings-v2",
  source: "FUTBIN via Anakin Wire",
  gameYear: "27",
  capturedAt: new Date().toISOString(),
  action: ACTION,
  parameters: PARAMS,
  availableVersions: Object.keys(results),
  failedVersions: failures,
  rankingsByVersion: Object.fromEntries(Object.entries(results).map(([version, result]) => [version, result.players])),
  creditsUsed: Object.values(results).reduce((sum, result) => sum + Number(result.creditsUsed || 0), 0),
  playerCount: players.length,
  goldPlayerCount: goldPlayers.length,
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
