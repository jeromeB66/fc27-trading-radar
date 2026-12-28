"use strict";
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;if(root)root.FC27MarketAnalyzer=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
const TAX_RATE=.05,DEFAULT_MIN_MARGIN=.04,FRESH_MS=15*60*1000;
const normalizeName=v=>String(v||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const cardKey=r=>normalizeName(r.name)+"|"+(Number(r.rating)||"?");
const median=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:Math.round((a[m-1]+a[m])/2);};
const time=v=>{const n=typeof v==="number"?v:Date.parse(v);return Number.isFinite(n)?n:null;};
const pct=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b>0?Number(((a-b)/b*100).toFixed(2)):null;
function summarizeTrend(scans,now){
 const valid=scans.filter(s=>Number.isFinite(s.medianBin)&&s.medianBin>0).sort((a,b)=>a.time-b.time);
 const variation=(hours)=>{const target=now-hours*3600000;const ref=[...valid].reverse().find(s=>s.time<=target);const latest=valid[valid.length-1];if(!ref||!latest||target-ref.time>Math.max(hours*.35,1)*3600000)return null;return pct(latest.medianBin,ref.medianBin);};
 const changes=[];for(let i=1;i<valid.length;i++){const p=pct(valid[i].medianBin,valid[i-1].medianBin);if(p!==null)changes.push(p);}
 const volatility=changes.length?Number(Math.sqrt(changes.reduce((s,x)=>s+x*x,0)/changes.length).toFixed(2)):null;
 const first=valid[0],last=valid[valid.length-1];
 return {samples:valid.length,firstPrice:first?.medianBin??null,lastPrice:last?.medianBin??null,change:valid.length>=2?pct(last.medianBin,first.medianBin):null,variation6h:variation(6),variation24h:variation(24),variation7d:variation(168),volatility,points:valid.map(s=>({time:new Date(s.time).toISOString(),price:s.medianBin,cheapest:s.cheapest,count:s.listingCount}))};
}
function analyze(captures,pricesByCard={},options={}){
 const now=time(options.now)??Date.now(),mp=options.minProfit==null?1000:Math.max(0,Number(options.minProfit)),margin=Number.isFinite(Number(options.minMargin))?Math.max(0,Number(options.minMargin)):DEFAULT_MIN_MARGIN;
 const valid=(Array.isArray(captures)?captures:[]).filter(c=>c&&Array.isArray(c.rows)&&time(c.capturedAt)!==null).map((c,index)=>({...c,_time:time(c.capturedAt),_level:Number(c.maxBuy),_index:index})).filter(c=>Number.isFinite(c._level)&&c._level>0).sort((a,b)=>a._time-b._time||a._index-b._index);
 const cards=new Map();
 for(const c of valid)for(const r of c.rows){const name=String(r.name||"").trim(),rating=Number(r.rating),bin=Number(r.buyNow);if(!name||!Number.isFinite(rating)||!Number.isFinite(bin)||bin<=0)continue;const key=cardKey(r);if(!cards.has(key))cards.set(key,{key,name,rating,observations:[]});cards.get(key).observations.push({time:c._time,level:c._level,bin,leftSec:Number.isFinite(Number(r.leftSec))?Number(r.leftSec):null,scanId:c._index});}
 const results=[];
 for(const card of cards.values()){
  const raw=pricesByCard[card.key]??pricesByCard[normalizeName(card.name)+"|"+card.rating],ref=Number(raw),referencePrice=Number.isFinite(ref)&&ref>0?ref:null;
  const levels=[...new Set(card.observations.map(x=>x.level))].sort((a,b)=>a-b);
  const stats=levels.map(level=>{
   const obs=card.observations.filter(x=>x.level===level),byScan=new Map();
   for(const o of obs){const arr=byScan.get(o.scanId)||[];arr.push(o);byScan.set(o.scanId,arr);}
   const scans=[...byScan.entries()].map(([id,rows])=>{const bins=rows.map(x=>x.bin).sort((a,b)=>a-b);return {id,time:rows[0].time,rows,cheapest:bins[0],medianBin:median(bins),listingCount:rows.length};}).sort((a,b)=>a.time-b.time||a.id-b.id);
   const profits=referencePrice===null?[]:scans.map(s=>Math.floor(referencePrice*(1-TAX_RATE))-s.cheapest);
   const threshold=mp===null?Math.ceil(level*margin):mp,profitable=profits.filter(x=>x>=threshold).length;
   const newest=Math.max(...obs.map(x=>x.time)),age=Math.max(0,now-newest),medianCount=median(scans.map(x=>x.listingCount))||0,maxCount=Math.max(0,...scans.map(x=>x.listingCount));
   const trend=summarizeTrend(scans,now),fresh=age<=FRESH_MS,medianProfit=median(profits);
   const drops=trend.change!==null&&trend.change<=-8;
   const evidenceQualified=scans.length>=5&&fresh&&referencePrice!==null;
   const profitableShare=scans.length?profitable/scans.length:0;
   const arrivalRate=obs.some(x=>x.leftSec!==null)?(()=>{let arrivals=0,minutes=0;for(let i=1;i<scans.length;i++){const prev=new Set(scans[i-1].rows.map(x=>x.bin+"|"+x.leftSec));arrivals+=scans[i].rows.filter(x=>!prev.has(x.bin+"|"+x.leftSec)).length;minutes+=(scans[i].time-scans[i-1].time)/60000;}return minutes>0?Number((arrivals/minutes).toFixed(2)):null;})():null;
   const contested=arrivalRate!==null&&arrivalRate>=1.5&&medianCount<=3;
   const currentScan=scans[scans.length-1]||{cheapest:null,medianBin:null,listingCount:0};
   return {level,scans:scans.length,observations:binsCount(obs),medianCount,maxCount,cheapest:currentScan.cheapest,medianBin:currentScan.medianBin,listingCount:currentScan.listingCount,referencePrice,medianProfit,profitableShare,profitableScans:profitable,threshold,arrivalRate,contested,supply:medianCount<=1?"low":medianCount>=15?"plenty":medianCount>=4?"ok":"limited",fresh,ageMinutes:Math.round(age/60000),evidenceQualified,trend,drops,scanHistory:scans};
  });
  const current=stats[stats.length-1],lower=stats.filter(x=>x.level<current.level).sort((a,b)=>b.level-a.level)[0];
  const maxBuy=referencePrice===null?null:Math.max(0,Math.floor(referencePrice*(1-TAX_RATE))-mp);
  let decision="wait",reason="Pas assez d'observations pour conclure.";
  if(referencePrice===null){decision="no_reference";reason="Aucun prix de référence PS5 associé à cette carte.";}
  else if(!current.fresh){decision="stale";reason="Les dernières annonces observées datent de plus de 15 minutes.";}
  else if(!current.evidenceQualified){decision="collect_more";reason="Il faut au moins 5 recherches distinctes récentes au même plafond.";}
  else if(current.contested){decision="contested";reason="Les nouvelles annonces arrivent vite et l'offre visible reste faible : marché disputé.";}
  else if(current.trend.change!==null&&current.trend.change<=-8){decision="wait";reason="Le prix observé baisse nettement : attendre une stabilisation avant d'acheter.";}
  else if(current.profitableScans>=3&&current.profitableShare>=.6&&current.medianProfit>=mp&&current.cheapest<=maxBuy){decision="buy_candidate";reason="Le meilleur prix passe le bénéfice net minimum sur plusieurs recherches distinctes.";}
  else if(lower&&lower.evidenceQualified&&lower.profitableScans>=3&&lower.profitableShare>=.6&&current.supply==="plenty"){decision="lower";reason="Le plafond inférieur montre une meilleure rentabilité avec une offre suffisante.";}
  else if(current.medianProfit!==null&&current.medianProfit<mp){decision="unprofitable";reason="Le bénéfice net médian reste inférieur à l'objectif après taxe EA.";}
  else{decision="wait";reason="La rentabilité n'est pas confirmée sur suffisamment de recherches.";}
  const confidence=current.evidenceQualified?Math.min(95,Math.round(35+Math.min(10,current.scans-5)*4+current.profitableShare*25+(current.trend.samples>=8?10:0))):Math.min(30,current.scans*6);
  results.push({key:card.key,name:card.name,rating:card.rating,referencePrice,maxBuy,netAtCheapest:referencePrice===null||current.cheapest===null?null:Math.floor(referencePrice*(1-TAX_RATE))-current.cheapest,decision,reason,confidence,current,alternatives:stats.slice(0,-1)});
 }
 const order={buy_candidate:0,lower:1,contested:2,collect_more:3,wait:4,stale:5,unprofitable:6,no_reference:7};
 return results.sort((a,b)=>(order[a.decision]??9)-(order[b.decision]??9)||(b.netAtCheapest??-Infinity)-(a.netAtCheapest??-Infinity));
}
function binsCount(obs){return obs.length;}
return {analyze,normalizeName,cardKey,TAX_RATE,DEFAULT_MIN_MARGIN};
});