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
// CONSTANTS
// ======================================================
const PHOTO_BUCKET = "surprise-photos";
const MEDIA_BUCKET = "surprise-media";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_MEDIA_SIZE = 20 * 1024 * 1024;

const IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const VIDEO_TYPES = [
    "video/mp4",
    "video/webm"
];

const AUDIO_TYPES = [
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/wav",
    "audio/webm",
    "audio/ogg",
    "audio/aac",
    "audio/x-m4a"
];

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
let isGuestUser = false;

// Media state
let customMusicFile = null;
let voiceNoteFile = null;

let draftMusicPath = "";
let draftVoicePath = "";

let recordingStream = null;
let mediaRecorder = null;
let recordedAudioChunks = [];

let backgroundAudioContext = null;
let backgroundAudioNodes = [];

let currentMusicObjectUrl = null;
let currentVoiceObjectUrl = null;

let receiverMusicStarted = false;

const $ = (id) => document.getElementById(id);

// ======================================================
// AUDIO MIME HELPERS
// ======================================================

// Removes codec information from MIME types.
// Example: audio/webm;codecs=opus becomes audio/webm.
function getBaseMimeType(type) {
    return String(type || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
}

function isSupportedAudioFile(file) {
    if (!file) return false;

    return AUDIO_TYPES.includes(getBaseMimeType(file.type));
}

function getUploadContentType(file) {
    const mimeType = getBaseMimeType(file?.type);

    if (AUDIO_TYPES.includes(mimeType)) {
        return mimeType;
    }

    return file?.type || "application/octet-stream";
}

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

    isGuestUser =
        user.is_anonymous === true ||
        user.app_metadata?.provider === "anonymous";

    currentUser = isGuestUser
        ? "Guest"
        : (user.email || "User");
}

// ======================================================
// NOTIFICATION SYSTEM
// ======================================================
function setupNotificationSystem() {
    if ($("mw-toast-container")) return;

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
            from {
                transform: scaleX(1);
            }
            to {
                transform: scaleX(0);
            }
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
    toast.style.setProperty("--mw-toast-duration", `${duration}ms`);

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

        setTimeout(() => toast.remove(), 300);
    };

    closeButton.addEventListener("click", dismiss);

    setTimeout(dismiss, duration);
}

window.alert = function(message) {
    const text = String(message);

    let type = "info";

    if (/successfully|successful|copied|saved|restored|logged out/i.test(text)) {
        type = "success";
    } else if (/could not|failed|error|unable|invalid|expired|not found/i.test(text)) {
        type = "error";
    } else if (/please|select|enter|must|exceeds|limit/i.test(text)) {
        type = "warning";
    }

    showToast(text, type);
};

// ======================================================
// CUSTOM FORM VALIDATION
// ======================================================
function setupCustomFormValidation() {
    document.querySelectorAll("form").forEach((form) => {
        form.noValidate = true;

        form.addEventListener("submit", (event) => {
            if (form.dataset.skipCustomValidation === "true") return;
            if (form.checkValidity()) return;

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
    setupMediaBuilderHandlers();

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
    [
        "login-panel",
        "reset-password-panel",
        "new-password-panel"
    ].forEach((id) => {
        const panel = $(id);

        if (panel) {
            panel.classList.toggle("hidden", id !== panelId);
        }
    });
}

function setupAuthHandlers() {
    $("tab-login").addEventListener("click", () => setAuthMode(false));
    $("tab-signup").addEventListener("click", () => setAuthMode(true));

    // EMAIL AND PASSWORD
    $("auth-form").addEventListener("submit", async (e) => {
        e.preventDefault();

        const email = $("email").value.trim();
        const password = $("password").value;
        const message = $("auth-message");
        const submitBtn = $("auth-submit-btn");

        if (!email || !password) {
            showToast("Please enter your email and password.", "warning");
            return;
        }

        submitBtn.disabled = true;
        message.innerText = "Please wait...";

        try {
            if (isSignUpMode) {
                const { data, error } = await supabaseClient.auth.signUp({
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
                const { error } = await supabaseClient.auth.signInWithPassword({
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

    // GOOGLE LOGIN
    $("google-login-btn").addEventListener("click", async () => {
        const message = $("auth-message");

        message.innerText = "Connecting to Google...";

        try {
            const { error } = await supabaseClient.auth.signInWithOAuth({
                provider: "google",
                options: {
                    redirectTo: window.location.origin + window.location.pathname
                }
            });

            if (error) throw error;
        } catch (error) {
            message.innerText = error.message;
            showToast(error.message, "error");
        }
    });

    // GUEST LOGIN
    const guestLoginButton = $("guest-login-btn");

    if (guestLoginButton) {
        guestLoginButton.addEventListener("click", async () => {
            if (guestLoginButton.disabled) return;

            guestLoginButton.disabled = true;
            guestLoginButton.innerText = "Starting guest session...";

            try {
                const { data, error } = await supabaseClient.auth.signInAnonymously();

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

    // SEND RESET EMAIL
    $("reset-password-form").addEventListener("submit", async (e) => {
        e.preventDefault();

        const email = $("reset-email").value.trim();
        const button = $("reset-password-submit-btn");
        const message = $("reset-password-message");

        if (!email) {
            showToast("Please enter your email address.", "warning");
            return;
        }

        button.disabled = true;
        message.innerText = "Sending reset link...";

        try {
            const { error } = await supabaseClient.auth.resetPasswordForEmail(
                email,
                {
                    redirectTo: window.location.origin + window.location.pathname
                }
            );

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

    // BACK TO LOGIN
    $("back-to-login-btn").addEventListener("click", () => {
        showAuthPanel("login-panel");
    });

    // UPDATE PASSWORD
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
            showToast("Passwords do not match.", "warning");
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

    // LOGOUT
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

            const { error: logoutError } = await supabaseClient.auth.signOut();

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
                    "You have been logged out, but your latest changes could not be saved. Reason: " + draftError.message,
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

    const draftControls = $("draft-controls");

    if (draftControls) {
        draftControls.classList.toggle("hidden", isGuestUser);
    }

    if (isGuestUser) {
        currentDraftId = null;

        setDraftStatus("");

        $("restore-draft-btn").classList.add("hidden");
    }

    const container = $("memory-cards-container");

    if (container.children.length === 0) {
        addMemoryCard();
    }

    await checkSavedDraft();
}

// ======================================================
// STORAGE HELPERS
// ======================================================
function getFileExtension(file, fallback) {
    const name = file?.name || "";
    const match = name.match(/\.([a-zA-Z0-9]+)$/);

    if (match) return match[1].toLowerCase();

    const mime = getBaseMimeType(file?.type);

    const mimeExtensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",

        "video/mp4": "mp4",
        "video/webm": "webm",

        "audio/mpeg": "mp3",
        "audio/mp3": "mp3",
        "audio/mp4": "m4a",
        "audio/x-m4a": "m4a",
        "audio/wav": "wav",
        "audio/webm": "webm",
        "audio/ogg": "ogg",
        "audio/aac": "aac"
    };

    return mimeExtensions[mime] || fallback;
}

async function uploadMediaFile(file, userId, folderId, prefix) {
    if (!file) {
        throw new Error("No media file was selected.");
    }

    if (file.size > MAX_MEDIA_SIZE) {
        throw new Error("Media files must be 20 MB or smaller.");
    }

    const extension = getFileExtension(file, "bin");

    const path =
        `${userId}/${folderId}/${prefix}-${crypto.randomUUID()}.${extension}`;

    const contentType = getUploadContentType(file);

    const { error } = await supabaseClient.storage
        .from(MEDIA_BUCKET)
        .upload(path, file, {
            contentType,
            upsert: false
        });

    if (error) throw error;

    return path;
}

async function uploadMemoryImage(file, userId, folderId, index) {
    const compressedImage = await compressImage(file);

    const imagePath =
        `${userId}/${folderId}/${index}-${crypto.randomUUID()}.jpg`;

    const { error } = await supabaseClient.storage
        .from(PHOTO_BUCKET)
        .upload(imagePath, compressedImage, {
            contentType: "image/jpeg",
            upsert: false
        });

    if (error) throw error;

    return imagePath;
}

async function copyStorageFile(
    sourceBucket,
    sourcePath,
    destinationBucket,
    destinationPath,
    contentType
) {
    const {
        data: blob,
        error: downloadError
    } = await supabaseClient.storage
        .from(sourceBucket)
        .download(sourcePath);

    if (downloadError) throw downloadError;

    let finalContentType =
        contentType || getBaseMimeType(blob.type) || "application/octet-stream";

    finalContentType = getBaseMimeType(finalContentType);

    const { error: uploadError } = await supabaseClient.storage
        .from(destinationBucket)
        .upload(destinationPath, blob, {
            contentType: finalContentType,
            upsert: false
        });

    if (uploadError) throw uploadError;

    return destinationPath;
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
    if (isGuestUser) {
        currentDraftId = null;

        $("draft-controls").classList.add("hidden");
        $("restore-draft-btn").classList.add("hidden");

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

        if (data) {
            currentDraftId = data.id;

            $("restore-draft-btn").classList.remove("hidden");

            setDraftStatus(
                "A saved draft is available for your account."
            );
        } else {
            currentDraftId = null;

            $("restore-draft-btn").classList.add("hidden");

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
// IMAGE COMPRESSION
// ======================================================
function compressImage(file, maxWidth = 900) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onerror = () => {
            reject(new Error("Could not read the selected image."));
        };

        reader.onload = (e) => {
            const img = new Image();

            img.onerror = () => {
                reject(new Error("Invalid image file."));
            };

            img.onload = () => {
                const canvas = document.createElement("canvas");

                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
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
// MEMORY CARD PREVIEW
// ======================================================
function removeCardPreview(card) {
    card.querySelectorAll(
        ".draft-image-preview, .draft-video-preview"
    ).forEach((element) => element.remove());
}

async function showDraftMediaPreview(card, mediaPath, mediaType) {
    try {
        const bucket =
            mediaType === "video"
                ? MEDIA_BUCKET
                : PHOTO_BUCKET;

        const {
            data,
            error
        } = await supabaseClient.storage
            .from(bucket)
            .createSignedUrl(mediaPath, 3600);

        if (error) throw error;

        let preview;

        if (mediaType === "video") {
            preview = document.createElement("video");

            preview.className = "draft-video-preview";
            preview.controls = true;
            preview.playsInline = true;
            preview.preload = "metadata";
        } else {
            preview = document.createElement("img");

            preview.className = "draft-image-preview";
            preview.alt = "Saved memory image";
        }

        preview.src = data.signedUrl;

        preview.style.display = "block";
        preview.style.width = "100%";
        preview.style.maxWidth = "300px";
        preview.style.maxHeight = "220px";
        preview.style.objectFit = "cover";
        preview.style.borderRadius = "12px";
        preview.style.margin = "12px 0";

        card.querySelector(".slide-msg").before(preview);
    } catch (error) {
        console.error("Draft media preview error:", error);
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

    card.dataset.existingMediaPath =
        options.mediaPath || options.imagePath || "";

    card.dataset.mediaType = options.mediaType || "image";

    const restoredType = options.mediaType || "image";

    card.innerHTML = `
        <div class="card-header-bar">
            <div class="card-num">${String(count).padStart(2, "0")}</div>
            ${count > 1 ? '<button type="button" class="btn-remove-card">Remove</button>' : ""}
        </div>

        <label class="custom-file-upload">
            <input
                type="file"
                class="slide-file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            />
            <span class="file-name">Select Photo or Video</span>
        </label>

        <p class="subtitle media-card-help">
            Photos: up to 5 MB. Videos: up to 20 MB.
        </p>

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

        if (!file) return;

        const isImage = IMAGE_TYPES.includes(file.type);
        const isVideo = VIDEO_TYPES.includes(file.type);

        if (!isImage && !isVideo) {
            showToast(
                "Please select a JPG, PNG, WEBP, MP4 or WEBM file.",
                "warning"
            );

            fileInput.value = "";

            return;
        }

        if (isImage && file.size > MAX_IMAGE_SIZE) {
            showToast(
                "Images must be smaller than 5 MB.",
                "warning"
            );

            fileInput.value = "";

            return;
        }

        if (isVideo && file.size > MAX_MEDIA_SIZE) {
            showToast(
                "Videos must be 20 MB or smaller.",
                "warning"
            );

            fileInput.value = "";

            return;
        }

        card.dataset.existingMediaPath = "";
        card.dataset.mediaType = isVideo ? "video" : "image";

        fileNameSpan.innerText =
            file.name.length > 25
                ? file.name.slice(0, 22) + "..."
                : file.name;

        removeCardPreview(card);

        const previewUrl = URL.createObjectURL(file);

        let preview;

        if (isVideo) {
            preview = document.createElement("video");

            preview.className = "draft-video-preview";
            preview.controls = true;
            preview.playsInline = true;
        } else {
            preview = document.createElement("img");

            preview.className = "draft-image-preview";
            preview.alt = "Selected memory";
        }

        preview.src = previewUrl;

        preview.style.display = "block";
        preview.style.width = "100%";
        preview.style.maxWidth = "300px";
        preview.style.maxHeight = "220px";
        preview.style.objectFit = "cover";
        preview.style.borderRadius = "12px";
        preview.style.margin = "12px 0";

        messageInput.before(preview);
    });

    if (options.mediaPath || options.imagePath) {
        fileNameSpan.innerText =
            restoredType === "video"
                ? "Saved video restored"
                : "Saved image restored";

        showDraftMediaPreview(
            card,
            options.mediaPath || options.imagePath,
            restoredType
        );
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

function renumberCards() {
    const cards = $("memory-cards-container")
        .querySelectorAll(".memory-input-card");

    cards.forEach((card, index) => {
        card.querySelector(".card-num").innerText =
            String(index + 1).padStart(2, "0");
    });
}

// ======================================================
// MUSIC BUILDER CONTROLS
// ======================================================
function setupMusicControls() {
    const choice = $("background-music-choice");
    const uploadSection = $("custom-music-upload-section");
    const fileInput = $("custom-background-music");
    const preview = $("background-music-preview");
    const removeButton = $("remove-background-music-btn");

    choice.addEventListener("change", () => {
        const isCustom = choice.value === "custom";

        uploadSection.classList.toggle("hidden", !isCustom);

        if (choice.value === "none") {
            customMusicFile = null;
            draftMusicPath = "";

            fileInput.value = "";

            preview.pause();
            preview.removeAttribute("src");
            preview.classList.add("hidden");

            removeButton.classList.add("hidden");
        }
    });

    fileInput.addEventListener("change", () => {
        const file = fileInput.files[0];

        if (!file) return;

        if (!isSupportedAudioFile(file)) {
            showToast(
                "Please choose a supported audio file such as MP3, M4A, WAV, OGG or WEBM.",
                "warning"
            );

            fileInput.value = "";

            return;
        }

        if (file.size > MAX_MEDIA_SIZE) {
            showToast(
                "Music files must be 20 MB or smaller.",
                "warning"
            );

            fileInput.value = "";

            return;
        }

        customMusicFile = file;
        draftMusicPath = "";

        if (currentMusicObjectUrl) {
            URL.revokeObjectURL(currentMusicObjectUrl);
        }

        currentMusicObjectUrl = URL.createObjectURL(file);

        preview.src = currentMusicObjectUrl;

        preview.classList.remove("hidden");
        removeButton.classList.remove("hidden");

        showToast("Background music selected.", "success");
    });

    removeButton.addEventListener("click", () => {
        customMusicFile = null;
        draftMusicPath = "";

        fileInput.value = "";

        preview.pause();
        preview.removeAttribute("src");
        preview.classList.add("hidden");

        removeButton.classList.add("hidden");

        choice.value = "none";

        uploadSection.classList.add("hidden");

        showToast("Uploaded background music removed.", "info");
    });
}

async function restoreMusicPreview(path) {
    if (!path) return;

    try {
        const {
            data,
            error
        } = await supabaseClient.storage
            .from(MEDIA_BUCKET)
            .createSignedUrl(path, 3600);

        if (error) throw error;

        $("background-music-preview").src = data.signedUrl;

        $("background-music-preview").classList.remove("hidden");

        $("remove-background-music-btn").classList.remove("hidden");
    } catch (error) {
        console.error("Music preview error:", error);
    }
}

// ======================================================
// VOICE NOTE BUILDER CONTROLS
// ======================================================
function stopRecordingStream() {
    if (recordingStream) {
        recordingStream.getTracks().forEach((track) => track.stop());

        recordingStream = null;
    }
}

function clearVoicePreview() {
    const recordedPreview = $("voice-recording-preview");
    const uploadedPreview = $("uploaded-voice-preview");

    recordedPreview.pause();
    recordedPreview.removeAttribute("src");
    recordedPreview.classList.add("hidden");

    uploadedPreview.pause();
    uploadedPreview.removeAttribute("src");
    uploadedPreview.classList.add("hidden");
}

function setupVoiceRecorderControls() {
    const startButton = $("start-voice-recording-btn");
    const stopButton = $("stop-voice-recording-btn");
    const status = $("voice-recording-status");
    const recordedPreview = $("voice-recording-preview");
    const removeRecordedButton = $("remove-recorded-voice-btn");
    const uploadInput = $("voice-note-upload");
    const uploadedPreview = $("uploaded-voice-preview");
    const removeUploadedButton = $("remove-uploaded-voice-btn");

    startButton.addEventListener("click", async () => {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
            showToast(
                "Your browser does not support microphone recording. You can upload an audio file instead.",
                "warning",
                6000
            );

            return;
        }

        try {
            stopRecordingStream();

            recordingStream =
                await navigator.mediaDevices.getUserMedia({
                    audio: true
                });

            recordedAudioChunks = [];

            let recorderOptions = {};

            if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
                recorderOptions.mimeType = "audio/webm;codecs=opus";
            } else if (MediaRecorder.isTypeSupported("audio/webm")) {
                recorderOptions.mimeType = "audio/webm";
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
                recorderOptions.mimeType = "audio/mp4";
            }

            mediaRecorder = new MediaRecorder(
                recordingStream,
                recorderOptions
            );

            mediaRecorder.addEventListener("dataavailable", (event) => {
                if (event.data && event.data.size > 0) {
                    recordedAudioChunks.push(event.data);
                }
            });

            mediaRecorder.addEventListener("stop", () => {
                stopRecordingStream();

                const mimeType =
                    mediaRecorder.mimeType || "audio/webm";

                const baseMimeType = getBaseMimeType(mimeType);

                const extension =
                    baseMimeType === "audio/mp4"
                        ? "m4a"
                        : baseMimeType === "audio/mpeg"
                            ? "mp3"
                            : baseMimeType === "audio/wav"
                                ? "wav"
                                : baseMimeType === "audio/ogg"
                                    ? "ogg"
                                    : "webm";

                const blob = new Blob(recordedAudioChunks, {
                    type: mimeType
                });

                if (blob.size > MAX_MEDIA_SIZE) {
                    voiceNoteFile = null;

                    status.innerText =
                        "Recording exceeded the 20 MB limit. Please record a shorter message.";

                    showToast(
                        "Recording is too large. Please record a shorter voice note.",
                        "warning"
                    );

                    return;
                }

                voiceNoteFile = new File(
                    [blob],
                    `voice-note-${Date.now()}.${extension}`,
                    {
                        type: mimeType
                    }
                );

                draftVoicePath = "";

                if (currentVoiceObjectUrl) {
                    URL.revokeObjectURL(currentVoiceObjectUrl);
                }

                currentVoiceObjectUrl = URL.createObjectURL(blob);

                recordedPreview.src = currentVoiceObjectUrl;

                recordedPreview.classList.remove("hidden");

                removeRecordedButton.classList.remove("hidden");

                uploadInput.value = "";

                uploadedPreview.pause();
                uploadedPreview.removeAttribute("src");
                uploadedPreview.classList.add("hidden");

                removeUploadedButton.classList.add("hidden");

                status.innerText = "Voice note recorded successfully.";

                showToast(
                    "Your voice note has been recorded.",
                    "success"
                );
            });

            mediaRecorder.start();

            startButton.classList.add("hidden");

            stopButton.classList.remove("hidden");
            stopButton.disabled = false;

            status.innerText = "Recording in progress...";
        } catch (error) {
            console.error("Recording error:", error);

            showToast(
                "Could not access your microphone. Please allow microphone permission or upload an audio file.",
                "error",
                6000
            );

            status.innerText = "Microphone access was unavailable.";

            stopRecordingStream();
        }
    });

    stopButton.addEventListener("click", () => {
        if (mediaRecorder && mediaRecorder.state !== "inactive") {
            mediaRecorder.stop();
        }

        stopButton.classList.add("hidden");
        startButton.classList.remove("hidden");

        stopButton.disabled = true;
    });

    removeRecordedButton.addEventListener("click", () => {
        voiceNoteFile = null;
        draftVoicePath = "";

        recordedPreview.pause();
        recordedPreview.removeAttribute("src");
        recordedPreview.classList.add("hidden");

        removeRecordedButton.classList.add("hidden");

        status.innerText = "Recording removed.";

        showToast("Recorded voice note removed.", "info");
    });

    uploadInput.addEventListener("change", () => {
        const file = uploadInput.files[0];

        if (!file) return;

        if (!isSupportedAudioFile(file)) {
            showToast(
                "Please upload a supported audio file.",
                "warning"
            );

            uploadInput.value = "";

            return;
        }

        if (file.size > MAX_MEDIA_SIZE) {
            showToast(
                "Voice notes must be 20 MB or smaller.",
                "warning"
            );

            uploadInput.value = "";

            return;
        }

        voiceNoteFile = file;
        draftVoicePath = "";

        if (currentVoiceObjectUrl) {
            URL.revokeObjectURL(currentVoiceObjectUrl);
        }

        currentVoiceObjectUrl = URL.createObjectURL(file);

        uploadedPreview.src = currentVoiceObjectUrl;

        uploadedPreview.classList.remove("hidden");

        removeUploadedButton.classList.remove("hidden");

        recordedPreview.pause();
        recordedPreview.removeAttribute("src");
        recordedPreview.classList.add("hidden");

        removeRecordedButton.classList.add("hidden");

        status.innerText = "Uploaded voice note selected.";

        showToast("Voice note uploaded successfully.", "success");
    });

    removeUploadedButton.addEventListener("click", () => {
        voiceNoteFile = null;
        draftVoicePath = "";

        uploadInput.value = "";

        uploadedPreview.pause();
        uploadedPreview.removeAttribute("src");
        uploadedPreview.classList.add("hidden");

        removeUploadedButton.classList.add("hidden");

        status.innerText = "Uploaded voice note removed.";

        showToast("Uploaded voice note removed.", "info");
    });
}

function setupMediaBuilderHandlers() {
    setupMusicControls();
    setupVoiceRecorderControls();
}

// ======================================================
// DRAFT SAVE
// ======================================================
async function saveDraft(showAlert = true) {
    if (isGuestUser) {
        throw new Error(
            "Guest mode does not support saving drafts. Please create an account to save your work."
        );
    }

    const {
        data: sessionData,
        error: sessionError
    } = await supabaseClient.auth.getSession();

    if (sessionError || !sessionData.session) {
        throw new Error("Please log in before saving a draft.");
    }

    const user = sessionData.session.user;

    const cards = Array.from(
        document.querySelectorAll(".memory-input-card")
    );

    setDraftStatus("Saving your draft...");

    const {
        data: existingDraft,
        error: fetchError
    } = await supabaseClient
        .from("surprise_drafts")
        .select("id, draft_data")
        .eq("user_id", user.id)
        .maybeSingle();

    if (fetchError) throw fetchError;

    const draftId = existingDraft?.id || crypto.randomUUID();

    const draftCards = [];

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];

        const file = card.querySelector(".slide-file").files[0];

        const message =
            card.querySelector(".slide-msg").value.trim();

        const mediaType = card.dataset.mediaType || "image";

        let mediaPath = card.dataset.existingMediaPath || "";

        if (file) {
            if (mediaType === "image") {
                if (!IMAGE_TYPES.includes(file.type)) {
                    throw new Error(
                        `Invalid image format in memory ${i + 1}.`
                    );
                }

                if (file.size > MAX_IMAGE_SIZE) {
                    throw new Error(
                        `Image ${i + 1} exceeds the 5 MB limit.`
                    );
                }

                mediaPath = await uploadMemoryImage(
                    file,
                    user.id,
                    `drafts/${draftId}`,
                    i
                );
            } else {
                if (!VIDEO_TYPES.includes(file.type)) {
                    throw new Error(
                        `Invalid video format in memory ${i + 1}.`
                    );
                }

                if (file.size > MAX_MEDIA_SIZE) {
                    throw new Error(
                        `Video ${i + 1} exceeds the 20 MB limit.`
                    );
                }

                mediaPath = await uploadMediaFile(
                    file,
                    user.id,
                    `drafts/${draftId}`,
                    `video-${i}`
                );
            }

            card.dataset.existingMediaPath = mediaPath;
        }

        draftCards.push({
            media_path: mediaPath,
            image_path: mediaType === "image" ? mediaPath : "",
            media_type: mediaType,
            message
        });
    }

    // SAVE CUSTOM BACKGROUND MUSIC
    if (customMusicFile) {
        draftMusicPath = await uploadMediaFile(
            customMusicFile,
            user.id,
            `drafts/${draftId}`,
            "background-music"
        );

        // The uploaded draft path is now the saved source.
        // Avoid uploading the same file again on the next save.
        customMusicFile = null;
    }

    // SAVE VOICE NOTE
    if (voiceNoteFile) {
        draftVoicePath = await uploadMediaFile(
            voiceNoteFile,
            user.id,
            `drafts/${draftId}`,
            "voice-note"
        );

        // Keep the draft path for future saves and publishing.
        voiceNoteFile = null;
    }

    const musicChoice = $("background-music-choice").value;

    const draftData = {
        recipient_name: $("target-name").value.trim(),
        nickname: $("target-nickname").value.trim(),
        recipient_birthday: $("target-dob").value,
        unlock_at: $("target-boom-time").value,
        headline: $("custom-headline").value.trim(),
        midnight_sub: $("custom-midnight-sub").value.trim(),
        final_wish: $("custom-final-wish").value.trim(),

        background_music_track: musicChoice,

        background_music_path:
            musicChoice === "custom" ? draftMusicPath : "",

        voice_note_path: draftVoicePath,

        cards: draftCards
    };

    const {
        error: saveError
    } = await supabaseClient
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

    $("restore-draft-btn").classList.remove("hidden");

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
        const {
            data,
            error
        } = await supabaseClient
            .from("surprise_drafts")
            .select("id, draft_data")
            .eq("user_id", currentUserId)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error("No saved draft was found.");
        }

        const draft = data.draft_data || {};

        isRestoringDraft = true;

        currentDraftId = data.id;

        $("target-name").value = draft.recipient_name || "";
        $("target-nickname").value = draft.nickname || "";
        $("target-dob").value = draft.recipient_birthday || "";
        $("target-boom-time").value = draft.unlock_at || "";

        $("custom-headline").value = draft.headline || "";
        $("custom-midnight-sub").value = draft.midnight_sub || "";
        $("custom-final-wish").value = draft.final_wish || "";

        // RESTORE CARDS
        const container = $("memory-cards-container");

        container.innerHTML = "";

        const cards = draft.cards || [];

        for (const card of cards) {
            const mediaPath =
                card.media_path || card.image_path || "";

            addMemoryCard({
                mediaPath,
                imagePath: card.image_path || "",
                mediaType: card.media_type || "image",
                message: card.message || ""
            });
        }

        if (!cards.length) {
            addMemoryCard();
        }

        // RESTORE MUSIC
        customMusicFile = null;

        draftMusicPath = draft.background_music_path || "";

        const musicChoice =
            draft.background_music_track || "none";

        $("background-music-choice").value = musicChoice;

        $("custom-music-upload-section").classList.toggle(
            "hidden",
            musicChoice !== "custom"
        );

        if (musicChoice === "custom" && draftMusicPath) {
            await restoreMusicPreview(draftMusicPath);
        }

        // RESTORE VOICE NOTE
        voiceNoteFile = null;

        draftVoicePath = draft.voice_note_path || "";

        clearVoicePreview();

        $("voice-note-upload").value = "";

        if (draftVoicePath) {
            const {
                data: voiceData,
                error: voiceError
            } = await supabaseClient.storage
                .from(MEDIA_BUCKET)
                .createSignedUrl(draftVoicePath, 3600);

            if (voiceError) throw voiceError;

            $("uploaded-voice-preview").src =
                voiceData.signedUrl;

            $("uploaded-voice-preview").classList.remove("hidden");

            $("remove-uploaded-voice-btn").classList.remove("hidden");

            $("voice-recording-status").innerText =
                "Saved voice note restored.";
        } else {
            $("voice-recording-status").innerText =
                "No saved voice note.";

            $("remove-uploaded-voice-btn").classList.add("hidden");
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

    // SAVE DRAFT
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

    // RESTORE DRAFT
    $("restore-draft-btn").addEventListener("click", async () => {
        await restoreDraft();
    });

    // CREATE SURPRISE
    $("surprise-form").addEventListener("submit", async (e) => {
        e.preventDefault();

        const {
            data: sessionData,
            error: sessionError
        } = await supabaseClient.auth.getSession();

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

        const cardElements = Array.from(
            document.querySelectorAll(".memory-input-card")
        );

        if (cardElements.length === 0) {
            showToast("Please add at least one memory.", "warning");
            return;
        }

        const submitBtn = $("surprise-form").querySelector(
            'button[type="submit"]'
        );

        submitBtn.disabled = true;
        submitBtn.innerText = "Creating your surprise...";

        let createdSurpriseId = null;

        const uploadedPhotoPaths = [];
        const uploadedMediaPaths = [];

        try {
            const cards = [];

            for (let i = 0; i < cardElements.length; i++) {
                const card = cardElements[i];

                const file = card.querySelector(".slide-file").files[0];

                const existingPath =
                    card.dataset.existingMediaPath || "";

                const mediaType =
                    card.dataset.mediaType || "image";

                const message =
                    card.querySelector(".slide-msg").value.trim();

                if (!file && !existingPath) {
                    throw new Error(
                        `Please choose a photo or video for card ${i + 1}.`
                    );
                }

                if (!message) {
                    throw new Error(
                        `Please enter a message for card ${i + 1}.`
                    );
                }

                if (mediaType === "image" && file) {
                    if (!IMAGE_TYPES.includes(file.type)) {
                        throw new Error(
                            `Invalid image format in card ${i + 1}.`
                        );
                    }

                    if (file.size > MAX_IMAGE_SIZE) {
                        throw new Error(
                            `Image ${i + 1} exceeds the 5 MB limit.`
                        );
                    }
                }

                if (mediaType === "video" && file) {
                    if (!VIDEO_TYPES.includes(file.type)) {
                        throw new Error(
                            `Invalid video format in card ${i + 1}.`
                        );
                    }

                    if (file.size > MAX_MEDIA_SIZE) {
                        throw new Error(
                            `Video ${i + 1} exceeds the 20 MB limit.`
                        );
                    }
                }

                cards.push({
                    file,
                    existingPath,
                    mediaType,
                    message
                });
            }

            // VALIDATE MUSIC
            const musicChoice =
                $("background-music-choice").value;

            if (
                musicChoice === "custom" &&
                !customMusicFile &&
                !draftMusicPath
            ) {
                throw new Error(
                    "Please upload a background music file or choose another music option."
                );
            }

            if (
                customMusicFile &&
                !isSupportedAudioFile(customMusicFile)
            ) {
                throw new Error(
                    "Unsupported background music format."
                );
            }

            // VALIDATE VOICE NOTE
            if (
                voiceNoteFile &&
                !isSupportedAudioFile(voiceNoteFile)
            ) {
                throw new Error(
                    "Unsupported voice note format."
                );
            }

            const unlockDate = new Date(boomTimeInput);

            if (Number.isNaN(unlockDate.getTime())) {
                throw new Error(
                    "Please select a valid unlock date and time."
                );
            }

            if (unlockDate.getTime() <= Date.now()) {
                throw new Error(
                    "Please select a future unlock time."
                );
            }

            showToast(
                "Creating your surprise. Please wait...",
                "info",
                3000
            );

            // 1. CREATE SURPRISE ROW
            const {
                data: surprise,
                error: surpriseError
            } = await supabaseClient
                .from("surprises")
                .insert({
                    owner_id: user.id,

                    recipient_name: name,
                    nickname: nickname,
                    recipient_birthday: dob,

                    unlock_at: unlockDate.toISOString(),

                    headline: headline,
                    midnight_sub: midnightSub,
                    final_wish: finalWish,

                    background_music_track:
                        musicChoice === "custom" ||
                        musicChoice === "none"
                            ? null
                            : musicChoice
                })
                .select("id, share_token")
                .single();

            if (surpriseError) throw surpriseError;

            createdSurpriseId = surprise.id;

            // 2. UPLOAD OR COPY MEMORY MEDIA
            const slideRecords = [];

            for (let i = 0; i < cards.length; i++) {
                const card = cards[i];

                let mediaPath;

                if (card.mediaType === "image") {
                    if (card.file) {
                        mediaPath = await uploadMemoryImage(
                            card.file,
                            user.id,
                            surprise.id,
                            i
                        );
                    } else {
                        mediaPath =
                            `${user.id}/${surprise.id}/${i}-${crypto.randomUUID()}.jpg`;

                        await copyStorageFile(
                            PHOTO_BUCKET,
                            card.existingPath,
                            PHOTO_BUCKET,
                            mediaPath,
                            "image/jpeg"
                        );
                    }

                    uploadedPhotoPaths.push(mediaPath);
                } else {
                    if (card.file) {
                        mediaPath = await uploadMediaFile(
                            card.file,
                            user.id,
                            surprise.id,
                            `video-${i}`
                        );
                    } else {
                        const extension =
                            card.existingPath.split(".").pop() || "mp4";

                        mediaPath =
                            `${user.id}/${surprise.id}/video-${i}-${crypto.randomUUID()}.${extension}`;

                        await copyStorageFile(
                            MEDIA_BUCKET,
                            card.existingPath,
                            MEDIA_BUCKET,
                            mediaPath
                        );
                    }

                    uploadedMediaPaths.push(mediaPath);
                }

                slideRecords.push({
                    surprise_id: surprise.id,
                    position: i,
                    image_path: mediaPath,
                    media_type: card.mediaType,
                    message: card.message
                });
            }

            // 3. SAVE SLIDES
            const {
                error: slidesError
            } = await supabaseClient
                .from("surprise_slides")
                .insert(slideRecords);

            if (slidesError) throw slidesError;

            // 4. UPLOAD CUSTOM MUSIC
            let finalMusicPath = null;

            if (musicChoice === "custom") {
                if (customMusicFile) {
                    finalMusicPath = await uploadMediaFile(
                        customMusicFile,
                        user.id,
                        surprise.id,
                        "background-music"
                    );
                } else if (draftMusicPath) {
                    const extension =
                        draftMusicPath.split(".").pop() || "mp3";

                    finalMusicPath =
                        `${user.id}/${surprise.id}/background-music-${crypto.randomUUID()}.${extension}`;

                    await copyStorageFile(
                        MEDIA_BUCKET,
                        draftMusicPath,
                        MEDIA_BUCKET,
                        finalMusicPath
                    );
                }

                if (finalMusicPath) {
                    uploadedMediaPaths.push(finalMusicPath);
                }
            }

            // 5. UPLOAD FINAL VOICE NOTE
            let finalVoicePath = null;

            if (voiceNoteFile) {
                finalVoicePath = await uploadMediaFile(
                    voiceNoteFile,
                    user.id,
                    surprise.id,
                    "voice-note"
                );
            } else if (draftVoicePath) {
                const extension =
                    draftVoicePath.split(".").pop() || "webm";

                finalVoicePath =
                    `${user.id}/${surprise.id}/voice-note-${crypto.randomUUID()}.${extension}`;

                await copyStorageFile(
                    MEDIA_BUCKET,
                    draftVoicePath,
                    MEDIA_BUCKET,
                    finalVoicePath
                );
            }

            if (finalVoicePath) {
                uploadedMediaPaths.push(finalVoicePath);
            }

            // 6. UPDATE SURPRISE MEDIA PATHS
            const {
                error: updateError
            } = await supabaseClient
                .from("surprises")
                .update({
                    background_music_path: finalMusicPath,
                    voice_note_path: finalVoicePath
                })
                .eq("id", surprise.id);

            if (updateError) throw updateError;

            // 7. GENERATE PRIVATE SHARE LINK
            const link =
                `${window.location.origin}${window.location.pathname}?id=${encodeURIComponent(surprise.share_token)}`;

            $("generated-link").value = link;

            $("share-modal").classList.remove("hidden");

            $("share-modal").scrollIntoView({
                behavior: "smooth"
            });

            // 8. CLEAN UP DRAFT AFTER SUCCESS
            await deleteCurrentDraft();

            showToast(
                "Your surprise has been created successfully!",
                "success",
                5500
            );
        } catch (error) {
            console.error("Surprise creation error:", error);

            if (createdSurpriseId) {
                if (uploadedPhotoPaths.length) {
                    await supabaseClient.storage
                        .from(PHOTO_BUCKET)
                        .remove(uploadedPhotoPaths);
                }

                if (uploadedMediaPaths.length) {
                    await supabaseClient.storage
                        .from(MEDIA_BUCKET)
                        .remove(uploadedMediaPaths);
                }

                await supabaseClient
                    .from("surprise_slides")
                    .delete()
                    .eq("surprise_id", createdSurpriseId);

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

    // COPY LINK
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
// DELETE CURRENT DRAFT
// ======================================================
async function deleteCurrentDraft() {
    if (isGuestUser || !currentUserId) return;

    const {
        data: draft,
        error: fetchError
    } = await supabaseClient
        .from("surprise_drafts")
        .select("id, draft_data")
        .eq("user_id", currentUserId)
        .maybeSingle();

    if (fetchError) {
        console.error(
            "Could not retrieve published draft:",
            fetchError
        );

        return;
    }

    if (!draft) return;

    const draftData = draft.draft_data || {};

    const photoPaths = (draftData.cards || [])
        .filter(card => (card.media_type || "image") === "image")
        .map(card => card.media_path || card.image_path)
        .filter(Boolean);

    const mediaPaths = (draftData.cards || [])
        .filter(card => card.media_type === "video")
        .map(card => card.media_path || card.image_path)
        .filter(Boolean);

    if (draftData.background_music_path) {
        mediaPaths.push(draftData.background_music_path);
    }

    if (draftData.voice_note_path) {
        mediaPaths.push(draftData.voice_note_path);
    }

    if (photoPaths.length) {
        const { error } = await supabaseClient.storage
            .from(PHOTO_BUCKET)
            .remove(photoPaths);

        if (error) {
            console.error("Draft photo cleanup error:", error);
        }
    }

    if (mediaPaths.length) {
        const { error } = await supabaseClient.storage
            .from(MEDIA_BUCKET)
            .remove(mediaPaths);

        if (error) {
            console.error("Draft media cleanup error:", error);
        }
    }

    const {
        error: deleteError
    } = await supabaseClient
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
// RECEIVER: FETCH DATA
// ======================================================
async function requestSurpriseData() {
    const {
        data,
        error
    } = await supabaseClient.functions.invoke("get-surprise", {
        body: {
            share_token: currentShareToken
        }
    });

    if (error) throw error;

    if (!data || !data.surprise) {
        throw new Error(
            "Surprise not found or link has expired."
        );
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

        const boomTime =
            new Date(surprise.unlock_at).getTime();

        if (!Number.isFinite(boomTime)) {
            throw new Error("Invalid surprise unlock time.");
        }

        currentSurprise = {
            name: surprise.recipient_name,
            nickname: surprise.nickname || "",
            dob: surprise.recipient_birthday,

            boomTime,

            headline: null,
            midnightSub: null,
            finalWish: null,

            slides: [],

            backgroundMusicTrack:
                surprise.background_music_track || "none",

            backgroundMusicUrl:
                surprise.background_music_url || null,

            voiceNoteUrl:
                surprise.voice_note_url || null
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
// RECEIVER: REVEAL CONTENT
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

        currentSurprise.backgroundMusicTrack =
            surprise.background_music_track || "none";

        currentSurprise.backgroundMusicUrl =
            surprise.background_music_url || null;

        currentSurprise.voiceNoteUrl =
            surprise.voice_note_url || null;

        currentSurprise.slides = slides.map((slide) => ({
            mediaType: slide.media_type || "image",

            mediaUrl:
                slide.media_url ||
                slide.video_url ||
                slide.image_url,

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
// BACKGROUND MUSIC: GENERATED AMBIENT PRESETS
// ======================================================
function stopGeneratedMusic() {
    backgroundAudioNodes.forEach((node) => {
        try {
            node.stop();
        } catch (error) {
            // Node may already have stopped.
        }

        try {
            node.disconnect();
        } catch (error) {
            // Already disconnected.
        }
    });

    backgroundAudioNodes = [];

    if (backgroundAudioContext) {
        backgroundAudioContext.close().catch(() => {});

        backgroundAudioContext = null;
    }
}

async function startGeneratedMusic(trackName) {
    stopGeneratedMusic();

    const presets = {
        "gentle-piano": [
            261.63,
            329.63,
            392.00
        ],

        "dreamy-ambient": [
            220.00,
            261.63,
            329.63
        ],

        "soft-romantic": [
            246.94,
            293.66,
            369.99
        ],

        "celebration": [
            261.63,
            329.63,
            440.00
        ]
    };

    const frequencies = presets[trackName];

    if (!frequencies) return;

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
        showToast(
            "Your browser does not support generated background music.",
            "warning"
        );

        return;
    }

    try {
        backgroundAudioContext = new AudioContextClass();

        if (backgroundAudioContext.state === "suspended") {
            await backgroundAudioContext.resume();
        }

        const masterGain =
            backgroundAudioContext.createGain();

        masterGain.gain.setValueAtTime(
            0,
            backgroundAudioContext.currentTime
        );

        masterGain.gain.linearRampToValueAtTime(
            0.035,
            backgroundAudioContext.currentTime + 2
        );

        masterGain.connect(
            backgroundAudioContext.destination
        );

        backgroundAudioNodes.push(masterGain);

        frequencies.forEach((frequency, index) => {
            const oscillator =
                backgroundAudioContext.createOscillator();

            const gain =
                backgroundAudioContext.createGain();

            oscillator.type = "sine";
            oscillator.frequency.value = frequency;

            gain.gain.value =
                index === 0 ? 0.45 : 0.25;

            oscillator.connect(gain);
            gain.connect(masterGain);

            oscillator.start();

            backgroundAudioNodes.push(oscillator);
            backgroundAudioNodes.push(gain);
        });
    } catch (error) {
        console.error("Generated music error:", error);

        stopGeneratedMusic();
    }
}

async function startReceiverBackgroundMusic() {
    if (receiverMusicStarted || !currentSurprise) return;

    receiverMusicStarted = true;

    const track = currentSurprise.backgroundMusicTrack;

    if (!track || track === "none") return;

    if (track === "custom") {
        const player = $("background-music-player");

        if (!currentSurprise.backgroundMusicUrl) return;

        player.src = currentSurprise.backgroundMusicUrl;
        player.volume = 0.45;

        try {
            await player.play();
        } catch (error) {
            console.warn(
                "Background music autoplay was blocked:",
                error
            );

            showToast(
                "Tap the music player to start the background music.",
                "info",
                5000
            );
        }

        return;
    }

    await startGeneratedMusic(track);
}

// ======================================================
// PAUSE ALL BACKGROUND MUSIC
// ======================================================
function pauseReceiverBackgroundMusic() {
    const player = $("background-music-player");

    if (player) {
        player.pause();
    }

    stopGeneratedMusic();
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

        btn.onclick = async () => {
            // User interaction allows browser audio playback.
            await startReceiverBackgroundMusic();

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

    const imageElement = $("active-slide-img");
    const videoElement = $("active-slide-video");

    // Stop and clear previous video.
    videoElement.pause();

    videoElement.removeAttribute("src");

    videoElement.load();

    if (slide.mediaType === "video") {
        imageElement.classList.add("hidden");

        videoElement.classList.remove("hidden");

        videoElement.src = slide.mediaUrl;

        videoElement.load();
    } else {
        videoElement.classList.add("hidden");

        imageElement.classList.remove("hidden");

        imageElement.src = slide.mediaUrl;
    }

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
        // Stop video before changing slides.
        videoElement.pause();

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
    if (typeof confetti !== "function") return;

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
// FINAL OUTRO AND VOICE NOTE
// ======================================================
async function triggerGiftWrapOutro() {
    clearFallingEmojis();

    // Pause background music before playing the final voice note.
    pauseReceiverBackgroundMusic();

    $("receiver-outro").classList.remove("hidden");

    fireAmbientConfetti();

    const voiceSection = $("final-voice-note-section");

    const voicePlayer = $("final-voice-note-player");

    const playButton = $("play-final-voice-note-btn");

    if (currentSurprise.voiceNoteUrl) {
        voiceSection.classList.remove("hidden");

        voicePlayer.pause();

        voicePlayer.src = currentSurprise.voiceNoteUrl;

        voicePlayer.volume = 1;

        playButton.onclick = async () => {
            try {
                // Ensure background music remains paused.
                pauseReceiverBackgroundMusic();

                await voicePlayer.play();
            } catch (error) {
                console.error(
                    "Voice note playback error:",
                    error
                );

                showToast(
                    "Unable to play the voice note. Please use the audio controls.",
                    "warning"
                );
            }
        };

        // Attempt automatic playback after the final wish.
        try {
            await voicePlayer.play();
        } catch (error) {
            console.warn(
                "Automatic voice-note playback was blocked by the browser:",
                error
            );

            showToast(
                "Your final voice note is ready. Tap Play Voice Note to listen.",
                "info",
                6000
            );
        }
    } else {
        voiceSection.classList.add("hidden");

        voicePlayer.pause();

        voicePlayer.removeAttribute("src");

        voicePlayer.load();
    }
}
