const key=process.env.ANAKIN_API_KEY;
const id="3e2fcfb6-8133-4c77-97aa-70867d843676";
if(!key) throw new Error("ANAKIN_API_KEY missing");
const url="https://api.anakin.io/v1/wire/build-requests/"+id;
let last;
for(let i=0;i<30;i++){
 const r=await fetch(url,{headers:{"X-API-Key":key},signal:AbortSignal.timeout(30000)});
 const raw=await r.text(); let d; try{d=JSON.parse(raw)}catch{throw new Error("Non-JSON "+r.status+" "+raw.slice(0,1000))}
 if(!r.ok) throw new Error("HTTP "+r.status+" "+JSON.stringify(d).slice(0,2000));
 last=d; console.log("Poll",i+1,JSON.stringify(d));
 const b=d.build_request||d;
 if(["success","partial","failed"].includes(b.status)) break;
 await new Promise(resolve=>setTimeout(resolve,10000));
}
await (await import("node:fs/promises")).mkdir("data",{recursive:true});
await (await import("node:fs/promises")).writeFile("data/anakin-futbin-detail-build-status.json",JSON.stringify({checkedAt:new Date().toISOString(),response:last},null,2));
