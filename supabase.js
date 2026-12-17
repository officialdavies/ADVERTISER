// ==========================================
// ADVERTISER - SUPABASE CONNECTION
// ==========================================

const SUPABASE_URL = "https://dtmqevixskrlvygeosjz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FA7JgOaTnjvh8ifqDlqtSQ_yE9p5Aum";

const advertiserDB = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const STORAGE_BUCKET = "ADVERTISEMENT-MEDIA";

let currentUser = null;
let categories = [];
let advertisements = [];
let selectedAd = null;
let activeCategory = "all";
let currentSearch = "";

// Saved ads are stored on this device for now
// so Saved works without a new database table yet.
function getSavedIds() {
  try {
    return JSON.parse(localStorage.getItem("advertiser_saved_ids") || "[]");
  } catch {
    return [];
  }
}
function setSavedIds(ids) {
  localStorage.setItem("advertiser_saved_ids", JSON.stringify(ids));
}

// ==========================================
// GENERAL HELPERS
// ==========================================

const getElement = (id) => document.getElementById(id);

function showMessage(id, message, isError = false) {
  const element = getElement(id);
  if (!element) return;
  element.textContent = message;
  element.style.color = isError ? "#d93025" : "#16803c";
}

function formatPrice(price) {
  if (price === null || price === undefined || price === "") {
    return "Contact for price";
  }
  return "₦" + Number(price).toLocaleString("en-NG");
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function validExternalURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function getButtonText(ad) {
  return (ad && ad.button_text ? String(ad.button_text).trim() : "") || "Visit Website";
}

// ==========================================
// PAGE NAVIGATION
// ==========================================

function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = getElement(pageName + "Page");
  if (page) page.classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageName
    );
  });

  getElement("adDetails")?.classList.remove("active");

  if (pageName === "home") loadAdvertisements();
  if (pageName === "saved") renderSavedFeed();
  if (pageName === "profile") refreshUser();
  if (pageName === "upload" && !currentUser) showAuth("login");
}

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// ==========================================
// AUTHENTICATION
// ==========================================

function showAuth(type = "login") {
  const page = getElement("authPage");
  if (!page) return;
  page.classList.add("active");
  showAuthTab(type);
}

function showAuthTab(type) {
  const loginForm = getElement("loginForm");
  const signupForm = getElement("signupForm");
  loginForm?.classList.toggle("active", type === "login");
  signupForm?.classList.toggle("active", type === "signup");
  getElement("loginTab")?.classList.toggle("active", type === "login");
  getElement("signupTab")?.classList.toggle("active", type === "signup");
}

getElement("loginTab")?.addEventListener("click", () => {
  showAuthTab("login");
});

getElement("signupTab")?.addEventListener("click", () => {
  showAuthTab("signup");
});

getElement("authBackBtn")?.addEventListener("click", () => {
  getElement("authPage")?.classList.remove("active");
  showPage("profile");
});

getElement("profileAuthBtn")?.addEventListener("click", () => {
  showAuth("login");
});

getElement("signupForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const name = getElement("signupName").value.trim();
  const email = getElement("signupEmail").value.trim();
  const password = getElement("signupPassword").value;
  const confirmPassword = getElement("signupConfirmPassword").value;
  if (password !== confirmPassword) {
    showMessage("signupMessage", "Passwords do not match.", true);
    return;
  }
  const button = getElement("signupSubmit");
  button.disabled = true;
  button.textContent = "Creating account...";
  const { data, error } = await advertiserDB.auth.signUp({
    email,
    password,
    options: { data: { full_name: name } }
  });
  button.disabled = false;
  button.textContent = "Create account";
  if (error) {
    showMessage("signupMessage", error.message, true);
    return;
  }
  if (data.session) {
    showMessage("signupMessage", "Account created successfully!");
    await refreshUser();
    getElement("authPage").classList.remove("active");
  } else {
    showMessage("signupMessage", "Account created. Check your email if confirmation is required.");
  }
});

getElement("loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const email = getElement("loginEmail").value.trim();
  const password = getElement("loginPassword").value;
  const button = getElement("loginSubmit");
  button.disabled = true;
  button.textContent = "Logging in...";
  const { error } = await advertiserDB.auth.signInWithPassword({ email, password });
  button.disabled = false;
  button.textContent = "Login";
  if (error) {
    showMessage("loginMessage", error.message, true);
    return;
  }
  showMessage("loginMessage", "Login successful!");
  await refreshUser();
  getElement("authPage").classList.remove("active");
  showPage("home");
});

async function refreshUser() {
  const { data, error } = await advertiserDB.auth.getUser();
  currentUser = error ? null : data.user;
  getElement("profileName").textContent =
    currentUser?.user_metadata?.full_name || "Welcome to ADVERTISER";
  getElement("profileEmail").textContent = currentUser?.email || "";
  getElement("profileAuthBtn").textContent =
    currentUser ? "Account logged in" : "Login / Sign up";
  getElement("logoutBtn").style.display = currentUser ? "block" : "none";
  return currentUser;
}

getElement("logoutBtn")?.addEventListener("click", async () => {
  const { error } = await advertiserDB.auth.signOut();
  if (error) { alert(error.message); return; }
  currentUser = null;
  await refreshUser();
  showPage("home");
});

advertiserDB.auth.onAuthStateChange(() => {
  setTimeout(refreshUser, 0);
});

// ==========================================
// LOAD CATEGORIES
// ==========================================

async function loadCategories() {
  const { data, error } = await advertiserDB
    .from("categories")
    .select("*")
    .order("name");
  if (error) {
    console.error("Category error:", error.message);
    return;
  }
  categories = data || [];
  renderCategories();
  renderUploadCategories();
}

function renderCategories() {
  const container = getElement("categoryList");
  if (!container) return;
  container.innerHTML = "";
  const allButton = document.createElement("button");
  allButton.className = "category-item" + (activeCategory === "all" ? " active" : "");
  allButton.textContent = "All";
  allButton.onclick = () => selectCategory("all");
  container.appendChild(allButton);
  categories.forEach(category => {
    const button = document.createElement("button");
    button.className = "category-item" + (activeCategory === String(category.id) ? " active" : "");
    button.textContent = category.name;
    button.onclick = () => selectCategory(String(category.id));
    container.appendChild(button);
  });
}

function renderUploadCategories() {
  const select = getElement("adType");
  if (!select) return;
}

function selectCategory(categoryId) {
  activeCategory = categoryId;
  renderCategories();
  renderAdvertisementFeed();
}

// ==========================================
// STORAGE - THUMBNAIL UPLOAD
// ==========================================

async function uploadThumbnail(file) {
  if (!currentUser) throw new Error("Please log in before publishing.");
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.type)) throw new Error("Only JPG, PNG and WebP thumbnails are allowed.");
  if (file.size > 1024 * 1024) throw new Error("Your thumbnail must not exceed 1 MB.");
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const filePath = currentUser.id + "/" + crypto.randomUUID() + "." + extension;
  const { error } = await advertiserDB.storage.from(STORAGE_BUCKET).upload(filePath, file, {
    contentType: file.type,
    upsert: false
  });
  if (error) throw new Error("Thumbnail upload failed: " + error.message);
  return filePath;
}

async function getThumbnailURL(path) {
  if (!path) return "";
  const { data, error } = await advertiserDB.storage.from(STORAGE_BUCKET).createSignedUrl(path, 3600);
  if (error) { console.error("Thumbnail URL error:", error.message); return ""; }
  return data.signedUrl;
}

// ==========================================
// THUMBNAIL PREVIEW
// ==========================================

getElement("adThumbnail")?.addEventListener("change", event => {
  const file = event.target.files[0];
  const preview = getElement("thumbnailPreview");
  preview.innerHTML = "";
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showMessage("uploadMessage", "Choose a JPG, PNG or WebP image.", true);
    event.target.value = "";
    return;
  }
  if (file.size > 1024 * 1024) {
    showMessage("uploadMessage", "Image must not exceed 1 MB.", true);
    event.target.value = "";
    return;
  }
  const image = document.createElement("img");
  image.alt = "Thumbnail preview";
  image.src = URL.createObjectURL(file);
  preview.appendChild(image);
});

// ==========================================
// PUBLISH ADVERTISEMENT
// ==========================================

getElement("advertisementForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) { showAuth("login"); return; }

  const type = getElement("adType").value;
  const title = getElement("adTitle").value.trim();
  const description = getElement("adDescription").value.trim();
  const file = getElement("adThumbnail").files[0];
  const externalURL = getElement("externalUrl").value.trim();
  const priceValue = getElement("adPrice").value;
  const location = getElement("adLocation").value.trim();
  const contact = getElement("adContact").value.trim();
  const buttonTextSelect = getElement("adButtonText")?.value || "Visit Website";
  const buttonTextCustom = getElement("adButtonTextCustom")?.value.trim() || "";
  const buttonText = buttonTextCustom || buttonTextSelect;

  if (!type || !title || !description || !file || !externalURL) {
    showMessage("uploadMessage", "Please complete all required fields.", true);
    return;
  }
  if (!validExternalURL(externalURL)) {
    showMessage("uploadMessage", "Enter a valid external link beginning with http:// or https://.", true);
    return;
  }

  const button = getElement("publishAdBtn");
  button.disabled = true;
  button.textContent = "Publishing...";
  let uploadedPath = null;

  try {
    uploadedPath = await uploadThumbnail(file);
    const advertisement = {
      user_id: currentUser.id,
      title,
      description,
      ad_type: type,
      image_url: uploadedPath,
      external_url: externalURL,
      button_text: buttonText,
      price: priceValue === "" ? null : Number(priceValue),
      location: location || null,
      contact_info: contact || null,
      status: "approved"
    };
    const { error } = await advertiserDB.from("advertisements").insert(advertisement);
    if (error) {
      await advertiserDB.storage.from(STORAGE_BUCKET).remove([uploadedPath]);
      throw error;
    }
    showMessage("uploadMessage", "Your advertisement has been published!");
    getElement("advertisementForm").reset();
    getElement("thumbnailPreview").innerHTML = "";
    await loadAdvertisements();
    showPage("home");
  } catch (error) {
    console.error("Publishing error:", error);
    showMessage("uploadMessage", error.message || "Could not publish advertisement.", true);
  } finally {
    button.disabled = false;
    button.textContent = "Publish advertisement";
  }
});

// ==========================================
// LOAD ADVERTISEMENTS
// ==========================================

async function loadAdvertisements() {
  const { data, error } = await advertiserDB
    .from("advertisements")
    .select("*")
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Advertisement error:", error.message);
    getElement("advertisementFeed").innerHTML = '<p class="empty-message">Could not load advertisements.</p>';
    return;
  }
  advertisements = data || [];
  renderAdvertisementFeed();
}

async function renderAdvertisementFeed() {
  const container = getElement("advertisementFeed");
  if (!container) return;
  let results = advertisements.filter(ad => {
    const matchesCategory = activeCategory === "all" || String(ad.category_id) === activeCategory;
    const searchText = ((ad.title || "") + " " + (ad.description || "") + " " + (ad.ad_type || "") + " " + (ad.location || "")).toLowerCase();
    const matchesSearch = searchText.includes(currentSearch.toLowerCase());
    return matchesCategory && matchesSearch;
  });
  container.innerHTML = "";
  if (!results.length) {
    container.innerHTML = '<p class="empty-message">No advertisements found yet.</p>';
    return;
  }
  for (const ad of results) {
    const imageURL = await getThumbnailURL(ad.image_url);
    const card = document.createElement("article");
    card.className = "ad-card";
    const image = document.createElement("img");
    image.src = imageURL;
    image.alt = ad.title || "Advertisement thumbnail";
    image.loading = "lazy";
    const content = document.createElement("div");
    content.className = "ad-card-content";
    const title = document.createElement("h3");
    title.textContent = ad.title;
    const type = document.createElement("p");
    type.textContent = ad.ad_type || "Advertisement";
    const price = document.createElement("p");
    price.textContent = formatPrice(ad.price);
    content.append(type, title, price);
    card.append(image, content);
    card.addEventListener("click", () => openAdvertisement(ad));
    container.appendChild(card);
  }
}

// ==========================================
// SAVED ADVERTISEMENTS
// ==========================================

async function renderSavedFeed() {
  const container = getElement("savedResults");
  if (!container) return;
  const savedIds = getSavedIds();
  if (!advertisements.length) await loadAdvertisements();
  const savedAds = advertisements.filter(ad => savedIds.includes(String(ad.id)));
  container.innerHTML = "";
  if (!savedAds.length) {
    container.innerHTML = '<p class="empty-message">No saved advertisements yet. Tap Save on any ad to keep it here.</p>';
    return;
  }
  for (const ad of savedAds) {
    const imageURL = await getThumbnailURL(ad.image_url);
    const card = document.createElement("article");
    card.className = "ad-card";
    const image = document.createElement("img");
    image.src = imageURL;
    image.alt = ad.title || "Advertisement thumbnail";
    image.loading = "lazy";
    const content = document.createElement("div");
    content.className = "ad-card-content";
    const title = document.createElement("h3");
    title.textContent = ad.title;
    const type = document.createElement("p");
    type.textContent = ad.ad_type || "Advertisement";
    const price = document.createElement("p");
    price.textContent = formatPrice(ad.price);
    content.append(type, title, price);
    card.append(image, content);
    card.addEventListener("click", () => openAdvertisement(ad));
    container.appendChild(card);
  }
}

// ==========================================
// ADVERTISEMENT DETAILS
// ==========================================

async function openAdvertisement(ad) {
  selectedAd = ad;
  getElement("detailImage").src = await getThumbnailURL(ad.image_url);
  getElement("detailCategory").textContent = ad.ad_type || "";
  getElement("detailTitle").textContent = ad.title || "";
  getElement("detailPrice").textContent = formatPrice(ad.price);
  getElement("detailDescription").textContent = ad.description || "";
  getElement("detailLocation").textContent = ad.location || "";
  // The real button text from the advertiser
  getElement("mainAdAction").textContent = getButtonText(ad);
  const isSaved = getSavedIds().includes(String(ad.id));
  getElement("saveAdBtn").textContent = isSaved ? "Unsave advertisement" : "Save advertisement";
  getElement("adDetails").classList.add("active");
}

getElement("closeDetails")?.addEventListener("click", () => {
  getElement("adDetails").classList.remove("active");
});

getElement("mainAdAction")?.addEventListener("click", () => {
  if (!selectedAd || !validExternalURL(selectedAd.external_url)) return;
  window.open(selectedAd.external_url, "_blank", "noopener,noreferrer");
});

getElement("shareAdBtn")?.addEventListener("click", async () => {
  if (!selectedAd) return;
  const shareData = { title: selectedAd.title, text: selectedAd.description, url: selectedAd.external_url };
  if (navigator.share) {
    try { await navigator.share(shareData); }
    catch (error) { if (error.name !== "AbortError") console.error(error); }
  } else {
    await navigator.clipboard.writeText(selectedAd.external_url);
    alert("Advertisement link copied.");
  }
});

getElement("saveAdBtn")?.addEventListener("click", () => {
  if (!selectedAd) return;
  let savedIds = getSavedIds();
  const id = String(selectedAd.id);
  if (savedIds.includes(id)) {
    savedIds = savedIds.filter(savedId => savedId !== id);
    getElement("saveAdBtn").textContent = "Save advertisement";
  } else {
    savedIds.push(id);
    getElement("saveAdBtn").textContent = "Unsave advertisement";
  }
  setSavedIds(savedIds);
});

// ==========================================
// SEARCH - Home search only
// ==========================================

function runSearch(value) {
  currentSearch = value.trim();
  activeCategory = "all";
  renderCategories();
  renderAdvertisementFeed();
}

getElement("homeSearchBtn")?.addEventListener("click", () => {
  runSearch(getElement("homeSearch").value);
});

getElement("homeSearch")?.addEventListener("keydown", event => {
  if (event.key === "Enter") runSearch(event.target.value);
});

getElement("headerSearchBtn")?.addEventListener("click", () => {
  showPage("home");
  getElement("homeSearch")?.focus();
});

// ==========================================
// PROMOTION INFORMATION
// ==========================================

getElement("boostInfoBtn")?.addEventListener("click", () => {
  alert("Paid advertisement promotion is coming soon. You will be able to pay securely through Paystack to increase your advertisement visibility.");
});

// ==========================================
// PLACEHOLDER BUTTONS
// ==========================================

getElement("myAdsBtn")?.addEventListener("click", () => {
  alert("Your personal advertisement dashboard is coming next.");
});

getElement("savedAdsBtn")?.addEventListener("click", () => {
  showPage("saved");
});

getElement("premiumBtn")?.addEventListener("click", () => {
  alert("Premium membership is coming next.");
});

getElement("myPaymentsBtn")?.addEventListener("click", () => {
  alert("Payment history is coming next.");
});

getElement("settingsBtn")?.addEventListener("click", () => {
  alert("Settings are coming next.");
});

getElement("helpBtn")?.addEventListener("click", () => {
  alert("Help and support is coming next.");
});

getElement("reportAdBtn")?.addEventListener("click", () => {
  alert("Advertisement reporting will be connected after the reports database is created.");
});

// ==========================================
// START APPLICATION
// ==========================================

async function startAdvertiser() {
  await refreshUser();
  await loadCategories();
  await loadAdvertisements();
}

startAdvertiser();
