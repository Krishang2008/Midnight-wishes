// app.js – Midnight Surprise

/* ================= GLOBAL STATE ================= */
let currentUser = null;
let currentSurprise = null;
let currentSlideIndex = 0;
let countdownTimer = null;
let isSignUpMode = false;

let activeFallingInterval = null;
let activeFallingTimeout = null;

const $ = (id) => document.getElementById(id);

/* ================= GOOGLE SIGN‑IN ================= */
function initGoogleSignIn() {
  // 👉 Replace this with the client ID you obtain from Google Cloud Console
  const CLIENT_ID = "98324072700-4q5re4a4gs5ka0rbo1ik9an4ksgbeiur.apps.googleusercontent.com";

  if (!CLIENT_ID || CLIENT_ID.includes("YOUR_GOOGLE_CLIENT_ID")) {
    console.warn("Google client ID not set – Google Sign‑In disabled.");
    return;
  }

  google.accounts.id.initialize({
    client_id: CLIENT_ID,
    callback: handleGoogleCredential,
    auto_select: false,
    cancel_on_tap_outside: false,
  });

  google.accounts.id.renderButton(
    document.getElementById("google-login-btn"),
    { theme: "outline", size: "large", width: "100%" }
  );
}

function handleGoogleCredential(response) {
  // Decode JWT payload (no signature verification needed for a demo)
  const payload = JSON.parse(atob(response.credential.split('.')[1]));
  const username = payload.email.toLowerCase(); // use email as unique ID

  const users = JSON.parse(localStorage.getItem("mn_users") || "{}");
  if (!users[username]) {
    users[username] = { google: true, createdAt: Date.now() };
    localStorage.setItem("mn_users", JSON.stringify(users));
  }
  loginUser(username);
}

/* ================= PASSWORD HASHING ================= */
async function hashPassword(pw) {
  const enc = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", enc.encode(pw));
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

/* ================= INITIALISATION ================= */
window.addEventListener("DOMContentLoaded", () => {
  initGoogleSignIn();               // Google button
  const urlParams = new URLSearchParams(window.location.search);
  const surpriseId = urlParams.get("id");

  if (surpriseId) {
    loadReceiverSurprise(surpriseId);
  } else {
    checkSession();
    setupAuthHandlers();
    setupBuilderHandlers();
  }
});

/* ================= AUTH SYSTEM ================= */
function checkSession() {
  const savedUser = localStorage.getItem("mn_session");
  if (savedUser) {
    currentUser = savedUser;
    showBuilderView();
  } else {
    showAuthView();
  }
}

function setupAuthHandlers() {
  $("#tab-login").addEventListener("click", () => setAuthMode(false));
  $("#tab-signup").addEventListener("click", () => setAuthMode(true));

  $("#auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = $("#username").value.trim().toLowerCase();
    const password = $("#password").value.trim();

    if (!username || !password) return alert("Please complete both fields.");

    const users = JSON.parse(localStorage.getItem("mn_users") || "{}");

    // Google‑account login – ignore password
    if (users[username]?.google) {
      loginUser(username);
      return;
    }

    const pwHash = await hashPassword(password);

    if (isSignUpMode) {
      if (users[username]) return alert("Username already registered. Please log in.");
      if (password.length < 6) return alert("Password should be at least 6 characters.");
      users[username] = { pwHash, createdAt: Date.now() };
      localStorage.setItem("mn_users", JSON.stringify(users));
      loginUser(username);
    } else {
      if (!users[username] || users[username].pwHash !== pwHash) {
        return alert("Incorrect username or password.");
      }
      loginUser(username);
    }
  });

  $("#logout-btn").addEventListener("click", () => {
    localStorage.removeItem("mn_session");
    currentUser = null;
    showAuthView();
  });
}

function setAuthMode(signup) {
  isSignUpMode = signup;
  $("#tab-signup").classList.toggle("active", signup);
  $("#tab-login").classList.toggle("active", !signup);
  $("#auth-submit-btn").innerText = signup ? "Create Account →" : "Continue →";
}

function loginUser(username) {
  currentUser = username;
  localStorage.setItem("mn_session", username);
  showBuilderView();
}

function showAuthView() {
  $("#auth-screen").classList.remove("hidden");
  $("#builder-screen").classList.add("hidden");
  $("#nav-user-info").classList.add("hidden");
}

function showBuilderView() {
  $("#auth-screen").classList.add("hidden");
  $("#builder-screen").classList.remove("hidden");
  $("#nav-user-info").classList.remove("hidden");
  $("#nav-greeting").innerText = `@${currentUser}`;

  // No preset date – keep empty, placeholder shows expected format
  $("#target-boom-time").value = "";
  $("#target-boom-time").placeholder = "yyyy‑mm‑ddThh:mm";

  // Initialise with a single memory card if none exist
  const container = $("#memory-cards-container");
  if (container.children.length === 0) addMemoryCard();
}

/* ================= DYNAMIC MEMORY CARDS ================= */
function addMemoryCard() {
  const container = $("#memory-cards-container");
  const count = container.children.length + 1;

  const card = document.createElement("div");
  card.className = "memory-input-card";
  card.innerHTML = `
    <div class="card-header-bar">
      <div class="card-num">${String(count).padStart(2, "0")}</div>
      ${count > 1 ? '<button type="button" class="btn-remove-card">Remove</button>' : ''}
    </div>
    <label class="custom-file-upload">
      <input type="file" class="slide-file" accept="image/*" required />
      <span class="file-name">Select Image</span>
    </label>
    <textarea class="slide-msg" placeholder="A tender memory, caption or story..." rows="3" required></textarea>
  `;

  const fileInput = card.querySelector(".slide-file");
  const fileNameSpan = card.querySelector(".file-name");
  fileInput.addEventListener("change", (e) => {
    const name = e.target.files[0] ? e.target.files[0].name : "Select Image";
    fileNameSpan.innerText = name.length > 16 ? name.slice(0, 13) + "..." : name;
  });

  const removeBtn = card.querySelector(".btn-remove-card");
  if (removeBtn) {
    removeBtn.addEventListener("click", () => {
      card.remove();
      renumberCards();
    });
  }

  container.appendChild(card);
}

function renumberCards() {
  const cards = $("#memory-cards-container").querySelectorAll(".memory-input-card");
  cards.forEach((c, i) => {
    c.querySelector(".card-num").innerText = String(i + 1).padStart(2, "0");
  });
}

/* ================= IMAGE COMPRESSION ================= */
function compressImage(file, maxWidth = 900) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ================= BUILDER SUBMIT ================= */
function setupBuilderHandlers() {
  $("#add-memory-btn").addEventListener("click", () => addMemoryCard());

  $("#surprise-form").addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = $("#target-name").value.trim();
    const nickname = $("#target-nickname").value.trim();
    const dob = $("#target-dob").value;
    const boomTime = new Date($("#target-boom-time").value).getTime();
    const headline = $("#custom-headline").value.trim();
    const midnightSub = $("#custom-midnight-sub").value.trim();
    const finalWish = $("#custom-final-wish").value.trim();

    const cardElements = document.querySelectorAll(".memory-input-card");
    if (cardElements.length === 0) return alert("Add at least one memory card.");

    const slides = [];
    for (let i = 0; i < cardElements.length; i++) {
      const card = cardElements[i];
      const file = card.querySelector(".slide-file").files[0];
      const message = card.querySelector(".slide-msg").value.trim();

      if (!file) return alert(`Select an image for card ${i + 1}`);
      const base64 = await compressImage(file);
      slides.push({ image: base64, message });
    }

    const payload = {
      creator: currentUser,
      name,
      nickname,
      dob,
      boomTime,
      headline,
      midnightSub,
      finalWish,
      slides,
    };

    // ---- OPTIONAL: Store in Firebase Firestore (shared link) ----
    // If you have added Firebase config (see step 3 below), this block will run.
    if (window.firebase && firebase.firestore) {
      try {
        const docRef = await firebase.firestore().collection("surprises").add(payload);
        const surpriseId = docRef.id;
        const link = `${window.location.origin}${window.location.pathname}?id=${surpriseId}`;
        displayShareLink(link);
        return;
      } catch (err) {
        console.error("Firestore error – falling back to localStorage", err);
        // continue to fallback
      }
    }

    // ---- Fallback: localStorage (creator‑only) ----
    const storage = JSON.parse(localStorage.getItem("mn_surprises") || "{}");
    const surpriseId = "m_" + Math.random().toString(36).substring(2, 9);
    storage[surpriseId] = payload;
    localStorage.setItem("mn_surprises", JSON.stringify(storage));
    const link = `${window.location.origin}${window.location.pathname}?id=${surpriseId}`;
    displayShareLink(link);
  });

  $("#copy-link-btn").addEventListener("click", () => {
    const input = $("#generated-link");
    input.select();
    navigator.clipboard.writeText(input.value);
    alert("Copied link to clipboard.");
  });
}

/* Helper to show the generated link */
function displayShareLink(link) {
  $("#generated-link").value = link;
  $("#share-modal").classList.remove("hidden");
  $("#share-modal").scrollIntoView({ behavior: "smooth" });
}

/* ================= RECEIVER EXPERIENCE ================= */
function loadReceiverSurprise(id) {
  $("#main-nav").classList.add("hidden");
  $("#auth-screen").classList.add("hidden");
  $("#builder-screen").classList.add("hidden");
  document.querySelectorAll(".creator-footer").forEach((el) => el.classList.add("hidden"));
  $("#ambient-bg").classList.add("receiver-pink-theme");

  // Try Firestore first, then fallback to localStorage
  async function fetchData() {
    if (window.firebase && firebase.firestore) {
      try {
        const snap = await firebase.firestore().collection("surprises").doc(id).get();
        if (snap.exists) return snap.data();
      } catch (e) {
        console.error("Firestore load error", e);
      }
    }
    const storage = JSON.parse(localStorage.getItem("mn_surprises") || "{}");
    return storage[id];
  }

  (async () => {
    const data = await fetchData();
    if (!data) {
      alert("Surprise not found or link expired.");
      window.location.href = window.location.pathname;
      return;
    }
    currentSurprise = data;

    $("#recv-name-1").innerText = data.name;
    $("#recv-name-badge").innerText = data.name;
    $("#recv-nickname").innerText = data.nickname;
    $("#recv-headline").innerText = data.headline || "Happy Birthday";
    $("#recv-midnight-sub").innerText = data.midnightSub;
    $("#recv-final-wish").innerText = `"${data.finalWish}"`;
    $("#total-slides-num").innerText = data.slides.length;

    runCountdown(data.boomTime);
  })();
}

/* Countdown timer */
function runCountdown(targetTimestamp) {
  $("#receiver-countdown").classList.remove("hidden");
  countdownTimer = setInterval(() => {
    const now = Date.now();
    const diff = targetTimestamp - now;
    if (diff <= 0) {
      clearInterval(countdownTimer);
      $("#receiver-countdown").classList.add("hidden");
      triggerMidnightCelebration();
    } else {
      const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);
      $("#t-hours").innerText = String(h).padStart(2, "0");
      $("#t-mins").innerText = String(m).padStart(2, "0");
      $("#t-secs").innerText = String(s).padStart(2, "0");
    }
  }, 1000);
}

/* ----------------- Celebration flow (unchanged) ----------------- */
function triggerMidnightCelebration() {
  $("#boom-modal").classList.remove("hidden");
  fireAmbientConfetti();
  startFallingBalloonsAndChocolates();

  setTimeout(() => {
    const btn = $("#boom-start-btn");
    btn.classList.remove("hidden");
    btn.onclick = () => {
      $("#boom-modal").classList.add("hidden");
      showCatInterlude();
    };
  }, 2000);
}

/* Falling emojis helpers (unchanged) */
function clearFallingEmojis() {
  if (activeFallingInterval) clearInterval(activeFallingInterval);
  if (activeFallingTimeout) clearTimeout(activeFallingTimeout);
  const container = $("#falling-items-container");
  if (container) container.innerHTML = "";
}
function startFallingEmojis(emojisList, durationMs = 8000) {
  clearFallingEmojis();
  const container = $("#falling-items-container");
  if (!container) return;
  activeFallingInterval = setInterval(() => {
    if (document.hidden) return;
    const elem = document.createElement("div");
    elem.className = "floating-element";
    elem.innerText = emojisList[Math.floor(Math.random() * emojisList.length)];
    elem.style.left = Math.random() * 92 + "vw";
    elem.style.fontSize = Math.random() * 16 + 24 + "px";
    elem.style.animationDuration = (Math.random() * 1 + 2.2) + "s";
    container.appendChild(elem);
    setTimeout(() => elem.remove(), 3500);
  }, 110);
  activeFallingTimeout = setTimeout(() => clearFallingEmojis(), durationMs);
}

/* Cat interludes (unchanged) */
function showCatInterlude() {
  clearFallingEmojis();
  startFallingEmojis(["🍫", "🍫", "✨", "🍫"], 12000);
  $("#cat-interlude-modal").classList.remove("hidden");
  $("#cat-continue-btn").onclick = () => {
    $("#cat-interlude-modal").classList.add("hidden");
    showCatFlowerInterlude();
  };
}
function showCatFlowerInterlude() {
  clearFallingEmojis();
  startFallingEmojis(["🌸", "🌺", "🌷", "💐", "✨"], 12000);
  $("#cat-flower-modal").classList.remove("hidden");
  $("#cat-flower-continue-btn").onclick = () => {
    $("#cat-flower-modal").classList.add("hidden");
    beginGallerySequence();
  };
}

/* Balloons & chocolates (unchanged) */
function startFallingBalloonsAndChocolates() {
  startFallingEmojis(["🎈", "🍫", "✨", "🎈", "🍫", "💗", "✨"], 15000);
}

/* Gallery sequence (unchanged) */
function beginGallerySequence() {
  clearFallingEmojis();
  $("#receiver-slides").classList.remove("hidden");
  currentSlideIndex = 0;
  renderMemorySlide(0);
}
function renderMemorySlide(index) {
  const total = currentSurprise.slides.length;
  const slide = currentSurprise.slides[index];

  startFallingEmojis(["🍫", "💗", "✨", "🎉"], 15000);

  $("#slide-num").innerText = index + 1;
  $("#active-slide-img").src = slide.image;
  $("#active-slide-text").innerText = `"${slide.message}"`;

  const btn = $("#slide-next-btn");
  btn.classList.add("hidden");

  if (index === total - 1) btn.innerText = "A Final Wish 💌";
  else if (index === total - 2) btn.innerText = "One Last Memory →";
  else btn.innerText = "Turn The Page →";

  setTimeout(() => btn.classList.remove("hidden"), 1600);

  btn.onclick = () => {
    if (currentSlideIndex < total - 1) {
      currentSlideIndex++;
      renderMemorySlide(currentSlideIndex);
    } else {
      clearFallingEmojis();
      $("#receiver-slides").classList.add("hidden");
      triggerGiftWrapOutro();
    }
  };
}

/* Confetti (unchanged) */
function fireAmbientConfetti() {
  const duration = 3 * 1000;
  const end = Date.now() + duration;
  (function frame() {
    confetti({
      particleCount: 3,
      angle: 60,
      spread: 45,
      origin: { x: 0 },
      colors: ['#ffb6c1', '#f0c38f', '#ffffff']
    });
    confetti({
      particleCount: 3,
      angle: 120,
      spread: 45,
      origin: { x: 1 },
      colors: ['#ffb6c1', '#f0c38f', '#ffffff']
    });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

/* Outro (unchanged) */
function triggerGiftWrapOutro() {
  clearFallingEmojis();
  $("#receiver-outro").classList.remove("hidden");
  fireAmbientConfetti();
}
