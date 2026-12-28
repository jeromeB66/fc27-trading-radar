const url = "https://www.futbin.com/27/playerGraph?type=daily_graph&year=27&player=69&set_id=";
console.log("Test de la courbe quotidienne FUTBIN pour Pedri (ID 69)...");
const response = await fetch(url, {
  headers: {
    "User-Agent": "Mozilla/5.0 (compatible; FC27TradingRadar/1.0)",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://www.futbin.com/27/player/69/pedro-gonzalez-lopez"
  },
  signal: AbortSignal.timeout(20000)
});
const body = await response.text();
console.log("HTTP:", response.status);
console.log("Content-Type:", response.headers.get("content-type"));
console.log("Taille:", body.length);
console.log("Début réponse:", body.slice(0, 2500));
if (!response.ok) throw new Error("FUTBIN a répondu HTTP " + response.status);
let parsed;
try { parsed = JSON.parse(body); } catch { throw new Error("Réponse non JSON (probable page anti-bot): " + body.slice(0,500)); }
const fs = await import("node:fs/promises");
await fs.mkdir("data", {recursive:true});
await fs.writeFile("data/futbin-graph-test.json", JSON.stringify({
  capturedAt:new Date().toISOString(), player:"Pedri", playerId:69,
  endpoint:"playerGraph daily_graph", response:parsed
}, null, 2));
console.log("Courbe JSON enregistrée.");
