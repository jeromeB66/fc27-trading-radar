const key=process.env.ANAKIN_API_KEY;
if(!key) throw new Error("ANAKIN_API_KEY missing");
const body={
  website_url:"https://futbin.com/27/player/69/pedro-gonzalez-lopez",
  goal:"Create a reliable read-only FC 27 FUTBIN player detail action. Input: game_year (normally 27), player_id (numeric FUTBIN player id), player_slug (slug from FUTBIN). Open the canonical player page https://www.futbin.com/{game_year}/player/{player_id}/{player_slug} with a real browser-rendered session. Return structured JSON containing player name, rating, card version, positions, club, league, nation, player stats, platform-specific current price tiers and price range when displayed. Preserve source values and clearly mark fields unavailable; never invent prices. The action must work for different FC 27 players, not only the example Pedri page. If FUTBIN blocks access, return an explicit blocked_by_site error instead of fabricated data.",
  actions:["player_detail_fc27: Fetch the full FC 27 FUTBIN player card details, stats and platform price tiers for a supplied player id and slug"],
  catalog_id:"ec7cb81c-7fd3-42ad-b66d-780b4f46ac4d",
  force:true
};
const r=await fetch("https://api.anakin.io/v1/wire/build-request",{method:"POST",headers:{"X-API-Key":key,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
const raw=await r.text(); let d; try{d=JSON.parse(raw)}catch{throw new Error("Non-JSON response "+r.status+" "+raw.slice(0,1000))}
console.log("HTTP",r.status);
console.log(JSON.stringify(d,null,2));
if(!r.ok) throw new Error("Build request rejected");
await (await import("node:fs/promises")).mkdir("data",{recursive:true});
await (await import("node:fs/promises")).writeFile("data/anakin-futbin-detail-rebuild.json",JSON.stringify({capturedAt:new Date().toISOString(),response:d},null,2));
