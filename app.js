
// ======================================================
// SUPABASE CONFIGURATION
// ======================================================

const SUPABASE_URL = "https://ujoungjdqnopizcztfsu.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_3_l3zc0BTWLWy__KMR_Gsw_JoTU98bx";

const supabaseClient = supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);


// ======================================================
// STATE MANAGEMENT
// ======================================================

let currentUser = null;
let currentSurprise = null;
let currentSlideIndex = 0;
let countdownTimer = null;
let isSignUpMode = false;

let activeFallingInterval = null;
let activeFallingTimeout = null;

let currentShareToken = null;
let isRevealing = false;

const $ = (id) => document.getElementById(id);


// ======================================================
// INITIALIZATION
// ======================================================

window.addEventListener("DOMContentLoaded", async () => {

    const urlParams = new URLSearchParams(window.location.search);
    const surpriseToken = urlParams.get("id");

    if (surpriseToken) {
        await loadReceiverSurprise(surpriseToken);
    } else {
        setupAuthHandlers();
        setupBuilderHandlers();
        await checkSession();
    }

});


// ======================================================
// AUTHENTICATION
// ======================================================

async function checkSession() {

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {
        console.error("Session error:", error.message);
        showAuthView();
        return;
    }

    if (data.session) {
        currentUser = data.session.user.email;
        showBuilderView();
    } else {
        currentUser = null;
        showAuthView();
    }

}


function setupAuthHandlers() {

    $("tab-login").addEventListener("click", () => {
        setAuthMode(false);
    });

    $("tab-signup").addEventListener("click", () => {
        setAuthMode(true);
    });


    // EMAIL AND PASSWORD AUTHENTICATION

    $("auth-form").addEventListener("submit", async (e) => {

        e.preventDefault();

        const email = $("email").value.trim();
        const password = $("password").value;

        const message = $("auth-message");
        const submitBtn = $("auth-submit-btn");

        if (!email || !password) {
            message.innerText = "Please enter your email and password.";
            return;
        }

        submitBtn.disabled = true;
        message.innerText = "Please wait...";

        try {

            if (isSignUpMode) {

                const { data, error } =
                    await supabaseClient.auth.signUp({
                        email,
                        password
                    });

                if (error) throw error;

                if (data.session) {
                    message.innerText = "Account created successfully!";
                } else {
                    message.innerText =
                        "Account created! Please check your email to confirm your account.";
                }

            } else {

                const { error } =
                    await supabaseClient.auth.signInWithPassword({
                        email,
                        password
                    });

                if (error) throw error;

                message.innerText = "Login successful!";

            }

        } catch (error) {

            message.innerText = error.message;

        } finally {

            submitBtn.disabled = false;

        }

    });


    // GOOGLE AUTHENTICATION

    $("google-login-btn").addEventListener("click", async () => {

        const message = $("auth-message");

        message.innerText = "Connecting to Google...";

        const { error } = await supabaseClient.auth.signInWithOAuth({

            provider: "google",

            options: {
                redirectTo: window.location.origin + window.location.pathname
            }

        });

        if (error) {
            message.innerText = error.message;
        }

    });


    // LOGOUT

    $("logout-btn").addEventListener("click", async () => {

        const { error } = await supabaseClient.auth.signOut();

        if (error) {
            alert(error.message);
            return;
        }

        currentUser = null;
        showAuthView();

    });


    // AUTH STATE LISTENER

    supabaseClient.auth.onAuthStateChange((event, session) => {

        if (event === "SIGNED_IN" && session) {

            currentUser = session.user.email;
            showBuilderView();

        }

        if (event === "SIGNED_OUT") {

            currentUser = null;
            showAuthView();

        }

    });

}


function setAuthMode(signup) {

    isSignUpMode = signup;

    $("tab-signup").classList.toggle("active", signup);
    $("tab-login").classList.toggle("active", !signup);

    $("auth-submit-btn").innerText = signup
        ? "Create Account →"
        : "Continue →";

    $("password").autocomplete = signup
        ? "new-password"
        : "current-password";

    $("auth-message").innerText = "";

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

    $("nav-greeting").innerText = `@${currentUser || "User"}`;

    // Default target time: October 11, 00:00
    const now = new Date();
    const targetYear = now.getFullYear();

    const defaultDate = new Date(
        targetYear,
        9,
        11,
        0,
        0,
        0
    );

    const offset = defaultDate.getTimezoneOffset() * 60000;

    $("target-boom-time").value =
        new Date(defaultDate.getTime() - offset)
            .toISOString()
            .slice(0, 16);

    const container = $("memory-cards-container");

    if (container.children.length === 0) {
        addMemoryCard();
    }

}


// ======================================================
// DYNAMIC MEMORY CARDS
// ======================================================

function addMemoryCard() {

    const container = $("memory-cards-container");
    const count = container.children.length + 1;

    const card = document.createElement("div");

    card.className = "memory-input-card";

    card.innerHTML = `
        <div class="card-header-bar">
            <div class="card-num">
                ${String(count).padStart(2, "0")}
            </div>

            ${count > 1
                ? '<button type="button" class="btn-remove-card">Remove</button>'
                : ''
            }
        </div>

        <label class="custom-file-upload">
            <input
                type="file"
                class="slide-file"
                accept="image/jpeg,image/png,image/webp"
                required
            />
            <span class="file-name">Select Image</span>
        </label>

        <textarea
            class="slide-msg"
            placeholder="A tender memory, caption or story..."
            rows="3"
            required
        ></textarea>
    `;

    const fileInput = card.querySelector(".slide-file");
    const fileNameSpan = card.querySelector(".file-name");

    fileInput.addEventListener("change", (e) => {

        const file = e.target.files[0];

        if (!file) {
            fileNameSpan.innerText = "Select Image";
            return;
        }

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            alert("Please select a JPG, PNG or WEBP image.");
            fileInput.value = "";
            fileNameSpan.innerText = "Select Image";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alert("Image must be smaller than 5 MB.");
            fileInput.value = "";
            fileNameSpan.innerText = "Select Image";
            return;
        }

        fileNameSpan.innerText =
            file.name.length > 19
                ? file.name.slice(0, 16) + "..."
                : file.name;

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

    const cards = $("memory-cards-container")
        .querySelectorAll(".memory-input-card");

    cards.forEach((card, index) => {

        card.querySelector(".card-num").innerText =
            String(index + 1).padStart(2, "0");

    });

}


// ======================================================
// IMAGE COMPRESSION
// ======================================================

function compressImage(file, maxWidth = 900) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onerror = () => reject(
            new Error("Could not read the selected image.")
        );

        reader.onload = (e) => {

            const img = new Image();

            img.onerror = () => reject(
                new Error("Invalid image file.")
            );

            img.onload = () => {

                const canvas = document.createElement("canvas");

                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {

                    height = Math.round(
                        (height * maxWidth) / width
                    );

                    width = maxWidth;

                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext("2d");

                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob((blob) => {

                    if (!blob) {
                        reject(new Error("Image compression failed."));
                        return;
                    }

                    resolve(blob);

                }, "image/jpeg", 0.75);

            };

            img.src = e.target.result;

        };

        reader.readAsDataURL(file);

    });

}


// ======================================================
// SUPABASE IMAGE UPLOAD
// ======================================================

async function uploadMemoryImage(file, userId, surpriseId, index) {

    const compressedImage = await compressImage(file);

    const imagePath =
        `${userId}/${surpriseId}/${index}-${crypto.randomUUID()}.jpg`;

    const { error } = await supabaseClient.storage
        .from("surprise-photos")
        .upload(imagePath, compressedImage, {
            contentType: "image/jpeg",
            upsert: false
        });

    if (error) throw error;

    return imagePath;

}


// ======================================================
// BUILDER SUBMISSION
// ======================================================

function setupBuilderHandlers() {

    $("add-memory-btn").addEventListener("click", () => {
        addMemoryCard();
    });


    $("surprise-form").addEventListener("submit", async (e) => {

        e.preventDefault();

        const { data: sessionData, error: sessionError } =
            await supabaseClient.auth.getSession();

        if (sessionError || !sessionData.session) {
            alert("Please log in before creating a surprise.");
            showAuthView();
            return;
        }

        const user = sessionData.session.user;

        const name = $("target-name").value.trim();
        const nickname = $("target-nickname").value.trim();
        const dobInput = $("target-dob").value.trim();

const dobParts = dobInput.split("/");

if (dobParts.length !== 3) {
    alert("Please enter Date of Birth in DD/MM/YY format.");
    return;
}

const day = Number(dobParts[0]);
const month = Number(dobParts[1]);
const shortYear = Number(dobParts[2]);

// Interpret 00–99 as 2000–2099
const year = 2000 + shortYear;

const dobDate = new Date(year, month - 1, day);

if (
    dobDate.getFullYear() !== year ||
    dobDate.getMonth() !== month - 1 ||
    dobDate.getDate() !== day ||
    !/^\d{2}\/\d{2}\/\d{2}$/.test(dobInput)
) {
    alert("Please enter a valid date in DD/MM/YY format.");
    return;
}

const dob = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

        const boomTimeInput = $("target-boom-time").value;

        const headline = $("custom-headline").value.trim();
        const midnightSub = $("custom-midnight-sub").value.trim();
        const finalWish = $("custom-final-wish").value.trim();

        const cardElements = document.querySelectorAll(
            ".memory-input-card"
        );

        if (cardElements.length === 0) {
            alert("Please add at least one memory.");
            return;
        }

        const submitBtn = $("surprise-form").querySelector(
            'button[type="submit"]'
        );

        submitBtn.disabled = true;
        submitBtn.innerText = "Creating your surprise...";

        let createdSurpriseId = null;
        let uploadedPaths = [];

        try {

            const cards = [];

            for (let i = 0; i < cardElements.length; i++) {

                const card = cardElements[i];

                const file = card.querySelector(".slide-file").files[0];

                const message = card.querySelector(".slide-msg").value.trim();

                if (!file) {
                    throw new Error(`Please choose an image for card ${i + 1}.`);
                }

                if (!message) {
                    throw new Error(`Please enter a message for card ${i + 1}.`);
                }

                if (file.size > 5 * 1024 * 1024) {
                    throw new Error(`Image ${i + 1} exceeds the 5 MB limit.`);
                }

                cards.push({ file, message });

            }

            const unlockDate = new Date(boomTimeInput);

            if (Number.isNaN(unlockDate.getTime())) {
                throw new Error("Please select a valid unlock date and time.");
            }

            // 1. CREATE SURPRISE

            const { data: surprise, error: surpriseError } =
                await supabaseClient
                    .from("surprises")
                    .insert({
                        owner_id: user.id,
                        recipient_name: name,
                        nickname: nickname,
                        recipient_birthday: dob,
                        unlock_at: unlockDate.toISOString(),
                        headline: headline,
                        midnight_sub: midnightSub,
                        final_wish: finalWish
                    })
                    .select("id, share_token")
                    .single();

            if (surpriseError) throw surpriseError;

            createdSurpriseId = surprise.id;

            // 2. UPLOAD PHOTOS

            const slideRecords = [];

            for (let i = 0; i < cards.length; i++) {

                const imagePath = await uploadMemoryImage(
                    cards[i].file,
                    user.id,
                    surprise.id,
                    i
                );

                uploadedPaths.push(imagePath);

                slideRecords.push({
                    surprise_id: surprise.id,
                    position: i,
                    image_path: imagePath,
                    message: cards[i].message
                });

            }

            // 3. SAVE SLIDES

            const { error: slidesError } =
                await supabaseClient
                    .from("surprise_slides")
                    .insert(slideRecords);

            if (slidesError) throw slidesError;

            // 4. GENERATE SHARE LINK

            const link =
                `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(surprise.share_token)}`;

            $("generated-link").value = link;

            $("share-modal").classList.remove("hidden");

            $("share-modal").scrollIntoView({
                behavior: "smooth"
            });

            alert("Your surprise has been created successfully!");

        } catch (error) {

            console.error("Surprise creation error:", error);

            if (createdSurpriseId) {

                if (uploadedPaths.length > 0) {

                    await supabaseClient.storage
                        .from("surprise-photos")
                        .remove(uploadedPaths);

                }

                await supabaseClient
                    .from("surprises")
                    .delete()
                    .eq("id", createdSurpriseId);

            }

            alert("Could not create your surprise: " + error.message);

        } finally {

            submitBtn.disabled = false;

            submitBtn.innerText =
                "Generate Private Surprise Link ✦";

        }

    });


    // COPY SHARE LINK

    $("copy-link-btn").addEventListener("click", async () => {

        const input = $("generated-link");

        try {

            await navigator.clipboard.writeText(input.value);

            alert("Copied link to clipboard. Ready to send!");

        } catch (error) {

            input.select();
            alert("Please copy the selected link manually.");

        }

    });

}


// ======================================================
// RECEIVER: FETCH DATA FROM EDGE FUNCTION
// ======================================================

async function requestSurpriseData() {

    const { data, error } = await supabaseClient.functions.invoke(
        "get-surprise",
        {
            body: {
                share_token: currentShareToken
            }
        }
    );

    if (error) throw error;

    if (!data || !data.surprise) {
        throw new Error("Surprise not found or link has expired.");
    }

    return data;

}


// ======================================================
// RECEIVER: INITIAL LOAD
// ======================================================

async function loadReceiverSurprise(shareToken) {

    $("main-nav").classList.add("hidden");

    $("auth-screen").classList.add("hidden");
    $("builder-screen").classList.add("hidden");

    document.querySelectorAll(".creator-footer").forEach((el) => {
        el.classList.add("hidden");
    });

    $("ambient-bg").classList.add("receiver-pink-theme");

    currentShareToken = shareToken;

    try {

        // First request: fetch safe recipient information.
        // The Edge Function does not return private content while locked.

        const data = await requestSurpriseData();

        const surprise = data.surprise;

        const boomTime = new Date(surprise.unlock_at).getTime();

        if (!Number.isFinite(boomTime)) {
            throw new Error("Invalid surprise unlock time.");
        }

        currentSurprise = {
            name: surprise.recipient_name,
            nickname: surprise.nickname || "",
            dob: surprise.recipient_birthday,
            boomTime: boomTime,
            headline: null,
            midnightSub: null,
            finalWish: null,
            slides: []
        };

        // Show only safe recipient information before unlocking.

        $("recv-name-1").innerText = currentSurprise.name;
        $("recv-name-badge").innerText = currentSurprise.name;
        $("recv-nickname").innerText = currentSurprise.nickname;

        if (data.locked) {

            // Content remains locked. Start the countdown.

            runCountdown(currentSurprise.boomTime);

        } else {

            // Surprise has already unlocked.
            // Load its private content immediately.

            await revealSurprise();

        }

    } catch (error) {

        console.error("Receiver loading error:", error);

        alert(
            "Unable to load this surprise. " +
            "Please check the link and try again."
        );

        window.location.href = window.location.pathname;

    }

}


// ======================================================
// RECEIVER: LOAD CONTENT AFTER UNLOCK
// ======================================================

async function revealSurprise() {

    if (isRevealing) return;

    isRevealing = true;

    try {

        // Ask the server for the content again.
        // The server checks the actual current time before returning it.

        const data = await requestSurpriseData();

        if (data.locked) {
            throw new Error(
                "The surprise is not unlocked yet. Please wait a moment."
            );
        }

        const surprise = data.surprise;
        const slides = data.slides || [];

        if (!slides.length) {
            throw new Error("No memory cards were found.");
        }

        currentSurprise.headline =
            surprise.headline || "Happy Birthday";

        currentSurprise.midnightSub =
            surprise.midnight_sub || "";

        currentSurprise.finalWish =
            surprise.final_wish || "";

        currentSurprise.slides = slides.map((slide) => ({
            image: slide.image_url,
            message: slide.message
        }));

        // Display the unlocked content.

        $("recv-headline").innerText =
            currentSurprise.headline;

        $("recv-midnight-sub").innerText =
            currentSurprise.midnightSub;

        $("recv-final-wish").innerText =
            `"${currentSurprise.finalWish}"`;

        $("total-slides-num").innerText =
            currentSurprise.slides.length;

        // Start the celebration only after content is loaded.

        triggerMidnightCelebration();

    } catch (error) {

        console.error("Reveal error:", error);

        alert(
            "The surprise could not be unlocked. " +
            "Please refresh the page and try again."
        );

    } finally {

        isRevealing = false;

    }

}


// ======================================================
// COUNTDOWN
// ======================================================

function runCountdown(targetTimestamp) {

    $("receiver-countdown").classList.remove("hidden");

    if (countdownTimer) {
        clearInterval(countdownTimer);
    }

    // Update immediately, then every second.

    const updateCountdown = async () => {

        const now = Date.now();

        const diff = targetTimestamp - now;

        if (diff <= 0) {

            clearInterval(countdownTimer);
            countdownTimer = null;

            $("receiver-countdown").classList.add("hidden");

            await revealSurprise();

            return;

        }

        const h = Math.floor(
            (diff % (1000 * 60 * 60 * 24)) /
            (1000 * 60 * 60)
        );

        const m = Math.floor(
            (diff % (1000 * 60 * 60)) /
            (1000 * 60)
        );

        const s = Math.floor(
            (diff % (1000 * 60)) / 1000
        );

        $("t-hours").innerText =
            String(h).padStart(2, "0");

        $("t-mins").innerText =
            String(m).padStart(2, "0");

        $("t-secs").innerText =
            String(s).padStart(2, "0");

    };

    updateCountdown();

    countdownTimer = setInterval(updateCountdown, 1000);

}


// ======================================================
// MIDNIGHT CELEBRATION
// ======================================================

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


// ======================================================
// FALLING EMOJIS
// ======================================================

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

    if (!container || !emojisList || emojisList.length === 0) {
        return;
    }

    activeFallingInterval = setInterval(() => {

        if (document.hidden) return;

        const elem = document.createElement("div");

        elem.className = "floating-element";

        elem.innerText =
            emojisList[Math.floor(Math.random() * emojisList.length)];

        elem.style.left = Math.random() * 92 + "vw";

        elem.style.fontSize =
            Math.random() * 16 + 24 + "px";

        elem.style.animationDuration =
            Math.random() * 1 + 2.2 + "s";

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


// ======================================================
// CAT INTERLUDES
// ======================================================

function showCatInterlude() {

    clearFallingEmojis();

    startFallingEmojis(
        ["🍫", "🍫", "✨", "🍫"],
        12000
    );

    const catModal = $("cat-interlude-modal");

    catModal.classList.remove("hidden");

    $("cat-continue-btn").onclick = () => {

        catModal.classList.add("hidden");

        showCatFlowerInterlude();

    };

}


function showCatFlowerInterlude() {

    clearFallingEmojis();

    startFallingEmojis(
        ["🌸", "🌺", "🌷", "💐", "✨"],
        12000
    );

    const flowerModal = $("cat-flower-modal");

    flowerModal.classList.remove("hidden");

    $("cat-flower-continue-btn").onclick = () => {

        flowerModal.classList.add("hidden");

        beginGallerySequence();

    };

}


// ======================================================
// FALLING BALLOONS AND CHOCOLATES
// ======================================================

function startFallingBalloonsAndChocolates() {

    startFallingEmojis(
        ["🎈", "🍫", "✨", "🎈", "🍫", "💗", "✨"],
        15000
    );

}


// ======================================================
// MEMORY GALLERY
// ======================================================

function beginGallerySequence() {

    clearFallingEmojis();

    $("receiver-slides").classList.remove("hidden");

    currentSlideIndex = 0;

    renderMemorySlide(0);

}


function renderMemorySlide(index) {

    const total = currentSurprise.slides.length;

    const slide = currentSurprise.slides[index];

    startFallingEmojis(
        ["🍫", "💗", "✨", "🎉"],
        15000
    );

    $("slide-num").innerText = index + 1;

    $("active-slide-img").src = slide.image;

    $("active-slide-text").innerText =
        `"${slide.message}"`;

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


// ======================================================
// CONFETTI
// ======================================================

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

        if (Date.now() < end) {
            requestAnimationFrame(frame);
        }

    })();

}


// ======================================================
// FINAL OUTRO
// ======================================================

function triggerGiftWrapOutro() {

    clearFallingEmojis();

    $("receiver-outro").classList.remove("hidden");

    fireAmbientConfetti();

}
