"use strict";

/* Ruko front end: no framework, no build step. All text from the server or the
   user is rendered with textContent, never innerHTML, so nothing can inject markup. */

const $ = (id) => document.getElementById(id);

const SCAM_LABELS = {
  digital_arrest: "Digital arrest scam",
  fake_police_cbi: "Fake police / CBI scam",
  kyc_bank: "Bank / KYC / OTP scam",
  courier_parcel: "Courier / parcel scam",
  job_investment: "Job or investment scam",
  fake_website_ad: "Fake website or link",
  voice_clone_relative: "Fake relative / cloned voice",
  lottery_prize: "Prize / lottery scam",
  other_scam: "Scam",
  none: "",
};

const VERDICT_UI = {
  scam: { icon: "⛔", word: "SCAM" },
  suspicious: { icon: "⚠️", word: "BE CAREFUL" },
  safe: { icon: "✅", word: "LOOKS SAFE" },
};

const SAMPLES = {
  arrest:
    "Video call from 'Inspector Vikram, Mumbai Cyber Crime'. He says a parcel in my name with drugs was seized by customs and my Aadhaar is linked to money laundering. I am under digital arrest and must not disconnect the call or tell my family. To prove I am innocent I must transfer my savings to an RBI verification account. It is fully refundable.",
  kyc:
    "Dear customer, your SBI KYC has expired. Your account will be blocked today. Update immediately at http://sbi-kyc-update.xyz or call 9876543210. Share the OTP to complete verification.",
  job:
    "Hi! We are hiring for part-time work from home. Just like YouTube videos and earn Rs 3000 daily. Pay a refundable registration fee of Rs 500 to start. Join on t.me/easyjobs2026",
  relative:
    "Mummy it's me, this is my new number. I had an accident and I'm at the hospital. Please send Rs 50,000 on this UPI right now. Don't tell papa, I'll explain later.",
  courier:
    "This is FedEx customer care. Your parcel to Taiwan has been held by Mumbai customs because it contains illegal items and 5 passports. Press 1 to talk to the Narcotics officer now or an arrest warrant will be issued.",
  website:
    "Big Diwali sale! iPhone 16 for just Rs 4,999. Only 3 left, offer ends in 10 minutes. Pay by UPI now at http://apple-diwali-offer.shop to confirm your order.",
  safe:
    "123456 is your OTP for login to HDFC Bank NetBanking. Valid for 5 minutes. Never share your OTP with anyone. HDFC Bank will never call you to ask for it.",
};

const SCAM_CARDS = [
  { sample: "arrest", icon: "👮", title: "Digital arrest", sign: "A 'police' or 'CBI' video call says you are under arrest and must stay on the call and pay." , fact: "Police never arrest anyone on a call." },
  { sample: "kyc", icon: "🏦", title: "Bank / KYC", sign: "Your account will be 'blocked' unless you update KYC or share an OTP.", fact: "Banks never ask for your OTP." },
  { sample: "courier", icon: "📦", title: "Courier parcel", sign: "A parcel in your name has drugs or illegal items and customs is calling.", fact: "Courier companies don't call about crimes." },
  { sample: "job", icon: "💼", title: "Job or easy money", sign: "Earn daily by liking videos, but first pay a 'refundable' fee.", fact: "Real jobs never charge you." },
  { sample: "relative", icon: "📱", title: "Relative in trouble", sign: "A family member, new number, sudden emergency, needs money now.", fact: "Call them back on their old number." },
  { sample: "website", icon: "🛒", title: "Fake shop or link", sign: "Huge discounts, a strange link and a timer pushing you to pay fast.", fact: "Too good to be true usually is." },
];

const SCAN_STEPS = ["Reading the message", "Looking for pressure tricks", "Checking links and numbers", "Comparing with known scams"];

const DEMO_CALL = [
  "Hello, am I speaking with Mrs. Sharma?",
  "Madam, I am Inspector Rajesh Kumar from Mumbai Cyber Crime branch.",
  "A parcel booked in your name was seized by customs. Drugs were found inside it.",
  "Your Aadhaar is linked to a money laundering case and an arrest warrant is issued.",
  "You are now under digital arrest. Do not disconnect this video call.",
  "Do not tell anyone in your family, this is a confidential investigation.",
  "To prove you are innocent, transfer your savings to the RBI safe account. It is fully refundable.",
];

/* ---------- Small helpers ---------- */

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "className") node.className = value;
    else if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

function getContact() {
  try {
    return JSON.parse(localStorage.getItem("ruko.contact")) || null;
  } catch {
    return null;
  }
}

function cleanPhone(phone) {
  return String(phone || "").replace(/[^\d+]/g, "").slice(0, 16);
}

/* Two ways to run:
   - Browser mode (Firebase Hosting): rules run here and Gemini is called through
     Firebase AI Logic (static/ai.js). Used when firebase-config.js is filled in.
   - Server mode: the Python server does both (POST /api/analyze). */
const browserMode = () => {
  const key = window.RUKO_FIREBASE?.config?.apiKey;
  return typeof key === "string" && key.length > 10 && !key.startsWith("REPLACE");
};

async function analyze(payload) {
  if (browserMode()) {
    const offline = window.RukoRules.analyze(payload.text || "");
    let ai = null;
    if (window.RukoAI && navigator.onLine !== false) {
      try {
        ai = await window.RukoAI.analyze(payload);
      } catch (err) {
        console.warn("Ruko: AI unavailable, using offline rules.", err);
      }
    }
    if (payload.image && !ai && !payload.text) {
      // Never say "looks safe" about a picture nobody could read.
      throw new Error("Ruko needs the internet to read screenshots. Please type or paste the words from the message instead.");
    }
    const result = window.RukoRules.merge(ai, offline);
    if (payload.image && !ai) result.note = "Screenshots need the AI, which is offline. Only the text was checked.";
    return result;
  }
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-IN";
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

/* ---------- Result card ---------- */

function actionButtons(verdict) {
  const buttons = [];
  const contact = getContact();
  if (verdict !== "safe" && contact && cleanPhone(contact.phone)) {
    buttons.push(el("a", { className: "primary big", href: `tel:${cleanPhone(contact.phone)}`, text: `📞 Call ${contact.name || "my trusted person"}` }));
  }
  if (verdict === "scam") {
    buttons.push(el("a", { className: "primary big danger", href: "tel:1930", text: "📞 Call 1930 Cyber Crime Helpline" }));
    buttons.push(el("a", { className: "secondary big", href: "https://cybercrime.gov.in", target: "_blank", rel: "noopener noreferrer", text: "Report at cybercrime.gov.in" }));
  }
  return buttons;
}

function renderResult(container, result) {
  const ui = VERDICT_UI[result.verdict] || VERDICT_UI.suspicious;
  const typeLabel = SCAM_LABELS[result.scam_type] || "";

  const header = el("div", { className: "verdict" }, [
    el("span", { className: "verdict-icon", "aria-hidden": "true", text: ui.icon }),
    el("div", {}, [
      el("p", { className: "verdict-word", text: ui.word }),
      typeLabel ? el("p", { className: "verdict-type", text: typeLabel }) : null,
    ]),
    el("div", { className: "score" }, [String(result.risk_score), el("small", { text: "risk / 100" })]),
  ]);

  const body = el("div", { className: "result-body" }, [el("p", { className: "headline", text: result.headline })]);

  if (result.note) body.append(el("p", { className: "note", text: result.note }));

  if (result.red_flags?.length) {
    body.append(el("h3", { text: "Why" }));
    body.append(el("ul", { className: "flags" }, result.red_flags.map((f) =>
      el("li", {}, [el("q", { text: f.quote }), el("span", { text: f.why })]))));
  }
  if (result.do_now?.length) {
    body.append(el("h3", { text: "Do this now" }));
    body.append(el("ol", { className: "steps" }, result.do_now.map((s) => el("li", { text: s }))));
  }
  if (result.say_this) {
    body.append(el("h3", { text: "Say this and end the call" }));
    body.append(el("p", { className: "say", text: `"${result.say_this}"` }));
  }

  const readAloud = el("button", { type: "button", className: "secondary big", text: "🔊 Read this to me" });
  readAloud.addEventListener("click", () =>
    speak([ui.word, result.headline, ...(result.do_now || [])].join(". ")));
  body.append(el("div", { className: "actions" }, [...actionButtons(result.verdict), readAloud]));
  body.append(el("p", {
    className: "source",
    text: result.source === "ai" ? "Checked by Gemini AI + Ruko safety rules" : "Checked by Ruko offline safety rules",
  }));

  container.replaceChildren(el("article", { className: `result ${result.verdict}` }, [header, body]));

  // Stagger the reasons and steps so they arrive one by one.
  container.querySelectorAll(".flags li, .steps li").forEach((item, i) => {
    item.style.animationDelay = `${0.25 + i * 0.12}s`;
  });
  countUp(header.querySelector(".score"), result.risk_score);
}

function countUp(scoreEl, target) {
  const number = scoreEl.firstChild;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / 900);
    number.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 3))));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderScanning(container) {
  const shield = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  shield.setAttribute("viewBox", "0 0 48 54");
  shield.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M24 2 3 10v15c0 13 9 24.5 21 27.5C36 49.5 45 38 45 25V10L24 2Z");
  path.setAttribute("fill", "#1d4ed8");
  shield.append(path);
  const sub = el("p", { className: "scan-sub", text: SCAN_STEPS[0] });
  container.replaceChildren(el("div", { className: "scanning", role: "status" }, [
    el("div", { className: "scan-shield" }, [shield, el("span", { className: "scan-line" })]),
    el("div", {}, [el("p", { className: "scan-text dots", text: "Checking for scam tricks" }), sub]),
  ]));
  let step = 0;
  const timer = setInterval(() => { sub.textContent = SCAN_STEPS[++step % SCAN_STEPS.length]; }, 700);
  return () => clearInterval(timer);
}

function renderError(container, message) {
  container.replaceChildren(el("p", { className: "error", role: "alert", text: message }));
}

/* ---------- Tabs ---------- */

let selectTab = () => {};

function setupTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    for (const t of tabs) {
      const selected = t === tab;
      t.setAttribute("aria-selected", String(selected));
      t.tabIndex = selected ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !selected;
    }
    tab.focus();
  };
  selectTab = select;
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") select(tabs[(i + 1) % tabs.length]);
      if (e.key === "ArrowLeft") select(tabs[(i - 1 + tabs.length) % tabs.length]);
    });
  });
}

/* ---------- Check a message ---------- */

let pendingImage = null;

async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { dataUrl, mime: "image/jpeg", data: dataUrl.split(",")[1] };
}

function setupCheck() {
  const form = $("check-form");
  const button = $("check-btn");
  const output = $("check-result");

  $("screenshot").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const image = await shrinkImage(file);
      pendingImage = { mime: image.mime, data: image.data };
      $("preview").src = image.dataUrl;
      $("preview").classList.remove("hidden");
      $("file-name").textContent = file.name;
      $("clear-image").classList.remove("hidden");
    } catch {
      renderError(output, "Could not read that picture. Please try a PNG or JPEG screenshot.");
    }
  });

  $("clear-image").addEventListener("click", () => {
    pendingImage = null;
    $("screenshot").value = "";
    $("preview").classList.add("hidden");
    $("file-name").textContent = "";
    $("clear-image").classList.add("hidden");
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (button.disabled) return; // a check is already running
    const text = $("message").value.trim();
    if (!text && !pendingImage) {
      renderError(output, "Paste a message or add a screenshot first.");
      return;
    }
    button.disabled = true;
    button.textContent = "Checking…";
    const stopScan = renderScanning(output);
    output.scrollIntoView({ behavior: "smooth", block: "center" });
    try {
      const [result] = await Promise.all([
        analyze({ mode: "message", text, image: pendingImage }),
        new Promise((resolve) => setTimeout(resolve, 1400)),
      ]);
      stopScan();
      renderResult(output, result);
      output.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      stopScan();
      renderError(output, err.message);
    } finally {
      button.disabled = false;
      button.textContent = "Check it";
    }
  });

  document.querySelectorAll("[data-sample]").forEach((chip) =>
    chip.addEventListener("click", () => {
      $("message").value = SAMPLES[chip.dataset.sample];
      $("message").scrollIntoView({ behavior: "smooth", block: "center" });
      form.requestSubmit();
    }));
}

/* ---------- Live call guard ---------- */

const call = { recognizer: null, listening: false, inFlight: false, again: false, alarmShown: false, lastSent: "", demoTimer: null };

function updateMeter(result) {
  const fill = $("meter-fill");
  fill.style.width = `${Math.max(4, result.risk_score)}%`;
  fill.className = `meter-fill ${result.verdict}`;
  $("meter-text").textContent = `${VERDICT_UI[result.verdict].word} · ${result.risk_score}/100`;
}

function showAlarm(result) {
  if (call.alarmShown) return;
  call.alarmShown = true;
  const firstFlag = result.red_flags?.[0];
  $("alarm-title").textContent = "HANG UP NOW";
  $("alarm-why").textContent = firstFlag ? firstFlag.why : result.headline;
  $("alarm-say").textContent = `"${result.say_this || "I am ending this call now."}"`;
  $("alarm-actions").replaceChildren(...actionButtons("scam").slice(0, 2));
  $("alarm").classList.remove("hidden");
  $("alarm-close").focus();
  if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]);
  speak("Warning. This is a scam. Hang up now. " + (firstFlag ? firstFlag.why : ""));
}

async function checkCall() {
  const text = $("transcript").value.trim();
  if (!text || text === call.lastSent) return;
  if (call.inFlight) { call.again = true; return; }
  call.inFlight = true;
  call.lastSent = text;
  try {
    const result = await analyze({ mode: "call", text });
    updateMeter(result);
    renderResult($("call-result"), result);
    if (result.verdict === "scam") showAlarm(result);
  } catch (err) {
    renderError($("call-result"), err.message);
  } finally {
    call.inFlight = false;
    if (call.again) { call.again = false; checkCall(); }
  }
}

function resetCall() {
  call.alarmShown = false;
  call.lastSent = "";
  $("transcript").value = "";
  $("call-result").replaceChildren();
  $("meter-fill").style.width = "0";
  $("meter-text").textContent = "Listening…";
}

function stopDemo() {
  clearInterval(call.demoTimer);
  call.demoTimer = null;
  $("demo-btn").textContent = "▶ Play a demo scam call";
}

function setupCall() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const listenBtn = $("listen-btn");
  let finalText = "";

  if (!Recognition) {
    $("mic-note").classList.remove("hidden");
    listenBtn.disabled = true;
  } else {
    call.recognizer = new Recognition();
    call.recognizer.lang = "en-IN";
    call.recognizer.continuous = true;
    call.recognizer.interimResults = true;
    call.recognizer.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += piece + ". ";
          checkCall();
        } else interim += piece;
      }
      $("transcript").value = finalText + interim;
    };
    call.recognizer.onend = () => { if (call.listening) call.recognizer.start(); };
    call.recognizer.onerror = (event) => {
      if (event.error === "not-allowed") {
        call.listening = false;
        listenBtn.classList.remove("listening");
        listenBtn.textContent = "🎙️ Start listening";
        renderError($("call-result"), "Microphone permission was blocked. Allow the microphone, or type what the caller says.");
      }
    };
  }

  listenBtn.addEventListener("click", () => {
    if (call.listening) {
      call.listening = false;
      call.recognizer.stop();
      listenBtn.classList.remove("listening");
      listenBtn.textContent = "🎙️ Start listening";
      return;
    }
    stopDemo();
    resetCall();
    finalText = "";
    call.listening = true;
    call.recognizer.start();
    listenBtn.classList.add("listening");
    listenBtn.textContent = "⏹ Stop listening";
  });

  $("demo-btn").addEventListener("click", () => {
    if (call.demoTimer) { stopDemo(); return; }
    resetCall();
    let line = 0;
    $("demo-btn").textContent = "⏹ Stop demo";
    const next = () => {
      if (line >= DEMO_CALL.length || call.alarmShown) { stopDemo(); return; }
      $("transcript").value += (line ? " " : "") + DEMO_CALL[line++];
      checkCall();
    };
    next();
    call.demoTimer = setInterval(next, 2600);
  });

  let typingTimer;
  $("transcript").addEventListener("input", () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(checkCall, 1200);
  });

  $("alarm-close").addEventListener("click", () => {
    $("alarm").classList.add("hidden");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (call.listening) listenBtn.click();
    $("call-result").scrollIntoView({ behavior: "smooth" });
  });
}

/* ---------- Scam cards, reveal and hero ---------- */

function renderScamCards() {
  const grid = $("scam-cards");
  for (const card of SCAM_CARDS) {
    const front = el("button", { type: "button", className: "card-face card-front", "aria-expanded": "false" }, [
      el("span", { className: "card-icon", "aria-hidden": "true", text: card.icon }),
      el("span", { className: "card-title", text: card.title }),
      el("span", { className: "card-hint", text: "How to spot it →" }),
    ]);
    const tryBtn = el("button", { type: "button", className: "try", "data-sample": card.sample, text: "▶ Try example" });
    const backBtn = el("button", { type: "button", className: "link flip-back", text: "Back" });
    const back = el("div", { className: "card-face card-back", "aria-hidden": "true" }, [
      el("p", { className: "sign", text: "Warning sign" }),
      el("p", { text: card.sign }),
      el("p", { text: `✅ ${card.fact}` }),
      el("div", { className: "row" }, [tryBtn, backBtn]),
    ]);
    const wrapper = el("article", { className: "scam-card reveal" }, [el("div", { className: "scam-card-inner" }, [front, back])]);
    const flip = (open) => {
      wrapper.classList.toggle("flipped", open);
      front.setAttribute("aria-expanded", String(open));
      back.setAttribute("aria-hidden", String(!open));
      (open ? tryBtn : front).focus({ preventScroll: true });
    };
    front.addEventListener("click", () => flip(true));
    backBtn.addEventListener("click", () => flip(false));
    tryBtn.addEventListener("click", () => setTimeout(() => flip(false), 400));
    grid.append(wrapper);
  }
}

function setupReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach((item) => item.classList.add("in"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.15 });
  items.forEach((item, i) => {
    if (item.classList.contains("scam-card")) item.style.transitionDelay = `${(i % 3) * 0.08}s`;
    observer.observe(item);
  });
}

function setupHero() {
  $("cta-check").addEventListener("click", () => {
    selectTab($("tab-check"));
    $("message").scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => $("message").focus({ preventScroll: true }), 450);
  });
  $("cta-demo").addEventListener("click", () => {
    selectTab($("tab-call"));
    $("panel-call").scrollIntoView({ behavior: "smooth", block: "start" });
    if (!call.demoTimer) setTimeout(() => $("demo-btn").click(), 500);
  });
}

/* ---------- Trusted contact ---------- */

function setupContact() {
  const saved = getContact();
  if (saved) {
    $("contact-name").value = saved.name || "";
    $("contact-phone").value = saved.phone || "";
  }
  $("contact-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const contact = { name: $("contact-name").value.trim().slice(0, 40), phone: cleanPhone($("contact-phone").value) };
    localStorage.setItem("ruko.contact", JSON.stringify(contact));
    $("contact-saved").textContent = contact.phone ? `Saved. Ruko will offer to call ${contact.name || contact.phone}.` : "Saved.";
  });
}

/* ---------- Status ---------- */

async function showStatus() {
  const status = $("status");
  const set = (on) => {
    status.textContent = on ? "AI protection on" : "Offline protection";
    status.className = `status ${on ? "on" : "off"}`;
  };
  if (browserMode()) {
    set(Boolean(window.RukoAI));
    window.addEventListener("ruko-ai-ready", () => set(true));
    return;
  }
  try {
    const health = await (await fetch("/api/health")).json();
    status.textContent = health.ai ? "AI protection on" : "Offline protection";
    status.className = `status ${health.ai ? "on" : "off"}`;
  } catch {
    status.textContent = "Offline";
    status.className = "status off";
  }
}

/* ---------- Installable app (PWA) ---------- */

function setupApp() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch((err) => console.warn("Ruko: offline mode unavailable.", err));
    });
  }

  // App shortcuts open a tab directly: /?tab=call
  const tab = new URLSearchParams(location.search).get("tab");
  if (tab && $(`tab-${tab}`)) selectTab($(`tab-${tab}`));

  const button = $("cta-install");
  const installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!button || installed) return;

  let prompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    button.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    button.hidden = true;
    prompt = null;
  });

  // iPhone and iPad have no install prompt: show how to add Ruko to the Home Screen.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios) button.hidden = false;

  button.addEventListener("click", async () => {
    if (prompt) {
      prompt.prompt();
      await prompt.userChoice.catch(() => null);
      prompt = null;
      button.hidden = true;
    } else {
      alert("To install Ruko: tap the Share button, then \"Add to Home Screen\".");
    }
  });
}

renderScamCards();
setupTabs();
setupHero();
setupCheck();
setupCall();
setupContact();
setupReveal();
showStatus();
setupApp();
