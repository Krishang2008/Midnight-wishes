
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
let currentUserId = null;
let currentSurprise = null;
let currentSlideIndex = 0;
let countdownTimer = null;
let isSignUpMode = false;

let activeFallingInterval = null;
let activeFallingTimeout = null;

let currentShareToken = null;
let isRevealing = false;

let currentDraftId = null;
let isRestoringDraft = false;

let isLoggingOut = false;

// NEW: Tracks whether the current session is anonymous.
let isGuestUser = false;

const $ = (id) => document.getElementById(id);


// ======================================================
// SESSION USER HANDLER
// ======================================================

function applySessionUser(user) {

    if (!user) {

        currentUser = null;
        currentUserId = null;
        isGuestUser = false;

        return;

    }

    currentUserId = user.id;

    isGuestUser = (
        user.is_anonymous === true ||
        user.app_metadata?.provider === "anonymous"
    );

    currentUser = isGuestUser
        ? "Guest"
        : (user.email || "User");

}


// ======================================================
// CUSTOM MIDNIGHT WISHES NOTIFICATIONS
// ======================================================

function setupNotificationSystem() {

    if (document.getElementById("mw-toast-container")) return;

    const style = document.createElement("style");

    style.textContent = `
        #mw-toast-container {
            position: fixed;
            top: 24px;
            right: 24px;
            z-index: 99999;
            display: flex;
            flex-direction: column;
            gap: 12px;
            width: min(390px, calc(100vw - 32px));
            pointer-events: none;
        }

        .mw-toast {
            position: relative;
            display: flex;
            align-items: flex-start;
            gap: 13px;
            padding: 16px 18px;
            border: 1px solid rgba(255,255,255,0.12);
            border-radius: 15px;
            background: rgba(19,19,25,0.94);
            backdrop-filter: blur(22px);
            -webkit-backdrop-filter: blur(22px);
            box-shadow: 0 15px 45px rgba(0,0,0,0.42);
            color: #f4f4f7;
            font-family: var(--font-sans, Arial, sans-serif);
            pointer-events: auto;
            overflow: hidden;
            opacity: 0;
            transform: translateX(35px);
            animation: mwToastIn 0.35s ease forwards;
        }

        .mw-toast::after {
            content: "";
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            width: 3px;
            background: var(--mw-toast-color, #f0c38f);
        }

        .mw-toast.success {
            --mw-toast-color: #8ed9aa;
        }

        .mw-toast.error {
            --mw-toast-color: #ff8585;
        }

        .mw-toast.warning {
            --mw-toast-color: #f0c38f;
        }

        .mw-toast.info {
            --mw-toast-color: #a9baff;
        }

        .mw-toast-icon {
            flex-shrink: 0;
            width: 29px;
            height: 29px;
            display: flex;
            justify-content: center;
            align-items: center;
            border-radius: 50%;
            background: rgba(255,255,255,0.07);
            color: var(--mw-toast-color);
            font-size: 15px;
            font-weight: 600;
        }

        .mw-toast-content {
            flex: 1;
            min-width: 0;
            padding-top: 2px;
        }

        .mw-toast-title {
            font-size: 0.86rem;
            font-weight: 600;
            margin-bottom: 4px;
            color: #ffffff;
        }

        .mw-toast-message {
            font-size: 0.79rem;
            line-height: 1.55;
            color: #b8b8c4;
            overflow-wrap: anywhere;
            white-space: pre-line;
        }

        .mw-toast-close {
            flex-shrink: 0;
            background: none;
            border: none;
            color: #858591;
            font-size: 19px;
            line-height: 1;
            cursor: pointer;
            padding: 0 2px;
        }

        .mw-toast-close:hover {
            color: #ffffff;
        }

        .mw-toast-progress {
            position: absolute;
            left: 0;
            bottom: 0;
            height: 2px;
            width: 100%;
            background: var(--mw-toast-color);
            opacity: 0.55;
            transform-origin: left;
            animation: mwToastProgress var(--mw-toast-duration, 4.5s) linear forwards;
        }

        .mw-toast.mw-toast-out {
            animation: mwToastOut 0.28s ease forwards;
        }

        @keyframes mwToastIn {
            from {
                opacity: 0;
                transform: translateX(35px);
            }
            to {
                opacity: 1;
                transform: translateX(0);
            }
        }

        @keyframes mwToastOut {
            from {
                opacity: 1;
                transform: translateX(0);
            }
            to {
                opacity: 0;
                transform: translateX(25px);
            }
        }

        @keyframes mwToastProgress {
            from { transform: scaleX(1); }
            to { transform: scaleX(0); }
        }

        @media (max-width: 600px) {
            #mw-toast-container {
                top: 14px;
                right: 16px;
                width: calc(100vw - 32px);
            }

            .mw-toast {
                padding: 14px 15px;
            }
        }

        @media (prefers-reduced-motion: reduce) {
            .mw-toast,
            .mw-toast-progress {
                animation-duration: 0.01ms !important;
            }
        }
    `;

    document.head.appendChild(style);

    const container = document.createElement("div");

    container.id = "mw-toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-relevant", "additions");

    document.body.appendChild(container);

}


// Main notification function

function showToast(message, type = "info", duration = 4500) {

    setupNotificationSystem();

    const container = $("mw-toast-container");

    const settings = {
        success: {
            icon: "✓",
            title: "Success"
        },
        error: {
            icon: "!",
            title: "Something went wrong"
        },
        warning: {
            icon: "!",
            title: "Attention"
        },
        info: {
            icon: "✦",
            title: "Midnight Wishes"
        }
    };

    const selected = settings[type] || settings.info;

    const toast = document.createElement("div");

    toast.className = `mw-toast ${type}`;

    toast.style.setProperty(
        "--mw-toast-duration",
        `${duration}ms`
    );

    const icon = document.createElement("div");
    icon.className = "mw-toast-icon";
    icon.textContent = selected.icon;

    const content = document.createElement("div");
    content.className = "mw-toast-content";

    const title = document.createElement("div");
    title.className = "mw-toast-title";
    title.textContent = selected.title;

    const text = document.createElement("div");
    text.className = "mw-toast-message";
    text.textContent = String(message);

    content.appendChild(title);
    content.appendChild(text);

    const closeButton = document.createElement("button");
    closeButton.className = "mw-toast-close";
    closeButton.type = "button";
    closeButton.textContent = "×";
    closeButton.setAttribute("aria-label", "Dismiss notification");

    const progress = document.createElement("div");
    progress.className = "mw-toast-progress";

    toast.appendChild(icon);
    toast.appendChild(content);
    toast.appendChild(closeButton);
    toast.appendChild(progress);

    container.appendChild(toast);

    let dismissed = false;

    const dismiss = () => {

        if (dismissed) return;

        dismissed = true;

        toast.classList.add("mw-toast-out");

        setTimeout(() => {
            toast.remove();
        }, 300);

    };

    closeButton.addEventListener("click", dismiss);

    setTimeout(dismiss, duration);

}


// Intercept existing alert() calls.

window.alert = function(message) {

    const text = String(message);

    let type = "info";

    if (
        /successfully|successful|copied|saved|restored|logged out/i.test(text)
    ) {
        type = "success";
    } else if (
        /could not|failed|error|unable|invalid|expired|not found/i.test(text)
    ) {
        type = "error";
    } else if (
        /please|select|enter|must|exceeds|limit/i.test(text)
    ) {
        type = "warning";
    }

    showToast(text, type);

};


// ======================================================
// CUSTOM FORM VALIDATION
// ======================================================

function setupCustomFormValidation() {

    const forms = document.querySelectorAll("form");

    forms.forEach((form) => {

        form.noValidate = true;

        form.addEventListener("submit", (event) => {

            if (form.dataset.skipCustomValidation === "true") {
                return;
            }

            if (form.checkValidity()) {
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            const invalidField = form.querySelector(":invalid");

            if (invalidField) {

                const label = invalidField.labels?.[0]?.textContent?.trim();

                let message = invalidField.validationMessage;

                if (label) {
                    message = `${label}: ${message}`;
                }

                showToast(
                    message || "Please check the required fields.",
                    "warning"
                );

                invalidField.focus();

            } else {

                showToast(
                    "Please check the required fields.",
                    "warning"
                );

            }

        }, true);

    });

}


// ======================================================
// INITIALIZATION
// ======================================================

window.addEventListener("DOMContentLoaded", async () => {

    setupNotificationSystem();
    setupCustomFormValidation();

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

        applySessionUser(data.session.user);

        await showBuilderView();

    } else {

        applySessionUser(null);

        showAuthView();

    }

}


function showAuthPanel(panelId) {

    const panels = [
        "login-panel",
        "reset-password-panel",
        "new-password-panel"
    ];

    panels.forEach((id) => {

        const panel = $(id);

        if (panel) {
            panel.classList.toggle("hidden", id !== panelId);
        }

    });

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

            showToast(
                "Please enter your email and password.",
                "warning"
            );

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

                    showToast(
                        "Your account has been created successfully!",
                        "success"
                    );

                } else {

                    message.innerText =
                        "Account created! Please check your email to confirm your account.";

                    showToast(
                        "Account created! Please check your email to confirm your account.",
                        "success",
                        6000
                    );

                }

            } else {

                const { error } =
                    await supabaseClient.auth.signInWithPassword({
                        email,
                        password
                    });

                if (error) throw error;

                message.innerText = "Login successful!";

                showToast(
                    "Welcome back! You have logged in successfully.",
                    "success"
                );

            }

        } catch (error) {

            message.innerText = error.message;

            showToast(error.message, "error", 5500);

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

            showToast(error.message, "error");

        }

    });


    // NEW: GUEST LOGIN USING SUPABASE ANONYMOUS AUTHENTICATION

    const guestLoginButton = $("guest-login-btn");

    if (guestLoginButton) {

        guestLoginButton.addEventListener("click", async () => {

            if (guestLoginButton.disabled) return;

            guestLoginButton.disabled = true;
            guestLoginButton.innerText = "Starting guest session...";

            try {

                const { data, error } =
                    await supabaseClient.auth.signInAnonymously();

                if (error) throw error;

                if (!data.session || !data.session.user) {

                    throw new Error(
                        "Guest session could not be started. Please try again."
                    );

                }

                applySessionUser(data.session.user);

                await showBuilderView();

                showToast(
                    "You're now using Midnight Wishes as a guest. You can create and share surprises without creating an account.",
                    "success",
                    6000
                );

            } catch (error) {

                console.error("Guest login error:", error);

                showToast(
                    "Guest login failed: " + error.message,
                    "error",
                    6000
                );

            } finally {

                guestLoginButton.disabled = false;
                guestLoginButton.innerText = "Continue as Guest";

            }

        });

    }


    // FORGOT PASSWORD

    $("forgot-password-btn").addEventListener("click", () => {

        $("reset-email").value = $("email").value.trim();

        $("reset-password-message").innerText = "";

        showAuthPanel("reset-password-panel");

    });


    // SEND PASSWORD RESET EMAIL

    $("reset-password-form").addEventListener("submit", async (e) => {

        e.preventDefault();

        const email = $("reset-email").value.trim();
        const button = $("reset-password-submit-btn");
        const message = $("reset-password-message");

        if (!email) {

            showToast(
                "Please enter your email address.",
                "warning"
            );

            return;

        }

        button.disabled = true;
        message.innerText = "Sending reset link...";

        try {

            const { error } =
                await supabaseClient.auth.resetPasswordForEmail(email, {

                    redirectTo:
                        window.location.origin +
                        window.location.pathname

                });

            if (error) throw error;

            message.innerText =
                "If an account exists for this email, a password reset link will be sent. Please check your inbox.";

            showToast(
                "Password reset instructions have been requested. Check your inbox.",
                "success",
                5500
            );

        } catch (error) {

            message.innerText = error.message;

            showToast(error.message, "error");

        } finally {

            button.disabled = false;

        }

    });


    // RETURN TO LOGIN

    $("back-to-login-btn").addEventListener("click", () => {

        showAuthPanel("login-panel");

    });


    // UPDATE PASSWORD AFTER RESET LINK

    $("update-password-form").addEventListener("submit", async (e) => {

        e.preventDefault();

        const password = $("new-password").value;
        const confirmPassword = $("confirm-new-password").value;

        const button = $("update-password-btn");
        const message = $("update-password-message");

        if (password.length < 6) {

            showToast(
                "Your password must contain at least 6 characters.",
                "warning"
            );

            return;

        }

        if (password !== confirmPassword) {

            showToast(
                "Passwords do not match.",
                "warning"
            );

            return;

        }

        button.disabled = true;
        message.innerText = "Updating password...";

        try {

            const { error } = await supabaseClient.auth.updateUser({
                password
            });

            if (error) throw error;

            message.innerText =
                "Password updated successfully! You can now continue.";

            $("update-password-form").reset();

            showToast(
                "Your password has been updated successfully!",
                "success"
            );

        } catch (error) {

            message.innerText = error.message;

            showToast(error.message, "error");

        } finally {

            button.disabled = false;

        }

    });


    // LOGOUT - REGISTERED USERS SAVE DRAFT.
    // GUEST USERS LOG OUT WITHOUT SAVING A DRAFT.

    $("logout-btn").addEventListener("click", async () => {

        const button = $("logout-btn");

        if (isLoggingOut) return;

        isLoggingOut = true;
        button.disabled = true;

        const wasGuest = isGuestUser;

        let draftSaved = true;
        let draftError = null;

        try {

            if (currentUserId && !wasGuest) {

                setDraftStatus("Saving your draft before logout...");

                try {

                    await saveDraft(false);

                } catch (error) {

                    draftSaved = false;
                    draftError = error;

                    console.error("Draft saving failed:", error);

                }

            }

            const { error: logoutError } =
                await supabaseClient.auth.signOut();

            if (logoutError) throw logoutError;

            applySessionUser(null);

            currentDraftId = null;

            showAuthView();

            if (wasGuest) {

                showToast(
                    "Your guest session has ended. Thanks for using Midnight Wishes!",
                    "success"
                );

            } else if (!draftSaved) {

                showToast(
                    "You have been logged out, but your latest changes could not be saved. Reason: " +
                    draftError.message,
                    "warning",
                    6500
                );

            } else {

                showToast(
                    "Your draft has been saved and you have been logged out successfully.",
                    "success"
                );

            }

        } catch (error) {

            console.error("Logout error:", error);

            showToast(
                "Logout failed: " + error.message,
                "error"
            );

        } finally {

            isLoggingOut = false;
            button.disabled = false;

        }

    });


    // AUTH STATE LISTENER

    supabaseClient.auth.onAuthStateChange((event, session) => {

        if (event === "PASSWORD_RECOVERY") {

            showAuthPanel("new-password-panel");

            return;

        }

        if (event === "SIGNED_IN" && session) {

            applySessionUser(session.user);

            setTimeout(() => {

                if (currentUserId === session.user.id) {
                    showBuilderView();
                }

            }, 0);

        }

        if (event === "SIGNED_OUT") {

            applySessionUser(null);

            currentDraftId = null;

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

    showAuthPanel("login-panel");

}


async function showBuilderView() {

    $("auth-screen").classList.add("hidden");
    $("builder-screen").classList.remove("hidden");
    $("nav-user-info").classList.remove("hidden");

    $("nav-greeting").innerText = `@${currentUser || "User"}`;

    // NEW: Hide draft controls for guests.

    const draftControls = $("draft-controls");

    if (draftControls) {

        draftControls.classList.toggle("hidden", isGuestUser);

    }

    if (isGuestUser) {

        currentDraftId = null;

        setDraftStatus("");

        const restoreButton = $("restore-draft-btn");

        if (restoreButton) {
            restoreButton.classList.add("hidden");
        }

    }

    const container = $("memory-cards-container");

    if (container.children.length === 0) {
        addMemoryCard();
    }

    await checkSavedDraft();

}


// ======================================================
// DRAFT STATUS
// ======================================================

function setDraftStatus(message) {

    const status = $("draft-status");

    if (status) {
        status.innerText = message || "";
    }

}


// ======================================================
// CHECK FOR SAVED DRAFT
// ======================================================

async function checkSavedDraft() {

    // Guests cannot access saved drafts.

    if (isGuestUser) {

        currentDraftId = null;

        const draftControls = $("draft-controls");
        const restoreButton = $("restore-draft-btn");

        if (draftControls) {
            draftControls.classList.add("hidden");
        }

        if (restoreButton) {
            restoreButton.classList.add("hidden");
        }

        setDraftStatus("");

        return;

    }

    if (!currentUserId) return;

    try {

        const { data, error } = await supabaseClient
            .from("surprise_drafts")
            .select("id, updated_at")
            .eq("user_id", currentUserId)
            .maybeSingle();

        if (error) throw error;

        const restoreButton = $("restore-draft-btn");

        if (data) {

            currentDraftId = data.id;

            restoreButton.classList.remove("hidden");

            setDraftStatus(
                "A saved draft is available for your account."
            );

        } else {

            currentDraftId = null;

            restoreButton.classList.add("hidden");

            setDraftStatus("");

        }

    } catch (error) {

        console.error("Draft check error:", error);

        setDraftStatus(
            "Unable to check for saved drafts. Please refresh and try again."
        );

    }

}


// ======================================================
// DYNAMIC MEMORY CARDS
// ======================================================

function addMemoryCard(options = {}) {

    const container = $("memory-cards-container");
    const count = container.children.length + 1;

    const card = document.createElement("div");

    card.className = "memory-input-card";
    card.dataset.existingImagePath = options.imagePath || "";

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
    const messageInput = card.querySelector(".slide-msg");

    messageInput.value = options.message || "";

    fileInput.addEventListener("change", (e) => {

        const file = e.target.files[0];

        if (!file) {

            fileNameSpan.innerText = "Select Image";

            return;

        }

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {

            showToast(
                "Please select a JPG, PNG or WEBP image.",
                "warning"
            );

            fileInput.value = "";
            fileNameSpan.innerText = "Select Image";

            return;

        }

        if (file.size > 5 * 1024 * 1024) {

            showToast(
                "Image must be smaller than 5 MB.",
                "warning"
            );

            fileInput.value = "";
            fileNameSpan.innerText = "Select Image";

            return;

        }

        card.dataset.existingImagePath = "";

        fileNameSpan.innerText =
            file.name.length > 19
                ? file.name.slice(0, 16) + "..."
                : file.name;

        const oldPreview = card.querySelector(".draft-image-preview");

        if (oldPreview) oldPreview.remove();

    });

    if (options.imagePath) {

        fileNameSpan.innerText = "Saved image restored";

        showDraftImagePreview(card, options.imagePath);

    }

    const removeBtn = card.querySelector(".btn-remove-card");

    if (removeBtn) {

        removeBtn.addEventListener("click", () => {

            card.remove();

            renumberCards();

        });

    }

    container.appendChild(card);

}


async function showDraftImagePreview(card, imagePath) {

    try {

        const { data, error } = await supabaseClient.storage
            .from("surprise-photos")
            .createSignedUrl(imagePath, 3600);

        if (error) throw error;

        const preview = document.createElement("img");

        preview.className = "draft-image-preview";
        preview.src = data.signedUrl;
        preview.alt = "Saved memory image";

        preview.style.display = "block";
        preview.style.width = "100%";
        preview.style.maxWidth = "300px";
        preview.style.maxHeight = "220px";
        preview.style.objectFit = "cover";
        preview.style.borderRadius = "12px";
        preview.style.margin = "12px 0";

        const textarea = card.querySelector(".slide-msg");

        textarea.before(preview);

    } catch (error) {

        console.error("Draft image preview error:", error);

    }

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

async function uploadMemoryImage(file, userId, folderId, index) {

    const compressedImage = await compressImage(file);

    const imagePath =
        `${userId}/${folderId}/${index}-${crypto.randomUUID()}.jpg`;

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
// SAVE DRAFT
// ======================================================

async function saveDraft(showAlert = true) {

    // Guests are not allowed to save drafts.

    if (isGuestUser) {

        throw new Error(
            "Guest mode does not support saving drafts. Please create an account to save your work."
        );

    }

    const { data: sessionData, error: sessionError } =
        await supabaseClient.auth.getSession();

    if (sessionError || !sessionData.session) {

        throw new Error("Please log in before saving a draft.");

    }

    const user = sessionData.session.user;

    const cards = Array.from(
        document.querySelectorAll(".memory-input-card")
    );

    setDraftStatus("Saving your draft...");

    const { data: existingDraft, error: fetchError } =
        await supabaseClient
            .from("surprise_drafts")
            .select("id, draft_data")
            .eq("user_id", user.id)
            .maybeSingle();

    if (fetchError) throw fetchError;

    const draftId =
        existingDraft?.id || crypto.randomUUID();

    const draftCards = [];

    for (let i = 0; i < cards.length; i++) {

        const card = cards[i];

        const file = card.querySelector(".slide-file").files[0];

        const message =
            card.querySelector(".slide-msg").value.trim();

        let imagePath = card.dataset.existingImagePath || "";

        if (file) {

            if (file.size > 5 * 1024 * 1024) {

                throw new Error(`Image ${i + 1} exceeds the 5 MB limit.`);

            }

            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {

                throw new Error(`Invalid image format in memory ${i + 1}.`);

            }

            imagePath = await uploadMemoryImage(
                file,
                user.id,
                `drafts/${draftId}`,
                i
            );

            card.dataset.existingImagePath = imagePath;

        }

        draftCards.push({
            image_path: imagePath,
            message: message
        });

    }

    const draftData = {

        recipient_name: $("target-name").value.trim(),

        nickname: $("target-nickname").value.trim(),

        recipient_birthday: $("target-dob").value,

        unlock_at: $("target-boom-time").value,

        headline: $("custom-headline").value.trim(),

        midnight_sub: $("custom-midnight-sub").value.trim(),

        final_wish: $("custom-final-wish").value.trim(),

        cards: draftCards

    };

    const { error: saveError } = await supabaseClient
        .from("surprise_drafts")
        .upsert({

            id: draftId,
            user_id: user.id,
            draft_data: draftData,
            updated_at: new Date().toISOString()

        }, {
            onConflict: "user_id"
        });

    if (saveError) throw saveError;

    currentDraftId = draftId;

    const restoreButton = $("restore-draft-btn");

    if (restoreButton) {
        restoreButton.classList.remove("hidden");
    }

    setDraftStatus(
        "Draft saved successfully. Your work is safe in your account."
    );

    if (showAlert) {

        showToast(
            "Your draft has been saved successfully!",
            "success"
        );

    }

    return true;

}


// ======================================================
// RESTORE DRAFT
// ======================================================

async function restoreDraft() {

    if (isGuestUser) {

        showToast(
            "Guest mode does not support restoring drafts. Please log in with your account.",
            "warning"
        );

        return;

    }

    if (!currentUserId) {

        showToast("Please log in first.", "warning");

        return;

    }

    const button = $("restore-draft-btn");

    button.disabled = true;

    setDraftStatus("Restoring your saved draft...");

    try {

        const { data, error } = await supabaseClient
            .from("surprise_drafts")
            .select("id, draft_data")
            .eq("user_id", currentUserId)
            .maybeSingle();

        if (error) throw error;

        if (!data) {

            throw new Error("No saved draft was found.");

        }

        const draft = data.draft_data;

        isRestoringDraft = true;

        currentDraftId = data.id;

        $("target-name").value =
            draft.recipient_name || "";

        $("target-nickname").value =
            draft.nickname || "";

        $("target-dob").value =
            draft.recipient_birthday || "";

        $("target-boom-time").value =
            draft.unlock_at || "";

        $("custom-headline").value =
            draft.headline || "";

        $("custom-midnight-sub").value =
            draft.midnight_sub || "";

        $("custom-final-wish").value =
            draft.final_wish || "";

        const container = $("memory-cards-container");

        container.innerHTML = "";

        const cards = draft.cards || [];

        for (const card of cards) {

            addMemoryCard({
                imagePath: card.image_path,
                message: card.message
            });

        }

        if (!cards.length) {
            addMemoryCard();
        }

        isRestoringDraft = false;

        setDraftStatus(
            "Your saved draft has been restored successfully."
        );

        showToast(
            "Your saved draft has been restored!",
            "success"
        );

    } catch (error) {

        isRestoringDraft = false;

        console.error("Draft restoration error:", error);

        setDraftStatus("Could not restore your draft.");

        showToast(
            "Could not restore your draft: " + error.message,
            "error"
        );

    } finally {

        button.disabled = false;

    }

}


// ======================================================
// BUILDER SUBMISSION
// ======================================================

function setupBuilderHandlers() {

    $("add-memory-btn").addEventListener("click", () => {

        addMemoryCard();

        showToast(
            "A new memory card has been added.",
            "info",
            2500
        );

    });


    // SAVE DRAFT BUTTON

    $("save-draft-btn").addEventListener("click", async () => {

        if (isGuestUser) {

            showToast(
                "Guest mode does not support saving drafts. Create an account to save your work.",
                "warning"
            );

            return;

        }

        const button = $("save-draft-btn");

        button.disabled = true;

        try {

            await saveDraft(true);

        } catch (error) {

            console.error("Save draft error:", error);

            setDraftStatus("Draft could not be saved.");

            showToast(
                "Could not save your draft: " + error.message,
                "error"
            );

        } finally {

            button.disabled = false;

        }

    });


    // RESTORE DRAFT BUTTON

    $("restore-draft-btn").addEventListener("click", async () => {

        await restoreDraft();

    });


    // CREATE SURPRISE

    $("surprise-form").addEventListener("submit", async (e) => {

        e.preventDefault();

        const { data: sessionData, error: sessionError } =
            await supabaseClient.auth.getSession();

        if (sessionError || !sessionData.session) {

            showToast(
                "Please log in before creating a surprise.",
                "warning"
            );

            showAuthView();

            return;

        }

        const user = sessionData.session.user;

        const name = $("target-name").value.trim();
        const nickname = $("target-nickname").value.trim();

        const dob = $("target-dob").value;

        const boomTimeInput = $("target-boom-time").value;

        const headline = $("custom-headline").value.trim();
        const midnightSub = $("custom-midnight-sub").value.trim();
        const finalWish = $("custom-final-wish").value.trim();

        const cardElements = document.querySelectorAll(
            ".memory-input-card"
        );

        if (cardElements.length === 0) {

            showToast(
                "Please add at least one memory.",
                "warning"
            );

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

                const file =
                    card.querySelector(".slide-file").files[0];

                const existingPath =
                    card.dataset.existingImagePath || "";

                const message =
                    card.querySelector(".slide-msg").value.trim();

                if (!file && !existingPath) {

                    throw new Error(
                        `Please choose an image for card ${i + 1}.`
                    );

                }

                if (!message) {

                    throw new Error(
                        `Please enter a message for card ${i + 1}.`
                    );

                }

                if (file && file.size > 5 * 1024 * 1024) {

                    throw new Error(
                        `Image ${i + 1} exceeds the 5 MB limit.`
                    );

                }

                cards.push({
                    file,
                    existingPath,
                    message
                });

            }

            const unlockDate = new Date(boomTimeInput);

            if (Number.isNaN(unlockDate.getTime())) {

                throw new Error(
                    "Please select a valid unlock date and time."
                );

            }

            showToast(
                "Creating your surprise. Please wait...",
                "info",
                3000
            );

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

            // 2. UPLOAD OR COPY PHOTOS

            const slideRecords = [];

            for (let i = 0; i < cards.length; i++) {

                let imagePath;

                if (cards[i].file) {

                    imagePath = await uploadMemoryImage(
                        cards[i].file,
                        user.id,
                        surprise.id,
                        i
                    );

                } else {

                    const { data: imageBlob, error: downloadError } =
                        await supabaseClient.storage
                            .from("surprise-photos")
                            .download(cards[i].existingPath);

                    if (downloadError) throw downloadError;

                    imagePath = await uploadMemoryImage(
                        imageBlob,
                        user.id,
                        surprise.id,
                        i
                    );

                }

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

            // 5. REMOVE SAVED DRAFT AFTER SUCCESSFUL PUBLISHING.
            // For guests, this function safely returns without querying drafts.

            await deleteCurrentDraft();

            showToast(
                "Your surprise has been created successfully!",
                "success",
                5500
            );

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

            showToast(
                "Could not create your surprise: " + error.message,
                "error",
                6000
            );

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

            showToast(
                "Copied link to clipboard. Ready to send!",
                "success"
            );

        } catch (error) {

            input.select();

            showToast(
                "Automatic copying is unavailable. Your link has been selected so you can copy it manually.",
                "warning",
                5500
            );

        }

    });

}


// ======================================================
// DELETE CURRENT DRAFT AFTER PUBLISHING
// ======================================================

async function deleteCurrentDraft() {

    // Guests have no drafts to delete.

    if (isGuestUser) return;

    if (!currentUserId) return;

    const { data: draft, error: fetchError } =
        await supabaseClient
            .from("surprise_drafts")
            .select("id, draft_data")
            .eq("user_id", currentUserId)
            .maybeSingle();

    if (fetchError) {

        console.error("Could not retrieve published draft:", fetchError);

        return;

    }

    if (!draft) return;

    const paths = (draft.draft_data?.cards || [])
        .map(card => card.image_path)
        .filter(Boolean);

    if (paths.length) {

        const { error: storageError } = await supabaseClient.storage
            .from("surprise-photos")
            .remove(paths);

        if (storageError) {

            console.error("Draft photo cleanup error:", storageError);

        }

    }

    const { error: deleteError } = await supabaseClient
        .from("surprise_drafts")
        .delete()
        .eq("user_id", currentUserId);

    if (deleteError) {

        console.error("Draft cleanup error:", deleteError);

        return;

    }

    currentDraftId = null;

    $("restore-draft-btn").classList.add("hidden");

    setDraftStatus("Your surprise has been published.");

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

        $("recv-name-1").innerText = currentSurprise.name;
        $("recv-name-badge").innerText = currentSurprise.name;
        $("recv-nickname").innerText = currentSurprise.nickname;

        if (data.locked) {

            runCountdown(currentSurprise.boomTime);

        } else {

            await revealSurprise();

        }

    } catch (error) {

        console.error("Receiver loading error:", error);

        showToast(
            "Unable to load this surprise. Please check the link and try again.",
            "error",
            6000
        );

        setTimeout(() => {

            window.location.href = window.location.pathname;

        }, 3500);

    }

}


// ======================================================
// RECEIVER: LOAD CONTENT AFTER UNLOCK
// ======================================================

async function revealSurprise() {

    if (isRevealing) return;

    isRevealing = true;

    try {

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

        $("recv-headline").innerText =
            currentSurprise.headline;

        $("recv-midnight-sub").innerText =
            currentSurprise.midnightSub;

        $("recv-final-wish").innerText =
            `"${currentSurprise.finalWish}"`;

        $("total-slides-num").innerText =
            currentSurprise.slides.length;

        triggerMidnightCelebration();

    } catch (error) {

        console.error("Reveal error:", error);

        showToast(
            "The surprise could not be unlocked. Please refresh the page and try again.",
            "error",
            5500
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
