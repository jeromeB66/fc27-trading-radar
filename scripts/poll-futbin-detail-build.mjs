const key=process.env.ANAKIN_API_KEY;
const id="3e2fcfb6-8133-4c77-97aa-70867d843676";
if(!key) throw new Error("ANAKIN_API_KEY missing");
const url="https://api.anakin.io/v1/wire/build-requests/"+id;
async function getBuild(){const r=await fetch(url,{headers:{"X-API-Key":key},signal:AbortSignal.timeout(30000)});const raw=await r.text();let d;try{d=JSON.parse(raw)}catch{throw new Error("Non-JSON "+r.status+" "+raw.slice(0,1000))}if(!r.ok)throw new Error("GET HTTP "+r.status+" "+JSON.stringify(d).slice(0,2000));return d;}
async function answerPending(d){const q=d.pending_input;if(!q)return d;let answer;if(q.kind==="choice"){answer=q.options?.find(x=>/skip this step and carry on/i.test(x))||q.options?.[0];}else if(q.kind==="text"){answer="Continue the browser exploration by scrolling the page down in several moderate increments, waiting for content to load after each scroll. Reach the player stats and price chart sections, extract the visible FC 27 player details and platform prices, then finish the action. Do not remain stuck on scrolling; use page navigation or targeted section selection if available.";}else{return d;}if(!answer)return d;const rr=await fetch(url+"/input",{method:"POST",headers:{"X-API-Key":key,"Content-Type":"application/json"},body:JSON.stringify({input_id:q.id,answer}),signal:AbortSignal.timeout(30000)});const t=await rr.text();let x;try{x=JSON.parse(t)}catch{throw new Error("Input response "+rr.status+" "+t.slice(0,1000))}if(!rr.ok)throw new Error("Input HTTP "+rr.status+" "+JSON.stringify(x));console.log("Answered pending input",q.kind,JSON.stringify(x));return await getBuild();}
let last;
for(let i=0;i<30;i++){
 let d=await getBuild();
 d=await answerPending(d);
 last=d; console.log("Poll",i+1,JSON.stringify(d));
 const b=d.build_request||d;
 if(["success","partial","failed"].includes(b.status)) break;
 await new Promise(resolve=>setTimeout(resolve,10000));
}
await (await import("node:fs/promises")).mkdir("data",{recursive:true});
await (await import("node:fs/promises")).writeFile("data/anakin-futbin-detail-build-status.json",JSON.stringify({checkedAt:new Date().toISOString(),response:last},null,2));
