/* ADVERTISER - app logic (works with your existing Supabase setup) */
const SUPABASE_URL = "https://dtmqevixskrlvygeosjz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FA7JgOaTnjvh8ifqDlqtSQ_yE9p5Aum";
const STORAGE_BUCKET = "ADVERTISEMENT-MEDIA";
const MAX_IMG_BYTES = 2 * 1024 * 1024;
const SUPPORT_EMAIL = "mbadavidoluchukwu@gmail.com";
const BOOST_WEIGHT = 5; // boosted ads appear about 5x more often in the random feed
const SUBS = {
  'Technology':['Phones','Computers','Accessories','Software & Apps','Gaming'],
  'Fashion':['Men','Women','Kids','Shoes','Bags & Accessories'],
  'Food & Drinks':['Restaurants','Snacks','Drinks','Groceries','Catering'],
  'Real Estate':['For rent','For sale','Land','Shops & Offices'],
  'Vehicles':['Cars','Motorcycles','Trucks','Spare parts'],
  'Education':['Schools','Courses','Tutoring','Books'],
  'Health & Beauty':['Salon','Skincare','Fitness','Clinics'],
  'Jobs':['Full-time','Part-time','Freelance','Internships'],
  'Business':['Services','Wholesale','Consulting','Startups'],
  'Entertainment':['Events','Music','Movies','Comedy'],
  'Agriculture':['Crops','Livestock','Farm tools','Produce']
};

/* Until the Supabase library loads, sb is an offline stand-in so buttons never crash */
const offline = () => new Proxy(function () {}, { get: (t, k) => k === 'then' ? (res) => res({ data: null, error: { message: 'No connection yet. Please try again.' } }) : offline(), apply: () => offline() });
let sb = offline();
const LIB_URLS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'https://unpkg.com/@supabase/supabase-js@2', 'https://cdnjs.cloudflare.com/ajax/libs/supabase-js/2.45.4/supabase.min.js'];
function loadLib(i = 0) {
  return new Promise((res, rej) => {
    if (window.supabase) return res();
    if (i >= LIB_URLS.length) return rej(new Error('lib'));
    const s = document.createElement('script'); let done = false;
    const next = () => { if (done) return; done = true; clearTimeout(t); loadLib(i + 1).then(res, rej); };
    const t = setTimeout(next, 25000);
    s.onload = () => { if (window.supabase) { done = true; clearTimeout(t); res(); } else next(); };
    s.onerror = next; s.src = LIB_URLS[i]; document.head.appendChild(s);
  });
}
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nativeOpen = window.open.bind(window);
let user = null, avatarUrl = '', cats = [], ads = [], cur = null;
const reg = {}, state = { cat: null, sub: null, q: '' };

function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2800); }
const money = a => (a.price === null || a.price === undefined || a.price === '') ? 'Contact for price' : '₦' + Number(a.price).toLocaleString('en-NG');
const isBoosted = a => a.boost_status === 'active' && (!a.boost_until || new Date(a.boost_until) > new Date());
const getSaved = () => { try { return JSON.parse(localStorage.getItem('advertiser_saved_ids') || '[]'); } catch (e) { return []; } };
const setSaved = ids => localStorage.setItem('advertiser_saved_ids', JSON.stringify(ids));
const isSaved = id => getSaved().includes(String(id));

/* ---------- Signed image URLs (private bucket) ---------- */
const urlCache = {};
async function signPaths(paths) {
  const now = Date.now();
  const need = [...new Set(paths.filter(p => p && !/^https?:/.test(p) && !(urlCache[p] && urlCache[p].exp > now)))];
  for (let i = 0; i < need.length; i += 100) {
    const { data } = await sb.storage.from(STORAGE_BUCKET).createSignedUrls(need.slice(i, i + 100), 3600);
    (data || []).forEach(d => { if (d.signedUrl && d.path) urlCache[d.path] = { url: d.signedUrl, exp: now + 3300000 }; });
  }
}
const imgUrl = p => !p ? '' : /^https?:/.test(p) ? p : (urlCache[p]?.url || '');

/* ---------- Theme ---------- */
function applyTheme() {
  const t = localStorage.getItem('theme') || 'system';
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme:dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#181b22' : '#ffffff';
  $('themeBtn').textContent = dark ? '☀' : '☾';
}
$('themeBtn').onclick = () => { localStorage.setItem('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); applyTheme(); };
$('themeSelect').onchange = e => { localStorage.setItem('theme', e.target.value); applyTheme(); };

/* ---------- Overlays + links stay inside the app ---------- */
const OV = ['viewer', 'authPage', 'adDetails'];
function openOv(id) { $(id).classList.add('active'); history.pushState({ ov: id }, ''); }
addEventListener('popstate', () => {
  for (const id of OV) if ($(id).classList.contains('active')) { $(id).classList.remove('active'); if (id === 'viewer') $('viewerFrame').src = 'about:blank'; break; }
});
function embedUrl(u) {
  try {
    const x = new URL(u), h = x.hostname.replace('www.', '');
    if (h === 'youtu.be') return 'https://www.youtube.com/embed/' + x.pathname.slice(1);
    if (h.endsWith('youtube.com')) { const id = x.searchParams.get('v') || (x.pathname.match(/\/(shorts|embed)\/([\w-]+)/) || [])[2]; if (id) return 'https://www.youtube.com/embed/' + id; }
    if (h.endsWith('tiktok.com')) { const m = x.pathname.match(/video\/(\d+)/); if (m) return 'https://www.tiktok.com/embed/v2/' + m[1]; }
  } catch (e) {}
  return u;
}
function openLink(u) {
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  $('viewerTitle').textContent = u.replace(/^https?:\/\/(www\.)?/, '');
  $('viewerFrame').src = embedUrl(u);
  $('viewerExt').onclick = () => nativeOpen(u, '_blank');
  openOv('viewer');
}
window.open = u => { if (u) openLink(u); return null; };

/* ---------- Navigation ---------- */
const NEEDS_LOGIN = ['myAds', 'payments', 'upload'];
function sizeFeed() { // exactly 2 rows x 2 cards (4 ads) fill the screen, then scroll
  const f = $('advertisementFeed'), cs = getComputedStyle(f);
  const h = f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (h > 100) f.style.setProperty('--rowh', ((h - 10) / 2) + 'px');
}
function showPage(p) {
  document.querySelectorAll('.page').forEach(x => x.classList.remove('active'));
  $(p + 'Page').classList.add('active');
  const tab = ['home', 'saved', 'upload', 'profile'].includes(p) ? p : 'profile';
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page === tab));
  $(p + 'Page').scrollTop = 0;
  if (p === 'home') sizeFeed();
  if (p === 'saved') renderSaved();
  if (p === 'myAds') loadMyAds();
  if (p === 'payments') loadPayments();
  if (p === 'settings') fillSettings();
}
function go(p) {
  if (NEEDS_LOGIN.includes(p) && !user) return openAuth();
  if (p === 'home' && $('homePage').classList.contains('active')) { shuffleAds(); renderFeed(); $('advertisementFeed').scrollTop = 0; }
  showPage(p);
}
addEventListener('resize', sizeFeed);
document.addEventListener('click', e => {
  if (e.target.closest('[data-retry]')) { start(); return; }
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
  const n = e.target.closest('.nav-btn'); if (n) { go(n.dataset.page); return; }
  if (e.target.closest('[data-close]')) { history.back(); return; }
  const c = e.target.closest('.ad-card'); if (c) { openDetails(reg[c.dataset.id]); return; }
  const a = e.target.closest('a[href]');
  if (a && /^https?:/i.test(a.href) && new URL(a.href).origin !== location.origin) { e.preventDefault(); openLink(a.href); }
});

/* ---------- Auth ---------- */
function openAuth() { if (!$('authPage').classList.contains('active')) openOv('authPage'); }
function authTab(t) { ['login', 'signup'].forEach(x => { $(x + 'Tab').classList.toggle('active', x === t); $(x + 'Form').classList.toggle('active', x === t); }); }
$('loginTab').onclick = () => authTab('login'); $('signupTab').onclick = () => authTab('signup');
$('profileAuthBtn').onclick = openAuth;
$('loginForm').onsubmit = async e => {
  e.preventDefault(); const m = $('loginMessage'); m.textContent = 'Signing in...';
  const { error } = await sb.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value });
  if (error) { m.textContent = error.message; return; }
  m.textContent = ''; e.target.reset(); history.back();
};
$('signupForm').onsubmit = async e => {
  e.preventDefault(); const m = $('signupMessage');
  if ($('signupPassword').value !== $('signupConfirmPassword').value) { m.textContent = 'Passwords do not match.'; return; }
  m.textContent = 'Creating account...';
  const { data, error } = await sb.auth.signUp({ email: $('signupEmail').value.trim(), password: $('signupPassword').value, options: { data: { full_name: $('signupName').value.trim() } } });
  if (error) { m.textContent = error.message; return; }
  if (!data.session) { m.textContent = 'Account created. Check your email to confirm, then login.'; return; }
  e.target.reset(); history.back();
};
$('forgotBtn').onclick = async () => {
  const em = $('loginEmail').value.trim(), m = $('loginMessage');
  if (!em) { m.textContent = 'Type your email above first.'; return; }
  const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin });
  m.textContent = error ? error.message : 'Password reset link sent to your email.';
};
async function logout() { await sb.auth.signOut(); toast('Logged out'); showPage('home'); }
$('logoutBtn').onclick = logout; $('settingsLogoutBtn').onclick = logout;

async function refreshUser() {
  document.body.classList.toggle('logged-out', !user);
  avatarUrl = '';
  const ap = user?.user_metadata?.avatar_path;
  if (ap) { const { data } = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(ap, 86400); avatarUrl = data?.signedUrl || ''; }
  paintProfile();
}
function paintProfile() {
  const n = user?.user_metadata?.full_name || '';
  $('profileName').textContent = user ? (n || 'Your account') : 'Welcome to ADVERTISER';
  $('profileEmail').textContent = user?.email || '';
  $('profileAuthBtn').hidden = !!user; $('logoutBtn').hidden = !user; $('avatarEdit').hidden = !user;
  const av = $('profileAvatar');
  av.style.backgroundImage = avatarUrl ? `url("${avatarUrl}")` : '';
  av.textContent = avatarUrl ? '' : (n || user?.email || 'A')[0].toUpperCase();
}

/* ---------- Images ---------- */
function compress(file, max, q = 0.85) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? res(b) : rej(new Error('Could not process image')), 'image/jpeg', q);
    };
    img.onerror = () => rej(new Error('That file is not a valid image'));
    img.src = URL.createObjectURL(file);
  });
}
$('avatarEdit').onclick = $('profileAvatar').onclick = $('changePhotoBtn').onclick = () => user ? $('avatarInput').click() : openAuth();
$('avatarInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !user) return;
  if (!f.type.startsWith('image/')) return toast('Choose an image file');
  try {
    toast('Uploading photo...');
    const blob = await compress(f, 400), path = `${user.id}/avatar-${Date.now()}.jpg`, old = user.user_metadata?.avatar_path;
    const up = await sb.storage.from(STORAGE_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    const u = await sb.auth.updateUser({ data: { avatar_path: path } });
    if (u.error) throw u.error;
    user = u.data.user; if (old) sb.storage.from(STORAGE_BUCKET).remove([old]);
    await refreshUser(); toast('Profile picture updated');
  } catch (err) { toast(err.message || 'Upload failed'); }
};

/* ---------- Feed (random order, boosted ads shown more often) ---------- */
function shuffleAds() {
  ads = ads.map(a => ({ a, k: Math.pow(Math.random(), 1 / (isBoosted(a) ? BOOST_WEIGHT : 1)) })).sort((x, y) => y.k - x.k).map(x => x.a);
}
function card(a, badge) {
  reg[a.id] = a;
  const u = imgUrl(a.image_url), img = u ? `<img loading="lazy" src="${esc(u)}" alt="">` : '<div class="noimg"></div>';
  const st = badge ? `<span class="tag st ${a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : ''}">${esc(a.status)}</span>` : '';
  return `<div class="ad-card" data-id="${a.id}">${img}${isBoosted(a) ? '<span class="tag">Sponsored</span>' : ''}${st}<div class="ad-card-content"><small>${esc(a.ad_type || '')}</small><h3>${esc(a.title)}</h3><p>${money(a)}</p></div></div>`;
}
async function loadAds() {
  const { data, error } = await sb.from('advertisements').select('*').eq('status', 'approved').order('created_at', { ascending: false }).limit(300);
  if (error) { $('advertisementFeed').innerHTML = `<p class="loading-text">Could not load: ${esc(error.message)}</p>`; return; }
  ads = data || []; await signPaths(ads.map(a => a.image_url)); shuffleAds(); renderFeed();
}
function renderFeed() {
  const q = state.q.toLowerCase();
  const list = ads.filter(a => (!state.cat || a.category_id === state.cat) && (!state.sub || a.subcategory === state.sub) &&
    (!q || `${a.title} ${a.description || ''} ${a.ad_type || ''} ${a.location || ''}`.toLowerCase().includes(q)));
  $('advertisementFeed').innerHTML = list.length ? list.map(a => card(a)).join('') : '<p class="loading-text">No advertisements found yet.</p>';
  sizeFeed();
}
function renderChips() {
  $('categoryList').innerHTML = `<button class="chip ${!state.cat ? 'active' : ''}" data-c="">All</button>` +
    cats.map(c => `<button class="chip ${state.cat === c.id ? 'active' : ''}" data-c="${c.id}">${esc(c.name)}</button>`).join('');
  const cat = cats.find(c => c.id === state.cat), subs = cat ? SUBS[cat.name] : null;
  $('subList').hidden = !subs;
  if (subs) $('subList').innerHTML = `<button class="chip ${!state.sub ? 'active' : ''}" data-s="">All ${esc(cat.name)}</button>` +
    subs.map(s => `<button class="chip ${state.sub === s ? 'active' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('');
  sizeFeed();
}
$('categoryList').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; state.cat = b.dataset.c ? Number(b.dataset.c) : null; state.sub = null; renderChips(); renderFeed(); $('advertisementFeed').scrollTop = 0; };
$('subList').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; state.sub = b.dataset.s || null; renderChips(); renderFeed(); $('advertisementFeed').scrollTop = 0; };
const doSearch = () => { state.q = $('homeSearch').value.trim(); renderFeed(); $('advertisementFeed').scrollTop = 0; };
$('homeSearchBtn').onclick = () => { doSearch(); $('homeSearch').blur(); }; $('homeSearch').oninput = doSearch;
$('homeSearch').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

async function loadCategories() {
  const { data } = await sb.from('categories').select('*').order('name');
  const all = data || [];
  cats = all.filter(c => c.name !== 'Other').concat(all.filter(c => c.name === 'Other'));
  renderChips();
  $('adCategory').innerHTML = '<option value="">Select category</option>' + cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
}
$('adCategory').onchange = () => {
  const c = cats.find(x => x.id === Number($('adCategory').value)), s = (c && SUBS[c.name]) || [];
  $('adSub').innerHTML = '<option value="">None</option>' + s.map(x => `<option>${esc(x)}</option>`).join('');
};

/* ---------- Lists ---------- */
function renderSaved() {
  const ids = getSaved(), list = ads.filter(a => ids.includes(String(a.id)));
  $('savedResults').innerHTML = list.length ? list.map(a => card(a)).join('') : '<p class="loading-text">No saved advertisements yet. Open any ad and tap Save.</p>';
}
async function loadMyAds() {
  const box = $('myAdsResults'); box.innerHTML = '<p class="loading-text">Loading...</p>';
  const { data, error } = await sb.from('advertisements').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
  if (error) { box.innerHTML = `<p class="loading-text">${esc(error.message)}</p>`; return; }
  await signPaths((data || []).map(a => a.image_url));
  box.innerHTML = (data || []).length ? data.map(a => card(a, true)).join('') : '<p class="loading-text">You have not published any advertisement yet.</p>';
}
async function loadPayments() {
  const box = $('paymentsList'); box.innerHTML = '<p class="loading-text">Loading...</p>';
  const { data } = await sb.from('payments').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
  box.innerHTML = (data || []).length
    ? data.map(p => `<div class="pay-row"><div><b>${p.purpose === 'boost' ? 'Advertisement boost' : 'Premium'}</b><small>${new Date(p.created_at).toLocaleDateString()}</small></div><div style="text-align:right"><b>₦${(p.amount_kobo / 100).toLocaleString()}</b><small>${esc(p.status)}</small></div></div>`).join('')
    : '<p class="loading-text">No payments yet.</p>';
}

/* ---------- Details ---------- */
function openDetails(a) {
  if (!a) return; cur = a;
  const u = imgUrl(a.image_url); $('detailImage').src = u; $('detailImage').hidden = !u;
  const cat = cats.find(c => c.id === a.category_id);
  $('detailCategory').textContent = [cat?.name, a.subcategory, a.ad_type].filter(Boolean).join(' • ');
  $('detailTitle').textContent = a.title; $('detailPrice').textContent = money(a);
  $('detailDescription').textContent = a.description || '';
  $('detailLocation').textContent = a.location ? '📍 ' + a.location : '';
  $('detailContact').textContent = a.contact_info ? '☎ ' + a.contact_info : '';
  const own = user && String(a.user_id) === String(user.id);
  $('detailViews').textContent = own ? `👁 ${a.views || 0} views` : '';
  $('mainAdAction').hidden = !a.external_url; $('mainAdAction').textContent = (a.button_text || '').trim() || 'Visit Website';
  $('saveAdBtn').textContent = isSaved(a.id) ? '♥ Saved' : '♡ Save advertisement';
  $('deleteAdBtn').hidden = !own;
  $('boostAdBtn').hidden = !(own && ['none', 'expired', null, undefined].includes(a.boost_status));
  if (!$('adDetails').classList.contains('active')) openOv('adDetails');
  $('adDetails').scrollTop = 0;
  if (!own && a.status === 'approved') sb.rpc('increment_views', { p_id: a.id }).then(() => {}, () => {});
}
$('mainAdAction').onclick = () => cur?.external_url && openLink(cur.external_url);
$('saveAdBtn').onclick = () => {
  if (!cur) return; let ids = getSaved(); const id = String(cur.id);
  if (ids.includes(id)) ids = ids.filter(x => x !== id); else ids.push(id);
  setSaved(ids); $('saveAdBtn').textContent = ids.includes(id) ? '♥ Saved' : '♡ Save advertisement';
};
$('shareAdBtn').onclick = async () => {
  const d = { title: cur.title, text: cur.title + ' on ADVERTISER', url: cur.external_url || location.href };
  try { navigator.share ? await navigator.share(d) : (await navigator.clipboard.writeText(d.url), toast('Link copied')); } catch (e) {}
};
$('reportAdBtn').onclick = async () => {
  const r = prompt('Why are you reporting this advertisement? (spam, scam, inappropriate, other)'); if (!r) return;
  const { error } = await sb.from('reports').insert({ advertisement_id: cur.id, reporter_id: user?.id || null, reason: r.trim().slice(0, 500) });
  toast(error ? 'Could not submit report: ' + error.message : 'Report submitted. Thank you.');
};
$('deleteAdBtn').onclick = async () => {
  if (!confirm('Delete this advertisement permanently?')) return;
  if (cur.image_url) await sb.storage.from(STORAGE_BUCKET).remove([cur.image_url]);
  const { error } = await sb.from('advertisements').delete().eq('id', cur.id).eq('user_id', user.id);
  if (error) return toast(error.message);
  toast('Deleted'); history.back(); loadMyAds(); loadAds();
};
$('boostAdBtn').onclick = async () => {
  if (!confirm('Boost this advertisement for ₦1,000? Boosted ads are shown to more people.')) return;
  const { error } = await sb.rpc('request_boost', { p_id: cur.id });
  if (error) return toast(error.message);
  cur.boost_status = 'requested'; $('boostAdBtn').hidden = true; toast('Boost requested. See Payment history.');
};

/* ---------- Upload ---------- */
function thumbError(msg) { $('thumbError').textContent = msg || ''; }
$('adThumbnail').onchange = e => {
  const f = e.target.files[0]; $('thumbnailPreview').innerHTML = ''; thumbError('');
  if (!f) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { thumbError('Choose a JPG, PNG or WebP image.'); e.target.value = ''; return; }
  if (f.size > MAX_IMG_BYTES) { thumbError('This image is ' + (f.size / 1048576).toFixed(1) + ' MB. Image must not exceed 2 MB.'); e.target.value = ''; return; }
  $('thumbnailPreview').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="Thumbnail preview">`;
};
$('advertisementForm').onsubmit = async e => {
  e.preventDefault(); if (!user) return openAuth();
  const m = $('uploadMessage'), btn = $('publishAdBtn'), file = $('adThumbnail').files[0];
  m.textContent = '';
  if (!file) { thumbError('Please choose a thumbnail image.'); return; }
  if (file.size > MAX_IMG_BYTES) { thumbError('Image must not exceed 2 MB.'); return; }
  let link = $('externalUrl').value.trim(); if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
  try { new URL(link); } catch (x) { m.textContent = 'Enter a valid advertisement link.'; return; }
  btn.disabled = true; btn.textContent = 'Publishing...';
  let path = null;
  try {
    const blob = await compress(file, 1200);
    path = `${user.id}/${crypto.randomUUID()}.jpg`;
    const up = await sb.storage.from(STORAGE_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (up.error) throw new Error('Thumbnail upload failed: ' + up.error.message);
    const price = $('adPrice').value;
    const row = {
      user_id: user.id, category_id: Number($('adCategory').value), subcategory: $('adSub').value || null,
      ad_type: $('adType').value, title: $('adTitle').value.trim(), description: $('adDescription').value.trim(),
      image_url: path, external_url: link, button_text: $('adButtonTextCustom').value.trim() || $('adButtonText').value,
      price: price === '' ? null : Number(price), location: $('adLocation').value.trim() || null,
      contact_info: $('adContact').value.trim() || null, status: 'approved'
    };
    let r = await sb.from('advertisements').insert(row).select('id').single();
    if (r.error && /subcategory/i.test(r.error.message)) { delete row.subcategory; r = await sb.from('advertisements').insert(row).select('id').single(); }
    if (r.error) { await sb.storage.from(STORAGE_BUCKET).remove([path]); throw r.error; }
    let msg = 'Published! Your advertisement is live.';
    if ($('boostCheck').checked) { const b = await sb.rpc('request_boost', { p_id: r.data.id }); msg += b.error ? ' Boost request failed; try again from My advertisements.' : ' Boost requested.'; }
    e.target.reset(); $('thumbnailPreview').innerHTML = ''; thumbError(''); $('adSub').innerHTML = '<option value="">None</option>';
    toast(msg); await loadAds(); showPage('home');
  } catch (err) { console.error(err); m.textContent = err.message || 'Could not publish advertisement.'; }
  btn.disabled = false; btn.textContent = 'Publish advertisement';
};

/* ---------- Settings ---------- */
function fillSettings() {
  $('themeSelect').value = localStorage.getItem('theme') || 'system';
  $('settingsName').value = user?.user_metadata?.full_name || '';
}
$('settingsForm').onsubmit = async e => {
  e.preventDefault(); const n = $('settingsName').value.trim(); if (!n) return;
  const { data, error } = await sb.auth.updateUser({ data: { full_name: n } });
  if (error) return toast(error.message);
  user = data.user; paintProfile(); toast('Name updated');
};
$('passwordForm').onsubmit = async e => {
  e.preventDefault(); const { error } = await sb.auth.updateUser({ password: $('newPassword').value });
  toast(error ? error.message : 'Password changed'); if (!error) e.target.reset();
};
$('clearSavedBtn').onclick = () => { if (!confirm('Clear all saved advertisements?')) return; setSaved([]); toast('Saved advertisements cleared'); };
$('shareAppBtn').onclick = async () => { const d = { title: 'ADVERTISER', text: 'Check out ADVERTISER', url: location.origin }; try { navigator.share ? await navigator.share(d) : (await navigator.clipboard.writeText(d.url), toast('Link copied')); } catch (e) {} };
$('supportLink').href = 'mailto:' + SUPPORT_EMAIL + '?subject=ADVERTISER support';

/* ---------- Start ---------- */
applyTheme();
matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change', applyTheme);
let started = false;
async function start() {
  $('advertisementFeed').innerHTML = '<p class="loading-text">Connecting...</p>';
  try { await loadLib(); }
  catch (e) { $('advertisementFeed').innerHTML = '<p class="loading-text">Could not connect. Check your internet.<br><br><button class="chip active" data-retry>Retry</button></p>'; return; }
  if (!started) {
    started = true; sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    sb.auth.onAuthStateChange((ev, s) => { user = s?.user || null; setTimeout(refreshUser, 0); });
  }
  try { const { data } = await sb.auth.getSession(); user = data?.session?.user || null; } catch (e) {}
  await Promise.all([refreshUser(), loadCategories()]); await loadAds();
}
start();
