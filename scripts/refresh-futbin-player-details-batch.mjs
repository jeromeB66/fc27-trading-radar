import fs from "node:fs/promises";
const key=process.env.ANAKIN_API_KEY||"";
const raw=process.env.PLAYERS_JSON||"[]";
if(!key)throw new Error("Secret ANAKIN_API_KEY absent.");
const path="data/futbin-player-details.json";
let cache={capturedAt:null,creditsUsed:0,source:"Anakin Wire · FUTBIN FC27",playersById:{}};
try{cache=JSON.parse(await fs.readFile(path,"utf8"))}catch{}
cache.playersById=cache.playersById||{};
let players=JSON.parse(raw);
if(!Array.isArray(players))throw new Error("Liste de joueurs invalide.");
if(!players.length){
 const ranking=JSON.parse(await fs.readFile("data/futbin-pgp-rankings.json","utf8"));
 players=ranking.players
  // Priorité aux cartes spéciales pour alimenter d'abord le radar voulu.
  // Les Icônes passeront avant les Gold dès qu'un classement fiable sera disponible.
  .filter(p=>!cache.playersById[String(p.player_id)])
  .sort((a,b)=>{
   const priority={special:0,icon:1,gold:2};
   return (priority[a.requested_version]??3)-(priority[b.requested_version]??3);
  })
  .slice(0,20)
  .map(p=>({player_id:String(p.player_id),player_slug:String(p.player_url||"").split("/").filter(Boolean).pop()}));
 console.log("Mode automatique: prochaines fiches non récupérées",players.length);
}
if(!players.length){console.log("Toutes les fiches du classement sont déjà en cache.");process.exit(0);}
if(players.length>20)throw new Error("Maximum 20 fiches par lancement.");
const headers={"X-API-Key":key,"Content-Type":"application/json"};
async function json(r,label){const t=await r.text();let d;try{d=JSON.parse(t)}catch{throw Error(label+" réponse non JSON: "+t.slice(0,500))}if(!r.ok)throw Error(label+" HTTP "+r.status+": "+JSON.stringify(d).slice(0,800));return d}
let credits=0,ok=0;
const failed=[];
for(const p of players){
 try{
  if(!p.player_id||!p.player_slug)throw Error("player_id ou player_slug manquant.");
  console.log("Fiche",p.player_id,p.player_slug);
  const created=await json(await fetch("https://api.anakin.io/v1/wire/task",{method:"POST",headers,body:JSON.stringify({action_id:"act_futbin_com_player_detail_fc27",params:{game_year:"27",player_id:String(p.player_id),player_slug:String(p.player_slug)}}),signal:AbortSignal.timeout(60000)}),"Envoi");
  if(!created.job_id)throw Error("job_id absent.");
  let job=created;
  for(let i=0;i<240;i++){if(job.status==="completed"||job.status==="failed")break;await new Promise(r=>setTimeout(r,Math.min(10000,Math.max(2000,Number(job.retry_after_ms)||2000))));job=await json(await fetch("https://api.anakin.io/v1/wire/jobs/"+encodeURIComponent(created.job_id),{headers:{"X-API-Key":key},signal:AbortSignal.timeout(60000)}),"Lecture")}
  if(job.status!=="completed")throw Error(JSON.stringify(job.error||job).slice(0,700));
  const d=job.data?.data??job.data??job;
  if(!d.player_id)throw Error("Réponse sans player_id.");
  cache.playersById[String(d.player_id)]=d;credits+=Number(job.credits_used||0);ok++;
  console.log("OK",d.player_name,"· crédits",job.credits_used??"?");
 }catch(e){
  failed.push({player_id:String(p.player_id||""),player_slug:String(p.player_slug||""),error:String(e?.message||e).slice(0,700)});
  console.log("ERREUR fiche",p.player_id,":",String(e?.message||e).slice(0,700));
  // On continue le lot : une fiche lente ne doit plus bloquer les autres.
 }
}
if(ok>0){
 cache.capturedAt=new Date().toISOString();
 cache.creditsUsed=Number(cache.creditsUsed||0)+credits;
 await fs.writeFile(path,JSON.stringify(cache,null,2)+"\n");
}
console.log("Bilan:",ok,"fiches récupérées;",failed.length,"échec(s); crédits consommés:",credits);
if(failed.length)console.log("Fiches à retenter:",JSON.stringify(failed));
