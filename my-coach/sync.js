(()=>{"use strict";
const SUPABASE_URL="https://hbvniijfpmzcwagtovgs.supabase.co";
const SUPABASE_KEY="sb_publishable_Jw2dcwQtFKU67zjpZUjd4w_BClE20sY";
const PROFILE_KEY="my_coach_cloud_profile",SHARE_KEY="my_coach_cloud_sharing";
const CATEGORIES=[
 ["weight","Poids & mensurations"],["workout","Musculation & séances"],
 ["steps","Nombre de pas"],["activity","Cardio & activités"],
 ["hydration","Hydratation"],["nutrition","Journal alimentaire"],
 ["other","Recettes personnelles"]
];
const $=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}};
const status=(message,error=false)=>{["cloudStatus","cloudAuthStatus"].forEach(id=>{const el=$(id);if(el){el.textContent=message;el.classList.toggle("error",error)}})};
const root=document.createElement("section");root.id="syncPanel";root.className="panel v2 cloud-panel";
root.innerHTML=`
<p class="eyebrow">MY COACH • COMPTE & SYNCHRONISATION</p>
<h3>Vos deux iPhone, enfin reliés</h3>
<p class="muted small">Chaque personne possède son compte. Les données restent privées par défaut : vous choisissez précisément ce que vous partagez.</p>
<div id="cloudLoading" class="cloud-note">Connexion sécurisée en cours…</div>
<div id="cloudAuth" hidden>
 <form id="cloudAuthForm" class="v2-form">
  <label>Votre prénom<input id="cloudName" maxlength="40" autocomplete="name" placeholder="Jérôme ou Sandy"></label>
  <label>Adresse e-mail<input id="cloudEmail" type="email" autocomplete="email" required placeholder="vous@exemple.fr"></label>
  <label>Mot de passe<input id="cloudPassword" type="password" minlength="8" autocomplete="current-password" required placeholder="8 caractères minimum"></label>
  <div class="sync-actions"><button type="button" id="cloudSignup" class="primary">Créer mon compte</button><button type="submit" id="cloudLogin">Me connecter</button></div><button type="button" id="cloudResend" class="cloud-resend">Renvoyer l’e-mail de confirmation</button>
 </form>
 <p id="cloudAuthStatus" class="muted small" role="status">Connectez-vous ou créez votre compte MY COACH.</p><p class="muted small">À la création, un e-mail de confirmation peut être demandé. Utilisez chacun votre propre adresse et votre propre mot de passe.</p>
</div>
<div id="cloudAccount" hidden>
 <div class="cloud-account"><span class="cloud-dot"></span><div><b id="cloudEmailLabel"></b><small id="cloudProfileLabel"></small></div><button id="cloudLogout" type="button">Déconnexion</button></div>
 <label class="cloud-field">Ce compte appartient à
  <select id="cloudProfile"><option value="0">Jérôme</option><option value="1">Sandy</option></select>
 </label>
 <div id="cloudCouple" class="cloud-block">
  <b>Espace couple</b><p id="cloudCoupleStatus" class="muted small">Aucun espace couple relié.</p>
  <button id="cloudCreateCouple" type="button" class="primary">Créer notre espace couple</button>
  <div id="cloudInviteBox" hidden><p class="muted small">Code d’invitation à transmettre à l’autre personne (valable 7 jours) :</p><div class="cloud-code"><code id="cloudInviteCode"></code><button id="cloudCopyInvite" type="button">Copier</button></div></div>
  <form id="cloudJoinForm" class="cloud-join"><label>Vous avez reçu un code ?<input id="cloudJoinCode" minlength="48" maxlength="48" autocomplete="off" placeholder="Coller le code d’invitation"></label><button type="submit">Rejoindre l’espace couple</button></form>
 </div>
 <div class="cloud-block">
  <b>Choisir ce que vous partagez</b>
  <p class="muted small">Désactivé par défaut. Les catégories cochées seront visibles par votre partenaire. Les autres restent privées.</p>
  <div id="cloudShareOptions" class="cloud-share-options"></div>
 </div>
 <div class="cloud-block">
  <button id="cloudSyncNow" type="button" class="primary cloud-sync">Synchroniser mes données</button>
  <p id="cloudStatus" class="muted small" role="status">Prêt.</p>
 </div>
</div>`;
const main=document.querySelector("main");main.insertBefore(root,$("coupleSpace")||$("foodDiary")||null);
const nav=document.querySelector(".bottom");if(nav&&!nav.querySelector('[href="#syncPanel"]')){const a=document.createElement("a");a.href="#syncPanel";a.textContent="Compte";nav.appendChild(a)}
let client=null,user=null,coupleId=null;
let share=read(SHARE_KEY,{});
if(!share||typeof share!=="object")share={};
CATEGORIES.forEach(([key])=>{if(typeof share[key]!=="boolean")share[key]=false});
function renderShare(){const host=$("cloudShareOptions");if(!host)return;host.innerHTML=CATEGORIES.map(([key,label])=>`<label class="cloud-share-row"><span>${label}</span><input type="checkbox" data-cloud-share="${key}" ${share[key]?"checked":""}></label>`).join("");}
function profileIndex(){return Number(localStorage.getItem(PROFILE_KEY)||0)===1?1:0}
function setProfileIndex(i){localStorage.setItem(PROFILE_KEY,String(i));const select=$("profileSelect");if(select){select.value=String(i);select.dispatchEvent(new Event("change"))}const p=$("cloudProfile");if(p)p.value=String(i);const label=$("cloudProfileLabel");if(label)label.textContent="Profil : "+(i?"Sandy":"Jérôme")}
function setAuthView(isAuth){$("cloudLoading").hidden=true;$("cloudAuth").hidden=isAuth;$("cloudAccount").hidden=!isAuth;const profileSelect=$("profileSelect");if(profileSelect)profileSelect.disabled=isAuth}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function getSnapshots(){const legacy=read("my_coach_v1",{profiles:[{},{}]}),v2=read("my_coach_v2",{p:[{},{}]});legacy.profiles=legacy.profiles||[{},{}];v2.p=v2.p||[{},{}];while(legacy.profiles.length<2)legacy.profiles.push({});while(v2.p.length<2)v2.p.push({});return {legacy,v2}}
function getCategoryData(index,category){const {legacy,v2}=getSnapshots(),p=legacy.profiles[index]||{},x=v2.p[index]||{};
 switch(category){
  case "weight":return {weights:p.weights||[],measurements:p.measurements||[]};
  case "workout":return {sessions:p.sessions||[]};
  case "steps":return {steps:p.steps||[],extraSteps:(x.extra||[]).filter(a=>a.kind==="steps")};
  case "activity":return {extra:(x.extra||[]).filter(a=>a.kind!=="steps")};
  case "hydration":return {water:x.water||[]};
  case "nutrition":return {foodLog:x.foodLog||[],foodGoals:x.foodGoals||{}};
  case "other":return {recipes:x.recipes||[]};
  default:return {};
 }}
function applyCategory(index,category,payload){const {legacy,v2}=getSnapshots();const p=legacy.profiles[index],x=v2.p[index],d=payload||{};
 switch(category){
  case "weight":p.weights=d.weights||[];p.measurements=d.measurements||[];break;
  case "workout":p.sessions=d.sessions||[];break;
  case "steps":p.steps=d.steps||[];x.extra=(x.extra||[]).filter(a=>a.kind!=="steps").concat(d.extraSteps||[]);break;
  case "activity":x.extra=(x.extra||[]).filter(a=>a.kind==="steps").concat(d.extra||[]);break;
  case "hydration":x.water=d.water||[];break;
  case "nutrition":x.foodLog=d.foodLog||[];x.foodGoals=d.foodGoals||{};break;
  case "other":x.recipes=d.recipes||[];break;
 }
 localStorage.setItem("my_coach_v1",JSON.stringify(legacy));localStorage.setItem("my_coach_v2",JSON.stringify(v2));
}
async function loadCouple(){coupleId=null;$("cloudInviteBox").hidden=true;$("cloudCreateCouple").hidden=false;$("cloudJoinForm").hidden=false;
 const {data,error}=await client.from("couple_members").select("couple_id,role").eq("user_id",user.id).maybeSingle();
 if(error)throw error;
 if(data){coupleId=data.couple_id;$("cloudCoupleStatus").textContent="Espace couple relié • "+(data.role==="owner"?"vous êtes propriétaire":"vous êtes membre");$("cloudCreateCouple").hidden=true;$("cloudJoinForm").hidden=true;}
 else $("cloudCoupleStatus").textContent="Aucun espace couple relié. Créez-le sur le premier téléphone, puis rejoignez-le avec le code sur le second.";
}
async function saveProfile(){const index=profileIndex(),name=index?"Sandy":"Jérôme";const {error}=await client.from("profiles").upsert({user_id:user.id,display_name:name,updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error)throw error;}
async function refreshAuth(){const {data,error}=await client.auth.getSession();if(error)throw error;user=data.session?.user||null;setAuthView(!!user);if(user){$("cloudEmailLabel").textContent=user.email||"Compte connecté";setProfileIndex(profileIndex());renderShare();await saveProfile();await loadCouple();} }
async function signup(){const email=$("cloudEmail").value.trim(),password=$("cloudPassword").value,name=$("cloudName").value.trim();if(password.length<8)throw Error("Choisis un mot de passe d’au moins 8 caractères.");const {data,error}=await client.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:"https://jeromeB66.github.io/fc27-trading-radar/my-coach/"}});if(error)throw error;if(data.session){user=data.user;setAuthView(true);await saveProfile();await loadCouple();status("Compte créé et connecté.");}else status("Compte créé. Vérifie ta boîte e-mail pour confirmer l’adresse, puis connecte-toi.");}
async function login(){const {data,error}=await client.auth.signInWithPassword({email:$("cloudEmail").value.trim(),password:$("cloudPassword").value});if(error)throw error;user=data.user;setAuthView(true);$("cloudEmailLabel").textContent=user.email||"Compte connecté";setProfileIndex(profileIndex());await saveProfile();await loadCouple();status("Connexion réussie.");}
async function createCouple(){const {data,error}=await client.rpc("create_couple");if(error)throw error;coupleId=data;await loadCouple();const {data:code,error:inviteError}=await client.rpc("create_couple_invite");if(inviteError)throw inviteError;$("cloudInviteCode").textContent=code;$("cloudInviteBox").hidden=false;status("Espace couple créé. Envoie ce code à Sandy pour qu’elle rejoigne l’espace depuis son compte.");}
async function joinCouple(e){e.preventDefault();const code=$("cloudJoinCode").value.trim();if(code.length!==48)throw Error("Le code doit contenir 48 caractères.");const {error}=await client.rpc("accept_couple_invite",{p_code:code});if(error)throw error;$("cloudJoinCode").value="";await loadCouple();status("Vous avez rejoint l’espace couple. Vous pouvez maintenant choisir vos partages.");}
async function syncData(){
 if(!user)throw Error("Connecte-toi d’abord.");
 const idx=profileIndex(),today=new Date().toISOString().slice(0,10);
 await saveProfile();
 const ownRows=CATEGORIES.map(([category])=>({user_id:user.id,category,entry_date:today,payload:getCategoryData(idx,category),updated_at:new Date().toISOString()}));
 const {error:privateError}=await client.from("personal_entries").upsert(ownRows,{onConflict:"user_id,category"});
 if(privateError)throw privateError;
 if(coupleId){
  for(const [category] of CATEGORIES){
   if(share[category]){
    const {error}=await client.from("shared_entries").upsert({couple_id:coupleId,owner_id:user.id,category,entry_date:today,payload:getCategoryData(idx,category),updated_at:new Date().toISOString()},{onConflict:"owner_id,category"});
    if(error)throw error;
   }else{
    const {error}=await client.from("shared_entries").delete().eq("owner_id",user.id).eq("category",category);
    if(error)throw error;
   }
  }
  const {data:shared,error:sharedError}=await client.from("shared_entries").select("owner_id,category,payload").eq("couple_id",coupleId);
  if(sharedError)throw sharedError;
  const {data:privateData,error:privateReadError}=await client.from("personal_entries").select("category,payload").eq("user_id",user.id);
  if(privateReadError)throw privateReadError;
  for(const [category] of CATEGORIES){
   const mine=privateData.find(r=>r.category===category);if(mine)applyCategory(idx,category,mine.payload);
  }
  const partnerIndex=idx===0?1:0,partnerRows=shared.filter(r=>r.owner_id!==user.id);
  for(const [category] of CATEGORIES){
   const partner=partnerRows.find(r=>r.category===category);
   if(partner)applyCategory(partnerIndex,category,partner.payload);
   else applyCategory(partnerIndex,category,{});
  }
  const partnerId=partnerRows[0]?.owner_id;
  if(partnerId){const {data:partnerProfile}=await client.from("profiles").select("display_name").eq("user_id",partnerId).maybeSingle();if(partnerProfile?.display_name){const legacy=read("my_coach_v1",{profiles:[{},{}]});legacy.profiles=legacy.profiles||[{},{}];legacy.profiles[partnerIndex]=legacy.profiles[partnerIndex]||{};legacy.profiles[partnerIndex].name=partnerProfile.display_name;localStorage.setItem("my_coach_v1",JSON.stringify(legacy));}}
 }
 window.dispatchEvent(new Event("mycoach:cloudsynced"));
 status(coupleId?"Synchronisation terminée : vos données privées sont sauvegardées et les catégories autorisées sont partagées.":"Sauvegarde personnelle terminée. Crée ou rejoins l’espace couple pour partager les données.");
}
let autoSyncTimer=null,autoSyncBusy=false;
function queueNutritionSync(){
 if(!user)return;
 clearTimeout(autoSyncTimer);
 autoSyncTimer=setTimeout(async()=>{
  if(autoSyncBusy||!user)return;
  autoSyncBusy=true;
  try{status("Sauvegarde automatique de la nutrition…");await syncData();}
  catch(err){status("Sauvegarde automatique impossible : "+err.message,true);}
  finally{autoSyncBusy=false;}
 },900);
}
document.addEventListener("mycoach:nutritionchanged",queueNutritionSync);
document.getElementById("foodForm")?.addEventListener("submit",()=>queueNutritionSync());
async function init(){
 try{
  const mod=await import("https://esm.sh/@supabase/supabase-js@2");
  client=mod.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  $("cloudAuthForm").addEventListener("submit",async e=>{e.preventDefault();try{status("Connexion…");await login()}catch(err){status(err.message,true)}});
  $("cloudSignup").addEventListener("click",async()=>{try{status("Création du compte…");await signup()}catch(err){status(err.message,true)}});
  $("cloudResend").addEventListener("click",async()=>{try{const email=$("cloudEmail").value.trim();if(!email)throw Error("Saisis d’abord l’adresse e-mail du compte.");status("Envoi du nouvel e-mail…");const {error}=await client.auth.resend({type:"signup",email,options:{emailRedirectTo:"https://jeromeB66.github.io/fc27-trading-radar/my-coach/"}});if(error)throw error;status("Nouvel e-mail de confirmation envoyé. Vérifie aussi les courriers indésirables.");}catch(err){status(err.message,true)}});
  $("cloudLogout").addEventListener("click",async()=>{const {error}=await client.auth.signOut();if(error){status(error.message,true);return}user=null;coupleId=null;setAuthView(false);status("Déconnecté.")});
  $("cloudProfile").addEventListener("change",async e=>{setProfileIndex(Number(e.target.value));try{await saveProfile()}catch(err){status(err.message,true)}});
  $("cloudCreateCouple").addEventListener("click",async()=>{try{await createCouple()}catch(err){status(err.message,true)}});
  $("cloudJoinForm").addEventListener("submit",async e=>{try{await joinCouple(e)}catch(err){status(err.message,true)}});
  $("cloudShareOptions").addEventListener("change",e=>{const input=e.target.closest("[data-cloud-share]");if(!input)return;share[input.dataset.cloudShare]=input.checked;localStorage.setItem(SHARE_KEY,JSON.stringify(share));status("Préférences de partage enregistrées sur cet appareil. Elles seront appliquées à la prochaine synchronisation.")});
  $("cloudSyncNow").addEventListener("click",async()=>{try{$("cloudSyncNow").disabled=true;status("Synchronisation en cours…");await syncData()}catch(err){status(err.message,true)}finally{$("cloudSyncNow").disabled=false}});
  $("cloudCopyInvite").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("cloudInviteCode").textContent);status("Code copié.")}catch{status("Copie non disponible : sélectionne le code et copie-le manuellement.",true)}});
  client.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;setAuthView(!!user);if(user){$("cloudEmailLabel").textContent=user.email||"Compte connecté";setProfileIndex(profileIndex());setTimeout(async()=>{try{await saveProfile();await loadCouple()}catch(err){status(err.message,true)}},0)}});
  await refreshAuth();
 }catch(err){$("cloudLoading").textContent="Connexion au service indisponible : "+err.message;status("Impossible de charger le service de compte. Vérifie ta connexion Internet.",true)}
}
setProfileIndex(profileIndex());renderShare();init();
window.addEventListener("mycoach:cloudsynced",()=>{const s=$("profileSelect");if(s)s.dispatchEvent(new Event("change"))});
})();