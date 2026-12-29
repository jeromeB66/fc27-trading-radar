const API_KEY=process.env.ANAKIN_API_KEY||"";
if(!API_KEY) throw new Error("Secret ANAKIN_API_KEY absent.");
const headers={"X-API-Key":API_KEY,"Content-Type":"application/json"};
async function json(r,label){const t=await r.text();let d;try{d=JSON.parse(t)}catch{throw Error(label+" réponse non JSON: "+t.slice(0,800))}if(!r.ok)throw Error(label+" HTTP "+r.status+": "+JSON.stringify(d).slice(0,1200));return d}
const action="act_futbin_com_player_detail_fc27";
const params={game_year:"27",player_id:"6",player_slug:"aitana-bonmati-conca"};
console.log("Test détail FUTBIN FC27 pour",params.player_slug,"...");
const created=await json(await fetch("https://api.anakin.io/v1/wire/task",{method:"POST",headers,body:JSON.stringify({action_id:action,params}),signal:AbortSignal.timeout(60000)}),"Envoi");
if(!created.job_id)throw Error("job_id absent: "+JSON.stringify(created).slice(0,1000));
let job=created;
for(let i=0;i<240;i++){if(job.status==="completed"||job.status==="failed")break;const wait=Math.min(10000,Math.max(2000,Number(job.retry_after_ms)||2000));await new Promise(r=>setTimeout(r,wait));job=await json(await fetch("https://api.anakin.io/v1/wire/jobs/"+encodeURIComponent(created.job_id),{headers:{"X-API-Key":API_KEY},signal:AbortSignal.timeout(60000)}),"Lecture");if(i%10===0)console.log("Traitement toujours en cours",i+1,"/ 240",job.status)}
if(job.status!=="completed")throw Error("Action non terminée après 240 vérifications : "+JSON.stringify(job.error||job).slice(0,1500));
const out={testedAt:new Date().toISOString(),action,params,creditsUsed:job.credits_used??null,result:job.data?.data??job.data??job};
await (await import("node:fs/promises")).mkdir("data",{recursive:true});
await (await import("node:fs/promises")).writeFile("data/futbin-player-detail-test.json",JSON.stringify(out,null,2));
console.log("Détail reçu ; crédits:",out.creditsUsed);
console.log("Champs:",Object.keys(out.result||{}));
console.log("Extrait:",JSON.stringify(out.result).slice(0,5000));
