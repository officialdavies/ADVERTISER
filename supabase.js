const SUPABASE_URL = "https://dtmqevixskrlvygeosjz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FA7JgOaTnjvh8ifqDlqtSQ_yE9p5Aum";
const advertiserDB = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const STORAGE_BUCKET = "ADVERTISEMENT-MEDIA";
const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;
let currentUser = null;
let categories = [];
let advertisements = [];
let selectedAd = null;
let activeCategory = "all";
let currentSearch = "";

function getSavedIds(){ try{ return JSON.parse(localStorage.getItem("advertiser_saved_ids")||"[]"); }catch{ return []; } }
function setSavedIds(ids){ localStorage.setItem("advertiser_saved_ids", JSON.stringify(ids)); }
const getElement = (id) => document.getElementById(id);
function showMessage(id, message, isError=false){ const el=getElement(id); if(!el) return; el.textContent=message; el.style.color=isError?"#d93025":"#16803c"; }
function formatPrice(price){ if(price===null||price===undefined||price==="") return "Contact for price"; return "₦"+Number(price).toLocaleString("en-NG"); }
function validExternalURL(v){ try{ const u=new URL(v); return u.protocol==="https:"||u.protocol==="http:"; }catch{ return false; } }
function getButtonText(ad){ return (ad && ad.button_text ? String(ad.button_text).trim() : "") || "Visit Website"; }

function showPage(pageName){
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  const page=getElement(pageName+"Page"); if(page) page.classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active", b.dataset.page===pageName));
  getElement("adDetails")?.classList.remove("active");
  if(pageName==="home") loadAdvertisements();
  if(pageName==="saved") renderSavedFeed();
  if(pageName==="profile") refreshUser();
  if(pageName==="myAds") renderMyAds();
  if(pageName==="settings" && currentUser) getElement("settingsName").value = currentUser.user_metadata?.full_name || "";
  if(pageName==="upload" && !currentUser) showAuth("login");
}
document.querySelectorAll(".nav-btn").forEach(b=>b.addEventListener("click", ()=>showPage(b.dataset.page)));

function showAuth(type="login"){
  const page=getElement("authPage"); if(!page) return; page.classList.add("active"); showAuthTab(type);
}
function showAuthTab(type){
  getElement("loginForm")?.classList.toggle("active", type==="login");
  getElement("signupForm")?.classList.toggle("active", type==="signup");
  getElement("loginTab")?.classList.toggle("active", type==="login");
  getElement("signupTab")?.classList.toggle("active", type==="signup");
}
getElement("loginTab")?.addEventListener("click", ()=>showAuthTab("login"));
getElement("signupTab")?.addEventListener("click", ()=>showAuthTab("signup"));
getElement("authBackBtn")?.addEventListener("click", ()=>{ getElement("authPage")?.classList.remove("active"); showPage("profile"); });
getElement("profileAuthBtn")?.addEventListener("click", ()=>showAuth("login"));

getElement("signupForm")?.addEventListener("submit", async e=>{
  e.preventDefault();
  const name=getElement("signupName").value.trim();
  const email=getElement("signupEmail").value.trim();
  const password=getElement("signupPassword").value;
  const confirmPassword=getElement("signupConfirmPassword").value;
  if(password!==confirmPassword){ showMessage("signupMessage","Passwords do not match.",true); return; }
  const btn=getElement("signupSubmit"); btn.disabled=true; btn.textContent="Creating account...";
  const {data,error}=await advertiserDB.auth.signUp({email,password,options:{data:{full_name:name}}});
  btn.disabled=false; btn.textContent="Create account";
  if(error){ showMessage("signupMessage",error.message,true); return; }
  if(data.session){ showMessage("signupMessage","Account created successfully!"); await refreshUser(); getElement("authPage").classList.remove("active"); }
  else showMessage("signupMessage","Account created. Check your email if confirmation is required.");
});
getElement("loginForm")?.addEventListener("submit", async e=>{
  e.preventDefault();
  const email=getElement("loginEmail").value.trim();
  const password=getElement("loginPassword").value;
  const btn=getElement("loginSubmit"); btn.disabled=true; btn.textContent="Logging in...";
  const {error}=await advertiserDB.auth.signInWithPassword({email,password});
  btn.disabled=false; btn.textContent="Login";
  if(error){ showMessage("loginMessage",error.message,true); return; }
  showMessage("loginMessage","Login successful!"); await refreshUser(); getElement("authPage").classList.remove("active"); showPage("home");
});
async function refreshUser(){
  const {data,error}=await advertiserDB.auth.getUser();
  currentUser=error?null:data.user;
  getElement("profileName").textContent=currentUser?.user_metadata?.full_name||"Welcome to ADVERTISER";
  getElement("profileEmail").textContent=currentUser?.email||"";
  getElement("profileAuthBtn").textContent=currentUser?"Account logged in":"Login / Sign up";
  getElement("logoutBtn").style.display=currentUser?"block":"none";
  return currentUser;
}
async function doLogout(){
  const {error}=await advertiserDB.auth.signOut();
  if(error){ alert(error.message); return; }
  currentUser=null; await refreshUser(); showPage("home");
}
getElement("logoutBtn")?.addEventListener("click", doLogout);
getElement("settingsLogoutBtn")?.addEventListener("click", doLogout);
advertiserDB.auth.onAuthStateChange(()=>{ setTimeout(refreshUser,0); });

async function loadCategories(){
  const {data,error}=await advertiserDB.from("categories").select("*").order("name");
  if(error){ console.error(error.message); categories=[]; }
  else categories=data||[];
  renderCategories();
}
function renderCategories(){
  const c=getElement("categoryList"); if(!c) return; c.innerHTML="";
  const all=document.createElement("button"); all.className="category-item"+(activeCategory==="all"?" active":""); all.textContent="All"; all.onclick=()=>selectCategory("all"); c.appendChild(all);
  categories.forEach(cat=>{ const b=document.createElement("button"); b.className="category-item"+(activeCategory===String(cat.id)?" active":""); b.textContent=cat.name; b.onclick=()=>selectCategory(String(cat.id)); c.appendChild(b); });
}
function selectCategory(id){ activeCategory=id; renderCategories(); renderAdvertisementFeed(); }

async function uploadThumbnail(file){
  if(!currentUser) throw new Error("Please log in before publishing.");
  const allowed=["image/jpeg","image/png","image/webp"];
  if(!allowed.includes(file.type)) throw new Error("Only JPG, PNG and WebP thumbnails are allowed.");
  if(file.size>MAX_THUMBNAIL_BYTES) throw new Error("Your thumbnail must not exceed 2 MB.");
  const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
  const path=currentUser.id+"/"+crypto.randomUUID()+"."+ext;
  const {error}=await advertiserDB.storage.from(STORAGE_BUCKET).upload(path,file,{contentType:file.type,upsert:false});
  if(error) throw new Error("Thumbnail upload failed: "+error.message);
  return path;
}
async function getThumbnailURL(path){
  if(!path) return "";
  const {data,error}=await advertiserDB.storage.from(STORAGE_BUCKET).createSignedUrl(path,3600);
  if(error){ console.error(error.message); return ""; }
  return data.signedUrl;
}
getElement("adThumbnail")?.addEventListener("change", e=>{
  const file=e.target.files[0]; const preview=getElement("thumbnailPreview"); preview.innerHTML=""; if(!file) return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)){ showMessage("uploadMessage","Choose a JPG, PNG or WebP image.",true); e.target.value=""; return; }
  if(file.size>MAX_THUMBNAIL_BYTES){ showMessage("uploadMessage","Image must not exceed 2 MB.",true); e.target.value=""; return; }
  const img=document.createElement("img"); img.alt="Thumbnail preview"; img.src=URL.createObjectURL(file); preview.appendChild(img);
});

getElement("advertisementForm")?.addEventListener("submit", async e=>{
  e.preventDefault();
  if(!currentUser){ showAuth("login"); return; }
  const type=getElement("adType").value;
  const title=getElement("adTitle").value.trim();
  const description=getElement("adDescription").value.trim();
  const file=getElement("adThumbnail").files[0];
  const externalURL=getElement("externalUrl").value.trim();
  const priceValue=getElement("adPrice").value;
  const location=getElement("adLocation").value.trim();
  const contact=getElement("adContact").value.trim();
  const buttonText=(getElement("adButtonTextCustom")?.value.trim()||"") || (getElement("adButtonText")?.value||"Visit Website");
  if(!type||!title||!description||!file||!externalURL){ showMessage("uploadMessage","Please complete all required fields.",true); return; }
  if(!validExternalURL(externalURL)){ showMessage("uploadMessage","Enter a valid external link beginning with http:// or https://.",true); return; }
  const btn=getElement("publishAdBtn"); btn.disabled=true; btn.textContent="Publishing...";
  let uploadedPath=null;
  try{
    uploadedPath=await uploadThumbnail(file);
    const ad={ user_id:currentUser.id, title, description, ad_type:type, image_url:uploadedPath, external_url:externalURL, button_text:buttonText, price:priceValue===""?null:Number(priceValue), location:location||null, contact_info:contact||null, status:"approved" };
    const {error}=await advertiserDB.from("advertisements").insert(ad);
    if(error){ await advertiserDB.storage.from(STORAGE_BUCKET).remove([uploadedPath]); throw error; }
    showMessage("uploadMessage","Your advertisement has been published!");
    getElement("advertisementForm").reset(); getElement("thumbnailPreview").innerHTML="";
    await loadAdvertisements(); showPage("home");
  }catch(err){ console.error(err); showMessage("uploadMessage",err.message||"Could not publish advertisement.",true); }
  finally{ btn.disabled=false; btn.textContent="Publish advertisement"; }
});

async function loadAdvertisements(){
  const {data,error}=await advertiserDB.from("advertisements").select("*").eq("status","approved").order("created_at",{ascending:false});
  if(error){ getElement("advertisementFeed").innerHTML='<p class="empty-message">Could not load: '+error.message+'</p>'; return; }
  advertisements=data||[]; renderAdvertisementFeed();
}
function makeAdCard(ad, imageURL){
  const card=document.createElement("article"); card.className="ad-card";
  const img=document.createElement("img"); img.src=imageURL; img.alt=ad.title||"Advertisement thumbnail"; img.loading="lazy";
  const content=document.createElement("div"); content.className="ad-card-content";
  const title=document.createElement("h3"); title.textContent=ad.title;
  const type=document.createElement("p"); type.textContent=ad.ad_type||"Advertisement";
  const price=document.createElement("p"); price.textContent=formatPrice(ad.price);
  content.append(type,title,price); card.append(img,content);
  card.addEventListener("click", ()=>openAdvertisement(ad));
  return card;
}
async function renderAdvertisementFeed(){
  const container=getElement("advertisementFeed"); if(!container) return;
  let results=advertisements.filter(ad=>{
    const matchesCategory=activeCategory==="all"||String(ad.category_id)===activeCategory||String(ad.ad_type)===activeCategory;
    const searchText=((ad.title||"")+" "+(ad.description||"")+" "+(ad.ad_type||"")+" "+(ad.location||"")).toLowerCase();
    return matchesCategory && searchText.includes(currentSearch.toLowerCase());
  });
  container.innerHTML="";
  if(!results.length){ container.innerHTML='<p class="empty-message">No advertisements found yet.</p>'; return; }
  for(const ad of results){ container.appendChild(makeAdCard(ad, await getThumbnailURL(ad.image_url))); }
}
async function renderSavedFeed(){
  const container=getElement("savedResults"); if(!container) return;
  const savedIds=getSavedIds();
  if(!advertisements.length) await loadAdvertisements();
  const savedAds=advertisements.filter(ad=>savedIds.includes(String(ad.id)));
  container.innerHTML="";
  if(!savedAds.length){ container.innerHTML='<p class="empty-message">No saved advertisements yet. Tap Save on any ad to keep it here.</p>'; return; }
  for(const ad of savedAds){ container.appendChild(makeAdCard(ad, await getThumbnailURL(ad.image_url))); }
}
async function renderMyAds(){
  const container=getElement("myAdsResults"); if(!container) return;
  if(!currentUser){ container.innerHTML='<p class="empty-message">Please login to see your advertisements.</p>'; return; }
  container.innerHTML='<p class="loading-text">Loading your advertisements...</p>';
  const {data,error}=await advertiserDB.from("advertisements").select("*").eq("user_id",currentUser.id).order("created_at",{ascending:false});
  if(error){ container.innerHTML='<p class="empty-message">Could not load your advertisements.</p>'; return; }
  container.innerHTML="";
  if(!data.length){ container.innerHTML='<p class="empty-message">You have not published any advertisement yet.</p>'; return; }
  for(const ad of data){
    const card=makeAdCard(ad, await getThumbnailURL(ad.image_url));
    const del=document.createElement("button"); del.textContent="Delete"; del.style.cssText="width:100%;padding:10px;background:#d93025;color:#fff;border:none;border-radius:0 0 12px 12px;cursor:pointer;";
    del.onclick=async (ev)=>{ ev.stopPropagation(); if(!confirm("Delete this advertisement?")) return; await deleteAd(ad); };
    card.appendChild(del); container.appendChild(card);
  }
}
async function deleteAd(ad){
  if(!currentUser || String(ad.user_id)!==String(currentUser.id)){ alert("You can only delete your own advertisement."); return; }
  if(ad.image_url) await advertiserDB.storage.from(STORAGE_BUCKET).remove([ad.image_url]);
  const {error}=await advertiserDB.from("advertisements").delete().eq("id",ad.id).eq("user_id",currentUser.id);
  if(error){ alert(error.message); return; }
  await loadAdvertisements(); renderMyAds(); getElement("adDetails")?.classList.remove("active");
}
async function openAdvertisement(ad){
  selectedAd=ad;
  getElement("detailImage").src=await getThumbnailURL(ad.image_url);
  getElement("detailCategory").textContent=ad.ad_type||"";
  getElement("detailTitle").textContent=ad.title||"";
  getElement("detailPrice").textContent=formatPrice(ad.price);
  getElement("detailDescription").textContent=ad.description||"";
  getElement("detailLocation").textContent=ad.location||"";
  getElement("mainAdAction").textContent=getButtonText(ad);
  const isSaved=getSavedIds().includes(String(ad.id));
  getElement("saveAdBtn").textContent=isSaved?"Unsave advertisement":"Save advertisement";
  const isMine=currentUser && String(ad.user_id)===String(currentUser.id);
  getElement("deleteAdBtn").style.display=isMine?"block":"none";
  getElement("adDetails").classList.add("active");
}
getElement("closeDetails")?.addEventListener("click", ()=>getElement("adDetails").classList.remove("active"));
getElement("mainAdAction")?.addEventListener("click", ()=>{ if(!selectedAd||!validExternalURL(selectedAd.external_url)) return; window.open(selectedAd.external_url,"_blank","noopener,noreferrer"); });
getElement("shareAdBtn")?.addEventListener("click", async ()=>{
  if(!selectedAd) return;
  if(navigator.share){ try{ await navigator.share({title:selectedAd.title,text:selectedAd.description,url:selectedAd.external_url}); }catch(e){ if(e.name!=="AbortError") console.error(e); } }
  else{ await navigator.clipboard.writeText(selectedAd.external_url); alert("Advertisement link copied."); }
});
getElement("saveAdBtn")?.addEventListener("click", ()=>{
  if(!selectedAd) return; let ids=getSavedIds(); const id=String(selectedAd.id);
  if(ids.includes(id)){ ids=ids.filter(x=>x!==id); getElement("saveAdBtn").textContent="Save advertisement"; }
  else{ ids.push(id); getElement("saveAdBtn").textContent="Unsave advertisement"; }
  setSavedIds(ids);
});
getElement("deleteAdBtn")?.addEventListener("click", async ()=>{ if(!selectedAd) return; if(!confirm("Delete this advertisement?")) return; await deleteAd(selectedAd); });
getElement("reportAdBtn")?.addEventListener("click", async ()=>{
  if(!selectedAd) return;
  const reason=prompt("Why are you reporting this advertisement? (spam, scam, inappropriate, other)");
  if(!reason) return;
  const {error}=await advertiserDB.from("reports").insert({ advertisement_id:selectedAd.id, reporter_id:currentUser?.id||null, reason:reason.trim() });
  if(error){ alert("Could not submit report: "+error.message); return; }
  alert("Report submitted. Thank you.");
});
function runSearch(value){ currentSearch=value.trim(); activeCategory="all"; renderCategories(); renderAdvertisementFeed(); }
getElement("homeSearchBtn")?.addEventListener("click", ()=>runSearch(getElement("homeSearch").value));
getElement("homeSearch")?.addEventListener("keydown", e=>{ if(e.key==="Enter") runSearch(e.target.value); });
getElement("headerSearchBtn")?.addEventListener("click", ()=>{ showPage("home"); getElement("homeSearch")?.focus(); });
getElement("boostInfoBtn")?.addEventListener("click", ()=>alert("Paid advertisement promotion is coming soon. You will be able to pay securely through Paystack to increase your advertisement visibility."));
getElement("myAdsBtn")?.addEventListener("click", ()=>{ if(!currentUser){ showAuth("login"); return; } showPage("myAds"); });
getElement("savedAdsBtn")?.addEventListener("click", ()=>showPage("saved"));
getElement("premiumBtn")?.addEventListener("click", ()=>alert("Premium membership is coming next - after Paystack is connected."));
getElement("myPaymentsBtn")?.addEventListener("click", ()=>alert("Payment history will appear after Paystack is connected."));
getElement("settingsBtn")?.addEventListener("click", ()=>{ if(!currentUser){ showAuth("login"); return; } showPage("settings"); });
getElement("helpBtn")?.addEventListener("click", ()=>showPage("help"));
getElement("settingsForm")?.addEventListener("submit", async e=>{
  e.preventDefault();
  const name=getElement("settingsName").value.trim(); if(!name) return;
  const {error}=await advertiserDB.auth.updateUser({data:{full_name:name}});
  if(error){ showMessage("settingsMessage",error.message,true); return; }
  await refreshUser(); showMessage("settingsMessage","Name updated!");
});
function applyTheme(){
  const savedTheme = localStorage.getItem("advertiser_theme") || "light";
  const isDark = savedTheme === "dark";
  document.body.classList.toggle("dark-mode", isDark);
  const toggle = getElement("darkModeToggle");
  if(toggle) toggle.checked = isDark;
}
getElement("darkModeToggle")?.addEventListener("change", (e)=>{
  const theme = e.target.checked ? "dark" : "light";
  localStorage.setItem("advertiser_theme", theme);
  applyTheme();
});
getElement("clearSavedBtn")?.addEventListener("click", ()=>{
  if(!confirm("Clear all saved advertisements?")) return;
  setSavedIds([]);
  alert("Saved advertisements cleared.");
  renderSavedFeed();
});
applyTheme();
async function startAdvertiser(){ await refreshUser(); await loadCategories(); await loadAdvertisements(); }
startAdvertiser();
