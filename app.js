// ============================================================
//  MIDNIGHT WISHES - app.js (Firebase version)
//  Requires in index.html:  <script type="module" src="app.js"></script>
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCo7nZQFIaBLjrrs8K06-1ta59GCvT5ehM",
  authDomain: "midnight-wishes-a642b.firebaseapp.com",
  projectId: "midnight-wishes-a642b",
  storageBucket: "midnight-wishes-a642b.firebasestorage.app",
  messagingSenderId: "114167929617",
  appId: "1:114167929617:web:dc7c94fba652d3ef010ab0"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ================= STATE =================
let currentUser = null;
let currentSurprise = null;
let currentSlideIndex = 0;
let countdownTimer = null;
let isSignUpMode = false;
let activeFallingInterval = null;
let activeFallingTimeout = null;

const $ = (id) => document.getElementById(id);

// ================= APP START =================
const urlParams = new URLSearchParams(window.location.search);
const surpriseId = urlParams.get("id");

if (surpriseId) {
  // Receiver: no login needed
  loadReceiverSurprise(surpriseId);
} else {
  setupAuthHandlers();
  setupBuilderHandlers();
  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
      showBuilderView();
    } else {
      showAuthView();
    }
  });
}

// ================= AUTH =================
function friendlyAuthError(err) {
  const map = {
    "auth/email-already-in-use": "That email is already registered. Please log in.",
    "auth/invalid-email": "Please enter a valid email.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "Incorrect email or password.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/cancelled-popup-request": "Google sign-in was cancelled.",
    "auth/unauthorized-domain": "This domain is not authorized in Firebase. Add it under Authentication → Settings → Authorized domains."
  };
  return map[err.code] || err.message;
}

function setupAuthHandlers() {
  $("tab-login").addEventListener("click", () => setAuthMode(false));
  $("tab-signup").addEventListener("click", () => setAuthMode(true));

  $("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("email").value.trim();
    const password = $("password").value;

    try {
      if (isSignUpMode) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      // onAuthStateChanged handles the screen change
    } catch (err) {
      alert(friendlyAuthError(err));
    }
  });

  $("google-btn").addEventListener("click", async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      alert(friendlyAuthError(err));
    }
  });

  $("logout-btn").addEventListener("click", () => signOut(auth));
}

function setAuthMode(signup) {
  isSignUpMode = signup;
  $("tab-signup").classList.toggle("active", signup);
  $("tab-login").classList.toggle("active", !signup);
  $("auth-submit-btn").innerText = signup ? "Create Account →" : "Continue →";
  $("password").autocomplete = signup ? "new-password" : "current-password";
}

function showAuthView() {
  $("auth-screen").classList.remove("hidden");
  $("builder-screen").classList.add("hidden");
  $("nav-user-info").classList.add("hidden");
}

function showBuilderView() {
  $("auth-screen").classList.add("hidden");
  $("builder-screen").classList.remove("hidden");
  $("nav-user-info").classList.remove("hidden");
  $("nav-greeting").innerText = currentUser.displayName || currentUser.email;

  // No default date: the field stays empty until the user picks one.

  const container = $("memory-cards-container");
  if (container.children.length === 0) {
    addMemoryCard();
  }
}

// ================= DYNAMIC MEMORY CARDS =================
function addMemoryCard() {
  const container = $("memory-cards-container");
  const count = container.children.length + 1;

  const card = document.createElement("div");
  card.className = "memory-input-card";
  card.innerHTML = `
    <div class="card-header-bar">
      <div class="card-num">${String(count).padStart(2, "0")}</div>
      ${count > 1 ? '<button type="button" class="btn-remove-card">Remove</button>' : ""}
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
    const f = e.target.files[0];
    fileNameSpan.innerText = f
      ? (f.name.length > 16 ? f.name.slice(0, 16) + "..." : f.name)
      : "Select Image";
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
  document.querySelectorAll(".memory-input-card").forEach((card, index) => {
    card.querySelector(".card-num").innerText = String(index + 1).padStart(2, "0");
  });
}

// ================= IMAGE COMPRESSION =================
// Firestore documents max out at 1 MiB, so images are kept small.
function compressImage(file, maxWidth = 800, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// ================= BUILDER SUBMIT =================
function setupBuilderHandlers() {
  $("add-memory-btn").addEventListener("click", addMemoryCard);

  $("surprise-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentUser) return alert("Please log in first.");

    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerText;
    submitBtn.disabled = true;
    submitBtn.innerText = "Creating…";

    try {
      const boomTime = new Date($("target-boom-time").value).getTime();
      if (isNaN(boomTime)) throw new Error("Please choose the unlock date & time.");

      const cardElements = document.querySelectorAll(".memory-input-card");
      if (cardElements.length === 0) throw new Error("Please add at least one memory.");

      // Prepare all slides first so we fail before writing anything
      const slides = [];
      for (let i = 0; i < cardElements.length; i++) {
        const file = cardElements[i].querySelector(".slide-file").files[0];
        const message = cardElements[i].querySelector(".slide-msg").value.trim();
        if (!file) throw new Error(`Please choose an image for card ${i + 1}`);

        const image = await compressImage(file);
        if (image.length > 900000) {
          throw new Error(`Image for card ${i + 1} is too large. Try a smaller one.`);
        }
        slides.push({ index: i, image, message });
      }

      const surpriseRef = await addDoc(collection(db, "surprises"), {
        creatorUid: currentUser.uid,
        creatorEmail: currentUser.email,
        name: $("target-name").value.trim(),
        nickname: $("target-nickname").value.trim(),
        dob: $("target-dob").value,
        boomTime,
        headline: $("custom-headline").value.trim(),
        midnightSub: $("custom-midnight-sub").value.trim(),
        finalWish: $("custom-final-wish").value.trim(),
        slideCount: slides.length,
        createdAt: Date.now()
      });

      // Each slide is its own document → avoids the 1 MiB limit for the whole surprise
      for (const s of slides) {
        await addDoc(collection(db, "surprises", surpriseRef.id, "slides"), s);
      }

      const link = `${window.location.origin}${window.location.pathname}?id=${surpriseRef.id}`;
      $("generated-link").value = link;
      $("share-modal").classList.remove("hidden");
      $("share-modal").scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      console.error(err);
      alert(err.message || "Something went wrong. Please try again.");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerText = originalText;
    }
  });

  $("copy-link-btn").addEventListener("click", async () => {
    const input = $("generated-link");
    input.select();
    try {
      await navigator.clipboard.writeText(input.value);
      alert("Copied link to clipboard. Ready to send!");
    } catch {
      alert("Couldn't copy automatically. Please copy the link manually.");
    }
  });
}

// ================= RECEIVER EXPERIENCE =================
async function loadReceiverSurprise(id) {
  $("main-nav").classList.add("hidden");
  $("auth-screen").classList.add("hidden");
  $("builder-screen").classList.add("hidden");
  document.querySelectorAll(".creator-footer").forEach((el) => el.classList.add("hidden"));

  // Delicate pink glow for birthday person
  $("ambient-bg").classList.add("receiver-pink-theme");

  try {
    const snap = await getDoc(doc(db, "surprises", id));
    if (!snap.exists()) throw new Error("not-found");

    const slidesSnap = await getDocs(
      query(collection(db, "surprises", id, "slides"), orderBy("index"))
    );

    currentSurprise = snap.data();
    currentSurprise.slides = slidesSnap.docs.map((d) => d.data());
  } catch (err) {
    console.error(err);
    alert("Surprise not found or link has expired.");
    window.location.href = window.location.pathname;
    return;
  }

  $("recv-name-1").innerText = currentSurprise.name;
  $("recv-name-badge").innerText = currentSurprise.name;
  $("recv-nickname").innerText = currentSurprise.nickname;
  $("recv-headline").innerText = currentSurprise.headline || "Happy Birthday";
  $("recv-midnight-sub").innerText = currentSurprise.midnightSub;
  $("recv-final-wish").innerText = `"${currentSurprise.finalWish}"`;
  $("total-slides-num").innerText = currentSurprise.slides.length;

  runCountdown(currentSurprise.boomTime);
}

function runCountdown(targetTimestamp) {
  $("receiver-countdown").classList.remove("hidden");

  const tick = () => {
    const diff = targetTimestamp - Date.now();

    if (diff <= 0) {
      clearInterval(countdownTimer);
      $("receiver-countdown").classList.add("hidden");
      triggerMidnightCelebration();
      return;
    }

    // Total hours (not "hours mod 24"), so a 3-day countdown shows 72:00:00
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);

    $("t-hours").innerText = String(h).padStart(2, "0");
    $("t-mins").innerText = String(m).padStart(2, "0");
    $("t-secs").innerText = String(s).padStart(2, "0");
  };

  tick();
  countdownTimer = setInterval(tick, 1000);
}

// ================= MIDNIGHT CELEBRATION =================
function triggerMidnightCelebration() {
  $("boom-modal").classList.remove("hidden");
  fireAmbientConfetti();
  startFallingBalloonsAndChocolates();

  setTimeout(() => {
    const btn = $("boom-start-btn");
    btn.classList.remove("hidden");
    btn.onclick = () => {
      $("boom-modal").classList.add("hidden");
      showCatInterlude();
    };
  }, 2000);
}

// ================= REUSABLE FALLING EMOJIS =================
function clearFallingEmojis() {
  if (activeFallingInterval) {
    clearInterval(activeFallingInterval);
    activeFallingInterval = null;
  }
  if (activeFallingTimeout) {
    clearTimeout(activeFallingTimeout);
    activeFallingTimeout = null;
  }
  const container = $("falling-items-container");
  if (container) {
    container.innerHTML = "";
  }
}

function startFallingEmojis(emojisList, durationMs = 8000) {
  if (activeFallingInterval) {
    clearInterval(activeFallingInterval);
    activeFallingInterval = null;
  }
  if (activeFallingTimeout) {
    clearTimeout(activeFallingTimeout);
    activeFallingTimeout = null;
  }

  const container = $("falling-items-container");
  if (!container || !emojisList || emojisList.length === 0) return;

  activeFallingInterval = setInterval(() => {
    if (document.hidden) return;

    const elem = document.createElement("div");
    elem.className = "floating-element";
    elem.innerText = emojisList[Math.floor(Math.random() * emojisList.length)];
    elem.style.left = Math.random() * 92 + "vw";
    elem.style.fontSize = Math.random() * 16 + 24 + "px";
    elem.style.animationDuration = Math.random() * 1 + 2.2 + "s";

    container.appendChild(elem);
    setTimeout(() => elem.remove(), 3500);
  }, 110);

  activeFallingTimeout = setTimeout(() => {
    if (activeFallingInterval) {
      clearInterval(activeFallingInterval);
      activeFallingInterval = null;
    }
  }, durationMs);
}

// ================= CAT INTERLUDES (CHOCOLATE & FLOWERS) =================
function showCatInterlude() {
  clearFallingEmojis();
  startFallingEmojis(["🍫", "🍫", "✨", "🍫"], 12000);

  const catModal = $("cat-interlude-modal");
  catModal.classList.remove("hidden");

  $("cat-continue-btn").onclick = () => {
    catModal.classList.add("hidden");
    showCatFlowerInterlude();
  };
}

function showCatFlowerInterlude() {
  clearFallingEmojis();
  startFallingEmojis(["🌸", "🌺", "🌷", "💐", "✨"], 12000);

  const flowerModal = $("cat-flower-modal");
  flowerModal.classList.remove("hidden");

  $("cat-flower-continue-btn").onclick = () => {
    flowerModal.classList.add("hidden");
    beginGallerySequence();
  };
}

// ================= FALLING BALLOONS & CHOCOLATES =================
function startFallingBalloonsAndChocolates() {
  startFallingEmojis(["🎈", "🍫", "✨", "🎈", "🍫", "💗", "✨"], 15000);
}

// ================= MEMORY GALLERY SEQUENCE =================
function beginGallerySequence() {
  clearFallingEmojis();
  $("receiver-slides").classList.remove("hidden");
  currentSlideIndex = 0;
  renderMemorySlide(0);
}

function renderMemorySlide(index) {
  const total = currentSurprise.slides.length;
  const slide = currentSurprise.slides[index];

  // Gentle emoji shower across memory cards
  startFallingEmojis(["🍫", "💗", "✨", "🎉"], 15000);

  $("slide-num").innerText = index + 1;
  $("active-slide-img").src = slide.image;
  $("active-slide-text").innerText = `"${slide.message}"`;

  const btn = $("slide-next-btn");
  btn.classList.add("hidden");

  if (index === total - 1) {
    btn.innerText = "A Final Wish 💌";
  } else if (index === total - 2) {
    btn.innerText = "One Last Memory →";
  } else {
    btn.innerText = "Turn The Page →";
  }

  setTimeout(() => {
    btn.classList.remove("hidden");
  }, 1600);

  btn.onclick = () => {
    if (currentSlideIndex < total - 1) {
      currentSlideIndex++;
      renderMemorySlide(currentSlideIndex);
    } else {
      clearFallingEmojis();
      $("receiver-slides").classList.add("hidden");
      triggerGiftWrapOutro();
    }
  };
}

// ================= CONFETTI & OUTRO =================
function fireAmbientConfetti() {
  const duration = 3 * 1000;
  const end = Date.now() + duration;

  (function frame() {
    confetti({
      particleCount: 3,
      angle: 60,
      spread: 45,
      origin: { x: 0 },
      colors: ["#ffb6c1", "#f0c38f", "#ffffff"]
    });
    confetti({
      particleCount: 3,
      angle: 120,
      spread: 45,
      origin: { x: 1 },
      colors: ["#ffb6c1", "#f0c38f", "#ffffff"]
    });

    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}

function triggerGiftWrapOutro() {
  clearFallingEmojis();
  $("receiver-outro").classList.remove("hidden");
  fireAmbientConfetti();
}
