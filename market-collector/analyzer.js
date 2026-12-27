"use strict";
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;if(root)root.FC27MarketAnalyzer=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
const TAX_RATE=.05,DEFAULT_MIN_MARGIN=.04,FRESH_MS=300000;
const normalizeName=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const cardKey=r=>normalizeName(r.name)+"|"+(Number(r.rating)||"?");
const median=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:Math.round((a[m-1]+a[m])/2);};
const time=v=>{const n=typeof v==="number"?v:Date.parse(v);return Number.isFinite(n)?n:null;};
function analyze(captures,pricesByCard={},options={}){
const now=time(options.now)??Date.now(),mp=options.minProfit==null?null:Math.max(0,Number(options.minProfit)),margin=Number.isFinite(Number(options.minMargin))?Math.max(0,Number(options.minMargin)):DEFAULT_MIN_MARGIN;
const seenScans=new Set();
const valid=(Array.isArray(captures)?captures:[]).filter(c=>c&&Array.isArray(c.rows)&&time(c.capturedAt)!==null).map(c=>({...c,_time:time(c.capturedAt),_level:Number(c.maxBuy)})).filter(c=>Number.isFinite(c._level)&&c._level>0).sort((a,b)=>a._time-b._time).filter(c=>{
const signature=c.rows.map(r=>cardKey(r)+"|"+Number(r.buyNow||0)).sort().join(";");
const fingerprint=c._level+"::"+signature;
if(seenScans.has(fingerprint))return false;
seenScans.add(fingerprint);return true;
});
const cards=new Map();
for(const c of valid)for(const r of c.rows){const name=String(r.name||"").trim(),rating=Number(r.rating),bin=Number(r.buyNow);if(!name||!Number.isFinite(rating)||!Number.isFinite(bin)||bin<=0)continue;const key=cardKey(r);if(!cards.has(key))cards.set(key,{key,name,rating,observations:[]});cards.get(key).observations.push({time:c._time,level:c._level,bin,leftSec:Number.isFinite(Number(r.leftSec))?Number(r.leftSec):null});}
const results=[];
for(const card of cards.values()){
const raw=pricesByCard[card.key]??pricesByCard[normalizeName(card.name)+"|"+card.rating],ref=Number(raw),referencePrice=Number.isFinite(ref)&&ref>0?ref:null;
const levels=[...new Set(card.observations.map(x=>x.level))].sort((a,b)=>a-b);
const stats=levels.map(level=>{
const obs=card.observations.filter(x=>x.level===level),map=new Map();for(const o of obs){const arr=map.get(o.time)||[];arr.push(o);map.set(o.time,arr);}
const scans=[...map.entries()].sort((a,b)=>a[0]-b[0]),counts=scans.map(x=>x[1].length),bins=obs.map(x=>x.bin),profits=referencePrice===null?[]:bins.map(bin=>Math.floor(referencePrice*.95)-bin),threshold=mp===null?Math.ceil(level*margin):mp,profitable=profits.filter(x=>x>=threshold).length;
let arrivals=0,minutes=0;for(let i=1;i<scans.length;i++){const [pt,pr]=scans[i-1],[t,rows]=scans[i];if(t<=pt)continue;const prev=new Set(pr.map(x=>x.bin+"|"+x.leftSec));arrivals+=rows.filter(x=>!prev.has(x.bin+"|"+x.leftSec)).length;minutes+=(t-pt)/60000;}
const newest=Math.max(...obs.map(x=>x.time)),age=Math.max(0,now-newest),medianCount=median(counts)||0,maxCount=Math.max(0,...counts),fresh=age<=FRESH_MS,medianProfit=referencePrice===null?null:median(profits),contested=maxCount>=5&&medianCount<=1,qualified=scans.length>=5&&fresh&&referencePrice!==null;
return {level,scans:scans.length,observations:bins.length,medianCount,maxCount,cheapest:Math.min(...bins),medianBin:median(bins),referencePrice,medianProfit,profitableShare:bins.length?profitable/bins.length:0,profitableCount:profitable,threshold,arrivalRate:minutes>0?arrivals/minutes:null,endingSoon:obs.filter(x=>x.leftSec!==null&&x.leftSec<300).length,contested,supply:medianCount<=1?"low":medianCount>=15?"plenty":medianCount>=4?"ok":"limited",fresh,ageMinutes:Math.round(age/60000),evidenceQualified:qualified,levelBuy:qualified&&profitable>=3&&profitable/bins.length>=.6&&medianProfit>=threshold};
});
const current=stats[stats.length-1],lower=stats.filter(x=>x.level<current.level).sort((a,b)=>b.level-a.level)[0];
let decision="wait",reason="Pas assez d'observations pour conclure.";
if(referencePrice===null){decision="no_reference";reason="Aucun prix de référence PS5 associé à cette carte.";}
else if(!current.fresh){decision="stale";reason="Les annonces observées sont trop anciennes.";}
else if(!current.evidenceQualified){decision="collect_more";reason="Il faut au moins 5 recherches distinctes récentes au même plafond.";}
else if(current.contested){decision="contested";reason="Les annonces apparaissent puis disparaissent rapidement : marché très disputé.";}
else if(current.levelBuy){decision="buy_candidate";reason="Rentabilité observée sur plusieurs recherches ; vérifier l'annonce dans EA avant achat.";}
else if(lower&&lower.evidenceQualified&&lower.levelBuy&&current.supply==="plenty"){decision="lower";reason="Le plafond inférieur conserve une meilleure rentabilité avec une offre suffisante.";}
else if(current.medianProfit!==null&&current.medianProfit<0){decision="unprofitable";reason="La médiane des bénéfices nets est négative après taxe EA.";}
else{decision="wait";reason="La preuve de rentabilité est insuffisante ; aucun signal d'achat.";}
const maxBuy=referencePrice===null?null:Math.floor(referencePrice*.95)-(mp??Math.ceil(current.level*margin));
results.push({key:card.key,name:card.name,rating:card.rating,referencePrice,maxBuy,netAtCheapest:referencePrice===null?null:Math.floor(referencePrice*.95)-current.cheapest,decision,reason,current,alternatives:stats.slice(0,-1)});
}
const order={buy_candidate:0,lower:1,contested:2,collect_more:3,wait:4,stale:5,unprofitable:6,no_reference:7};
return results.sort((a,b)=>(order[a.decision]??9)-(order[b.decision]??9)||(b.netAtCheapest??-Infinity)-(a.netAtCheapest??-Infinity));
}
return {analyze,normalizeName,cardKey,TAX_RATE,DEFAULT_MIN_MARGIN};
});