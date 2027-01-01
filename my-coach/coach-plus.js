(()=>{"use strict";
const $=id=>document.getElementById(id);
const read=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null}};
const legacy=()=>read("my_coach_v1")||{profiles:[{},{}]};
const v2=()=>read("my_coach_v2")||{p:[{},{}]};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const monday=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
const inWeek=value=>{const d=new Date(value);if(Number.isNaN(d.getTime()))return false;const start=monday(new Date());return d>=start&&d<=new Date()};
const active=()=>Number($("profileSelect")?.value||0);
const host=document.createElement("section");host.className="panel v2 coach-week";
host.innerHTML='<p class="eyebrow">MY COACH • OBJECTIFS</p><div class="coach-week-head"><div><h3 id="coachWeekTitle">Ma semaine</h3><p class="muted small" id="coachWeekSub"></p></div><span class="tag" id="coachWeekBadge">EN COURS</span></div><div id="coachGoals" class="coach-goals"></div><div class="coach-week-foot" id="coachWeekFoot"></div>';
const main=document.querySelector("main"),dash=main?.querySelector(".panel.v2");
if(!main||!dash)return;dash.after(host);
function bar(label,count,target,unit,detail){const pct=Math.min(100,Math.round(count/target*100));return '<div class="coach-goal"><div class="coach-goal-top"><b>'+label+'</b><strong>'+count+' / '+target+' '+unit+'</strong></div><div class="coach-goal-track"><i style="width:'+pct+'%"></i></div><small>'+detail+'</small></div>'}
function render(){
 const i=active(),old=legacy(),next=v2(),p=old.profiles?.[i]||{},x=next.p?.[i]||{},today=new Date();
 const sessions=(p.sessions||[]).filter(s=>inWeek(s.date)).length;
 const activities=(x.extra||[]).filter(a=>a.kind!=="steps"&&inWeek(a.date));
 const swims=activities.filter(a=>/natation|piscine|swim/i.test(a.type||"")).length;
 const stepsToday=(p.steps||[]).find(a=>a.date===today.toLocaleDateString("en-CA"))?.count??(x.extra||[]).find(a=>a.kind==="steps"&&a.date===today.toLocaleDateString("en-CA"))?.count??0;
 const weights=p.weights||[],first=weights[0]?.weight,last=weights[weights.length-1]?.weight;
 $("coachWeekTitle").textContent=i===0?"Semaine de Jérôme":"Semaine de Sandy";
 $("coachWeekSub").textContent=i===0?"Cap sur 4 séances régulières.":"La régularité avant la performance.";
 $("coachWeekBadge").textContent=i===0?sessions+"/4 SÉANCES":swims+"/2 PISCINES";
 $("coachGoals").innerHTML=i===0
 ?bar("Musculation",sessions,4,"séances",sessions>=4?"Objectif hebdomadaire atteint.":(4-sessions)+" séance(s) restante(s) pour atteindre ton objectif.")+bar("Hydratation",Math.round(((x.water||[]).find(a=>a.date===today.toLocaleDateString("en-CA"))?.ml||0)/250)*250,3000,"ml","Repère quotidien indicatif : 3 litres.")
 :bar("Natation",swims,2,"séances",swims>=2?"Tes deux séances de piscine sont validées.":(2-swims)+" séance(s) de piscine à planifier.")+bar("Pas aujourd’hui",stepsToday,6000,"pas",stepsToday>=6000?"Objectif minimum atteint, bravo.":"Chaque marche compte : vise progressivement 6 000 pas.");
 const delta=Number.isFinite(first)&&Number.isFinite(last)?(last-first):null;
 $("coachWeekFoot").innerHTML='<span>'+activities.length+' activité(s) cardio cette semaine</span><span>'+(delta===null?"Ajoute tes pesées pour suivre la tendance.":'Évolution depuis la première pesée : <b>'+(delta>0?"+":"")+delta.toFixed(1)+' kg</b>')+'</span>';
}
$("profileSelect")?.addEventListener("change",()=>setTimeout(render,0));
["submit","click"].forEach(type=>main.addEventListener(type,()=>setTimeout(render,80),true));
window.addEventListener("mycoach:cloudsynced",()=>setTimeout(render,80));
window.addEventListener("storage",e=>{if(["my_coach_v1","my_coach_v2"].includes(e.key))render()});
render();
})();