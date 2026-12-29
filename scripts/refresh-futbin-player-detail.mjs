const fs = await import("node:fs/promises");
const API_KEY=process.env.ANAKIN_API_KEY||"";
const playerId=process.env.PLAYER_ID||"";
const playerSlug=process.env.PLAYER_SLUG||"";
if(!API_KEY) throw new Error("Secret ANAKIN_API_KEY absent.");
if(!playerId||!playerSlug) throw new Error("PLAYER_ID et PLAYER_SLUG requis.");
const headers={"X-API-Key":API_KEY,"Content-Type":"application/json"};
async function json(r,label){const t=await r.text();let d;try{d=JSON.parse(t)}catch{throw Error(label+" réponse non JSON: "+t.slice(0,800))}if(!r.ok)throw Error(label+" HTTP "+r.status+": "+JSON.stringify(d).slice(0,1200));return d}
const params={game_year:"27",player_id:playerId,player_slug:playerSlug};
console.log("Récupération FUTBIN FC27",params);
const created=await json(await fetch("https://api.anakin.io/v1/wire/task",{method:"POST",headers,body:JSON.stringify({action_id:"act_futbin_com_player_detail_fc27",params}),signal:AbortSignal.timeout(60000)}),"Envoi");
if(!created.job_id)throw Error("job_id absent: "+JSON.stringify(created).slice(0,1000));
let job=created;
for(let i=0;i<240;i++){if(job.status==="completed"||job.status==="failed")break;await new Promise(r=>setTimeout(r,Math.min(10000,Math.max(2000,Number(job.retry_after_ms)||2000))));job=await json(await fetch("https://api.anakin.io/v1/wire/jobs/"+encodeURIComponent(created.job_id),{headers:{"X-API-Key":API_KEY},signal:AbortSignal.timeout(60000)}),"Lecture");if(i%10===0)console.log("Traitement",i+1,"/ 240",job.status)}
if(job.status!=="completed")throw Error("Action non terminée: "+JSON.stringify(job.error||job).slice(0,1500));
const result=job.data?.data??job.data??job;
if(!result.player_id)throw Error("Réponse FUTBIN sans player_id: "+JSON.stringify(result).slice(0,1000));
const path="data/futbin-player-details.json";
let cache={capturedAt:null,creditsUsed:0,source:"Anakin Wire · FUTBIN FC27",playersById:{}};
try{cache=JSON.parse(await fs.readFile(path,"utf8"))}catch{}
cache.playersById=cache.playersById||{};
cache.playersById[String(result.player_id)]=result;
cache.capturedAt=new Date().toISOString();
cache.creditsUsed=Number(cache.creditsUsed||0)+Number(job.credits_used||0);
await fs.writeFile(path,JSON.stringify(cache,null,2)+"\n");
console.log("Fiche enregistrée:",result.player_name,"· crédits:",job.credits_used??"inconnu");
