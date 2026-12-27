"use strict";
const $=id=>document.getElementById(id);
const STORAGE_KEY="fc27_market_captures_v1";
const PRICE_CACHE_KEY="fc27_reference_prices_v1";
const WORKER="https://fc27-market-radar-test.jeromeblay.workers.dev";
const normalize=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const key=(name,rating)=>normalize(name)+"|"+(Number(rating)||"?");
function supportedCategory(card){
 const t=[card.rarity_name,card.card_type].filter(Boolean).join(" ").toLowerCase();
 if(t.includes("icon")||t.includes("icône"))return "icons";
 if(["special","winter","thunderstruck","promo","totw","team of the week"].some(x=>t.includes(x)))return "specials";
 if(t.includes("gold"))return "gold";
 return "other";
}

async function getCaptures(){const data=await chrome.storage.local.get(STORAGE_KEY);return Array.isArray(data[STORAGE_KEY])?data[STORAGE_KEY]:[];}
async function refreshCount(){const captures=await getCaptures(),count=captures.reduce((s,c)=>s+(c.rows?.length||0),0);$("count").textContent=count.toLocaleString("fr-FR")+(count>1?" annonces capturées":" annonce capturée");$("export").disabled=!captures.length;$("clear").disabled=!captures.length;$("analyze").disabled=!captures.length;return captures;}
async function loadReferencePrices(captures){
 const saved=await chrome.storage.local.get(PRICE_CACHE_KEY),cache=saved[PRICE_CACHE_KEY]||{};
 const unique=new Map();
 for(const c of captures)for(const r of c.rows||[])if(r.name&&Number.isFinite(Number(r.rating)))unique.set(key(r.name,r.rating),{name:r.name,rating:Number(r.rating)});
 const prices={},ambiguous=[],missing=[];
 const todo=[...unique.entries()];
 let completed=0;
 for(let i=0;i<todo.length;i+=5){
  const batch=todo.slice(i,i+5);
  await Promise.all(batch.map(async([k,card])=>{
   const cached=cache[k];
   if(cached&&Date.now()-cached.checkedAt<30*60*1000){if(cached.price)prices[k]=cached.price;else if(cached.ambiguous)ambiguous.push(card.name);else missing.push(card.name);return;}
   try{
    const url=WORKER+"/v2/cards?limit=30&search="+encodeURIComponent(card.name)+"&minRating="+card.rating+"&maxRating="+card.rating;
    const response=await fetch(url,{method:"GET",cache:"no-store"});
    if(!response.ok)throw new Error("HTTP "+response.status);
    const payload=await response.json();
    const matches=(payload.cards||[]).filter(x=>normalize(x.name)===normalize(card.name)&&Number(x.rating)===card.rating);
    const priced=matches.filter(x=>Number(x.current_price)>0);
    if(matches.length===1&&priced.length===1&&supportedCategory(matches[0])!=="other"){prices[k]=Number(priced[0].current_price);cache[k]={price:prices[k],checkedAt:Date.now()};}
    else if(matches.length>1){ambiguous.push(card.name);cache[k]={price:null,ambiguous:true,checkedAt:Date.now()};}
    else{missing.push(card.name);cache[k]={price:null,checkedAt:Date.now()};}
   }catch(e){missing.push(card.name);}
   completed++;$("status").textContent="Récupération des références PS5 : "+completed+"/"+todo.length+" cartes…";
  }));
 }
 await chrome.storage.local.set({[PRICE_CACHE_KEY]:cache});
 return {prices,ambiguous:[...new Set(ambiguous)],missing:[...new Set(missing)]};
}
function renderResults(results,meta){
 const root=$("results");root.replaceChildren();
 const candidates=results.filter(x=>x.decision==="buy_candidate");
 const heading=document.createElement("p");heading.className="summary";
 heading.textContent=results.length+" cartes analysées · "+candidates.length+" candidates · "+meta.ambiguous.length+" ambiguïtés de version · "+meta.missing.length+" sans référence.";
 root.append(heading);
 for(const item of results.slice(0,30)){
  const box=document.createElement("div");box.className="result";
  const title=document.createElement("strong");title.textContent=item.name+" · "+item.rating;
  const state=document.createElement("span");state.className="state "+(item.decision==="buy_candidate"?"good":"");state.textContent=({buy_candidate:"ACHAT À VÉRIFIER",no_reference:"SANS RÉFÉRENCE",collect_more:"DONNÉES INSUFFISANTES",stale:"CAPTURE PÉRIMÉE",contested:"MARCHÉ DISPUTÉ",unprofitable:"NON RENTABLE",lower:"BAISSER LE PLAFOND",wait:"ATTENDRE"})[item.decision]||item.decision;
  const detail=document.createElement("p");
  detail.textContent=item.referencePrice?("Réf. PS5 "+item.referencePrice.toLocaleString("fr-FR")+" · Max achat "+(item.maxBuy??"—").toLocaleString("fr-FR")+" · Net au moins cher "+(item.netAtCheapest??"—").toLocaleString("fr-FR")+" crédits"):item.reason;
  const reason=document.createElement("small");reason.textContent=item.reason;
  box.append(title,state,detail,reason);root.append(box);
 }
}
$("capture").addEventListener("click",async()=>{
 $("capture").disabled=true;$("status").textContent="Lecture de la page EA…";
 try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!tab.url?.startsWith("https://www.ea.com/ea-sports-fc/ultimate-team/web-app/"))throw new Error("Ouvre d'abord le marché des transferts EA FC 27 dans cet onglet.");
 const result=await chrome.tabs.sendMessage(tab.id,{type:"FC27_CAPTURE_VISIBLE_MARKET"});if(!result?.ok)throw new Error(result?.error||"La capture a échoué.");if(!result.rows?.length)throw new Error("Aucune annonce Buy Now détectée. Lance une recherche et vérifie que les résultats sont affichés.");
 if(!Number.isFinite(Number(result.maxBuy))||Number(result.maxBuy)<=0)throw new Error("Annonces détectées, mais plafond Max Buy introuvable. Capture refusée pour éviter une analyse faussée. Diagnostics : "+JSON.stringify(result.diagnostics||{}));
 const usable=result.rows.filter(r=>r.name&&r.name!=="Inconnu"&&Number.isFinite(Number(r.rating)));
 if(!usable.length)throw new Error("Les annonces sont détectées mais aucun nom + note n'est lisible. Capture refusée. Diagnostics : "+JSON.stringify(result.diagnostics||{}));
 const captures=await getCaptures();captures.push({schema:"fc27-market-capture-v1",capturedAt:result.capturedAt,pageUrl:result.pageUrl,maxBuy:Number(result.maxBuy),rows:usable,diagnostics:result.diagnostics||null});await chrome.storage.local.set({[STORAGE_KEY]:captures.slice(-500)});await refreshCount();$("status").textContent=usable.length+" annonces exploitables enregistrées (sur "+result.rows.length+") · Max Buy "+Number(result.maxBuy).toLocaleString("fr-FR")+" · noms "+(result.diagnostics?.withName??"?")+"/"+(result.diagnostics?.visibleRows??"?")+".";
 }catch(error){$("status").textContent=String(error?.message||error);}finally{$("capture").disabled=false;}
});
$("analyze").addEventListener("click",async()=>{
 $("analyze").disabled=true;$("results").replaceChildren();$("status").textContent="Analyse des captures…";
 try{const captures=await getCaptures();if(!captures.length)throw new Error("Aucune capture à analyser.");const meta=await loadReferencePrices(captures);const results=FC27MarketAnalyzer.analyze(captures,meta.prices,{now:Date.now()});renderResults(results,meta);$("status").textContent="Analyse terminée. Une candidate n'est jamais un achat automatique : vérifie l'annonce dans EA.";
 }catch(error){$("status").textContent="Analyse impossible : "+String(error?.message||error);}finally{$("analyze").disabled=false;}
});
$("export").addEventListener("click",async()=>{const captures=await getCaptures();if(!captures.length)return;const payload={schema:"fc27-market-captures-v1",exportedAt:new Date().toISOString(),captureCount:captures.length,listingCount:captures.reduce((s,c)=>s+(c.rows?.length||0),0),captures};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="fc27-market-captures-"+new Date().toISOString().replace(/[:.]/g,"-")+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);$("status").textContent="Export JSON préparé.";});
$("clear").addEventListener("click",async()=>{if(!confirm("Effacer toutes les captures enregistrées sur cet appareil ?"))return;await chrome.storage.local.remove([STORAGE_KEY,PRICE_CACHE_KEY]);$("results").replaceChildren();await refreshCount();$("status").textContent="Captures et références locales effacées.";});
refreshCount().catch(error=>$("status").textContent=String(error));
