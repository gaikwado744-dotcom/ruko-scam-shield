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
  safe:
    "123456 is your OTP for login to HDFC Bank NetBanking. Valid for 5 minutes. Never share your OTP with anyone. HDFC Bank will never call you to ask for it.",
};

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

async function analyze(payload) {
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
}

function renderError(container, message) {
  container.replaceChildren(el("p", { className: "error", role: "alert", text: message }));
}

/* ---------- Tabs ---------- */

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
    const text = $("message").value.trim();
    if (!text && !pendingImage) {
      renderError(output, "Paste a message or add a screenshot first.");
      return;
    }
    button.disabled = true;
    button.textContent = "Checking…";
    try {
      const result = await analyze({ mode: "message", text, image: pendingImage });
      renderResult(output, result);
      output.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      renderError(output, err.message);
    } finally {
      button.disabled = false;
      button.textContent = "Check it";
    }
  });

  document.querySelectorAll("[data-sample]").forEach((chip) =>
    chip.addEventListener("click", () => {
      $("message").value = SAMPLES[chip.dataset.sample];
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
  try {
    const health = await (await fetch("/api/health")).json();
    status.textContent = health.ai ? "AI protection on" : "Offline protection";
    status.className = `status ${health.ai ? "on" : "off"}`;
  } catch {
    status.textContent = "Offline";
    status.className = "status off";
  }
}

setupTabs();
setupCheck();
setupCall();
setupContact();
showStatus();
