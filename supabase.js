const SUPABASE_URL = "https://dtmqevixskrlvygeosjz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FA7JgOaTnjvh8ifqDlqtSQ_yE9p5Aum";

const advertiserDB = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

let allAdvertisements = [];
let allCategories = [];
let activeCategory = "All";
let currentAdvertisement = null;
let currentUser = null;

// =====================================
// PAGE NAVIGATION
// =====================================

function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = document.getElementById(pageName);
  if (page) page.classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageName
    );
  });

  document.getElementById("adDetails").classList.remove("active");
  closeAuth();
}

// =====================================
// AUTHENTICATION SCREEN
// =====================================

function showAuth(type) {
  const authPage = document.getElementById("authPage");

  authPage.classList.add("active");

  document.getElementById("loginForm").hidden = type !== "login";
  document.getElementById("signupForm").hidden = type !== "signup";
  document.getElementById("verificationMessage").hidden = true;

  document.getElementById("loginTab").classList.toggle(
    "active",
    type === "login"
  );

  document.getElementById("signupTab").classList.toggle(
    "active",
    type === "signup"
  );

  document.getElementById("loginMessage").textContent = "";
  document.getElementById("signupMessage").textContent = "";
}

function closeAuth() {
  document.getElementById("authPage").classList.remove("active");
}

document.getElementById("profileAuthBtn").addEventListener("click", () => {
  showAuth(currentUser ? "login" : "login");
});

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// =====================================
// SIGN UP
// =====================================

document.getElementById("signupForm").addEventListener("submit", async event => {
  event.preventDefault();

  const name = document.getElementById("signupName").value.trim();
  const email = document.getElementById("signupEmail").value.trim();
  const password = document.getElementById("signupPassword").value;
  const confirmPassword = document.getElementById("signupConfirmPassword").value;

  const message = document.getElementById("signupMessage");
  const submitButton = document.getElementById("signupSubmit");

  if (password !== confirmPassword) {
    message.textContent = "Your passwords do not match.";
    return;
  }

  if (password.length < 8) {
    message.textContent = "Your password must contain at least 8 characters.";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Creating account...";
  message.textContent = "";

  try {
    const { data, error } = await advertiserDB.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name
        }
      }
    });

    if (error) throw error;

    if (data.user && !data.session) {
      document.getElementById("signupForm").hidden = true;
      document.getElementById("loginForm").hidden = true;
      document.getElementById("verificationMessage").hidden = false;
    } else if (data.session) {
      await refreshUser();
      closeAuth();
      showPage("home");
    }

  } catch (error) {
    message.textContent = error.message || "Registration failed. Please try again.";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Create Account";
  }
});

// =====================================
// LOGIN
// =====================================

document.getElementById("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  const message = document.getElementById("loginMessage");
  const submitButton = document.getElementById("loginSubmit");

  submitButton.disabled = true;
  submitButton.textContent = "Logging in...";
  message.textContent = "";

  try {
    const { data, error } = await advertiserDB.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    currentUser = data.user;
    await refreshUser();

    closeAuth();
    showPage("home");

  } catch (error) {
    message.textContent = error.message || "Login failed. Please try again.";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Log In";
  }
});

// =====================================
// USER PROFILE
// =====================================

async function refreshUser() {
  const { data: { user }, error } = await advertiserDB.auth.getUser();

  if (error) {
    console.error("User check error:", error);
    return;
  }

  currentUser = user;

  const nameElement = document.getElementById("profileName");
  const emailElement = document.getElementById("profileEmail");
  const authButton = document.getElementById("profileAuthBtn");

  if (currentUser) {
    nameElement.textContent =
      currentUser.user_metadata?.full_name || "ADVERTISER User";

    emailElement.textContent = currentUser.email || "";

    authButton.textContent = "Log Out";
    authButton.onclick = logoutUser;
  } else {
    nameElement.textContent = "Your Account";
    emailElement.textContent = "Sign in to manage your advertisements.";

    authButton.textContent = "Log In / Sign Up";
    authButton.onclick = () => showAuth("login");
  }
}

// =====================================
// LOG OUT
// =====================================

async function logoutUser() {
  const confirmLogout = confirm("Are you sure you want to log out?");

  if (!confirmLogout) return;

  const { error } = await advertiserDB.auth.signOut();

  if (error) {
    alert("Logout failed: " + error.message);
    return;
  }

  currentUser = null;
  await refreshUser();
  showPage("home");
}

// =====================================
// ADVERTISEMENT FUNCTIONS
// =====================================

function safeMediaUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(value);

    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }
  } catch (error) {
    return "";
  }

  return "";
}

function formatPrice(price) {
  if (price === null || price === undefined || price === "") {
    return "Contact for price";
  }

  const amount = Number(price);

  if (!Number.isFinite(amount) || amount <= 0) {
    return "Contact for price";
  }

  return "₦" + amount.toLocaleString("en-NG");
}

function getCategoryName(categoryId) {
  const category = allCategories.find(
    item => String(item.id) === String(categoryId)
  );

  return category ? category.name : "Other";
}

function createAdvertisementCard(ad) {
  const card = document.createElement("article");
  card.className = "ad-card";

  const media = document.createElement("div");
  media.className = "ad-image";

  const imageUrl = safeMediaUrl(ad.image_url);
  const videoUrl = safeMediaUrl(ad.video_url);

  if (imageUrl) {
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = ad.title || "Advertisement";
    image.loading = "lazy";
    media.appendChild(image);
  } else if (videoUrl) {
    const video = document.createElement("video");
    video.src = videoUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    media.appendChild(video);
  } else {
    media.textContent = "AD";
  }

  const information = document.createElement("div");
  information.className = "ad-info";

  const category = document.createElement("p");
  category.textContent = getCategoryName(ad.category_id);

  const title = document.createElement("h3");
  title.textContent = ad.title || "Untitled advertisement";

  const price = document.createElement("p");
  price.textContent = formatPrice(ad.price);

  information.append(category, title, price);
  card.append(media, information);

  card.addEventListener("click", () => openAdvertisement(ad));

  return card;
}

function renderAdvertisements(container, advertisements) {
  container.replaceChildren();

  advertisements.forEach(ad => {
    container.appendChild(createAdvertisementCard(ad));
  });
}

function getFilteredAdvertisements(searchText = "") {
  const search = searchText.trim().toLowerCase();

  return allAdvertisements.filter(ad => {
    const categoryName = getCategoryName(ad.category_id);

    const matchesCategory =
      activeCategory === "All" ||
      String(ad.category_id) === String(activeCategory);

    const searchableText = [
      ad.title,
      ad.description,
      ad.contact_info,
      categoryName
    ].join(" ").toLowerCase();

    return matchesCategory && searchableText.includes(search);
  });
}

function renderHomeFeed() {
  const searchText = document.getElementById("homeSearch").value;
  const filtered = getFilteredAdvertisements(searchText);

  renderAdvertisements(
    document.getElementById("feedGrid"),
    filtered
  );

  const message = document.getElementById("feedMessage");

  message.hidden = filtered.length > 0;

  if (filtered.length === 0) {
    message.textContent = allAdvertisements.length === 0
      ? "No approved advertisements are available yet. Check back soon."
      : "No advertisements match your search.";
  }
}

function renderSearchPage() {
  const searchText = document.getElementById("searchPageInput").value;

  renderAdvertisements(
    document.getElementById("searchResults"),
    getFilteredAdvertisements(searchText)
  );
}

// =====================================
// LOAD CATEGORIES
// =====================================

async function loadCategories() {
  const { data, error } = await advertiserDB
    .from("categories")
    .select("id, name")
    .order("name", { ascending: true });

  if (error) {
    console.error("Category loading error:", error);
    return;
  }

  allCategories = data || [];

  const categoryList = document.getElementById("categoryList");
  categoryList.replaceChildren();

  const allButton = document.createElement("button");
  allButton.className = "category-btn selected";
  allButton.dataset.category = "All";
  allButton.textContent = "For You";

  categoryList.appendChild(allButton);

  allCategories.forEach(category => {
    const button = document.createElement("button");
    button.className = "category-btn";
    button.dataset.category = category.id;
    button.textContent = category.name;

    categoryList.appendChild(button);
  });
}

// =====================================
// LOAD APPROVED ADVERTISEMENTS
// =====================================

async function loadAdvertisements() {
  const feedMessage = document.getElementById("feedMessage");

  feedMessage.hidden = false;
  feedMessage.textContent = "Loading advertisements...";

  const { data, error } = await advertiserDB
    .from("advertisements")
    .select(
      "id, user_id, category_id, title, description, image_url, video_url, price, contact_info, status, created_at"
    )
    .eq("status", "approved")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Advertisement loading error:", error);
    feedMessage.textContent =
      "We couldn't load advertisements. Please refresh and try again.";
    return;
  }

  allAdvertisements = data || [];

  renderHomeFeed();
  renderSearchPage();

  console.log(
    "ADVERTISER advertisements loaded:",
    allAdvertisements.length
  );
}

// =====================================
// OPEN ADVERTISEMENT DETAILS
// =====================================

function openAdvertisement(ad) {
  currentAdvertisement = ad;

  document.getElementById("detailCategory").textContent =
    getCategoryName(ad.category_id);

  document.getElementById("detailTitle").textContent =
    ad.title || "Advertisement";

  document.getElementById("detailPrice").textContent =
    formatPrice(ad.price);

  document.getElementById("detailDescription").textContent =
    ad.description || "No description provided.";

  document.getElementById("detailContact").textContent =
    ad.contact_info || "Contact information not provided.";

  const mediaContainer = document.getElementById("detailImage");
  mediaContainer.replaceChildren();

  const imageUrl = safeMediaUrl(ad.image_url);
  const videoUrl = safeMediaUrl(ad.video_url);

  if (imageUrl) {
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = ad.title || "Advertisement";
    mediaContainer.appendChild(image);
  } else if (videoUrl) {
    const video = document.createElement("video");
    video.src = videoUrl;
    video.controls = true;
    video.playsInline = true;
    mediaContainer.appendChild(video);
  } else {
    mediaContainer.textContent = "AD";
  }

  document.getElementById("adDetails").classList.add("active");
}

document.getElementById("closeDetails").addEventListener("click", () => {
  document.getElementById("adDetails").classList.remove("active");
});

// =====================================
// SEARCH AND CATEGORY EVENTS
// =====================================

document.getElementById("categoryList").addEventListener("click", event => {
  const button = event.target.closest(".category-btn");

  if (!button) return;

  activeCategory = button.dataset.category;

  document.querySelectorAll(".category-btn").forEach(item => {
    item.classList.toggle("selected", item === button);
  });

  renderHomeFeed();
});

document.getElementById("homeSearch").addEventListener("input", renderHomeFeed);
document.getElementById("homeSearchBtn").addEventListener("click", renderHomeFeed);

document.getElementById("searchPageInput").addEventListener("input", renderSearchPage);
document.getElementById("searchPageBtn").addEventListener("click", renderSearchPage);

// =====================================
// SAVE, CONTACT AND SHARE
// =====================================

document.getElementById("saveAdBtn").addEventListener("click", () => {
  if (!currentUser) {
    showAuth("login");
    return;
  }

  alert("The saved advertisements feature will be connected next.");
});

document.getElementById("mainAdAction").addEventListener("click", () => {
  if (!currentAdvertisement) return;

  alert(
    "Advertiser contact information:\n\n" +
    (currentAdvertisement.contact_info || "Not provided")
  );
});

document.getElementById("shareAdBtn").addEventListener("click", async () => {
  if (!currentAdvertisement) return;

  const shareData = {
    title: currentAdvertisement.title || "ADVERTISER",
    text: currentAdvertisement.description || "View this advertisement on ADVERTISER."
  };

  if (navigator.share) {
    try {
      await navigator.share(shareData);
    } catch (error) {
      console.log("Sharing cancelled or unavailable.");
    }
  } else {
    alert(shareData.title + "\n\n" + shareData.text);
  }
});

// =====================================
// START APPLICATION
// =====================================

async function startAdvertiser() {
  console.log("ADVERTISER Supabase connection initialized!");

  await refreshUser();
  await loadCategories();
  await loadAdvertisements();

  advertiserDB.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;

    setTimeout(() => {
      refreshUser();
    }, 0);
  });
}

startAdvertiser();
