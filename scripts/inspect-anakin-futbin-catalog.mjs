const key=process.env.ANAKIN_API_KEY||"";
const headers=key?{"X-API-Key":key}: {};
const url="https://api.anakin.io/v1/wire/catalog/futbin-com";
const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000)});
const raw=await r.text();
console.log("HTTP",r.status,"content-type",r.headers.get("content-type"));
let d;try{d=JSON.parse(raw)}catch{throw Error("Réponse non JSON: "+raw.slice(0,1000))}
if(!r.ok)throw Error(JSON.stringify(d).slice(0,2000));
const actions=d.actions||d.catalog?.actions||[];
const wanted=actions.filter(a=>/player_detail|pgp_rankings|chemistry_links|player_reviews|market_player_listing|player_search_autocomplete/i.test(JSON.stringify(a)));
console.log("Catalogue:",d.slug||d.name||"futbin","actions:",actions.length);
console.log(JSON.stringify(wanted,null,2));
await (await import("node:fs/promises")).mkdir("data",{recursive:true});
await (await import("node:fs/promises")).writeFile("data/anakin-futbin-catalog-inspection.json",JSON.stringify({capturedAt:new Date().toISOString(),catalog:d,wanted},null,2));
