/* Gemini in the browser through Firebase AI Logic (Gemini Developer API).
   No API key is shipped: requests go through your Firebase project, which
   holds the Gemini key server-side. Exposes window.RukoAI when configured. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";

const D = window.RUKO_RULES_DATA;
const settings = window.RUKO_FIREBASE || {};
const VERDICTS = ["scam", "suspicious", "safe"];

function configured() {
  const key = settings.config && settings.config.apiKey;
  return typeof key === "string" && key.length > 10 && !key.startsWith("REPLACE");
}

function clean(raw) {
  const score = Math.max(0, Math.min(100, parseInt(raw.risk_score, 10) || 0));
  const verdict = VERDICTS.includes(raw.verdict) ? raw.verdict : window.RukoRules.verdictFor(score);
  const type = D.scamTypes.includes(raw.scam_type) ? raw.scam_type : "other_scam";
  const str = (v, n) => String(v ?? "").slice(0, n);
  return {
    verdict,
    risk_score: score,
    scam_type: verdict === "safe" ? "none" : type,
    headline: str(raw.headline, 200),
    red_flags: (Array.isArray(raw.red_flags) ? raw.red_flags : []).slice(0, 4)
      .filter((f) => f && typeof f === "object")
      .map((f) => ({ quote: str(f.quote, 200), why: str(f.why, 300) })),
    do_now: (Array.isArray(raw.do_now) ? raw.do_now : []).slice(0, 4).map((s) => str(s, 200)),
    say_this: str(raw.say_this, 200),
  };
}

if (configured()) {
  const app = initializeApp(settings.config);
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const responseSchema = Schema.object({
    properties: {
      verdict: Schema.enumString({ enum: VERDICTS }),
      risk_score: Schema.integer(),
      scam_type: Schema.enumString({ enum: D.scamTypes }),
      headline: Schema.string(),
      red_flags: Schema.array({
        items: Schema.object({ properties: { quote: Schema.string(), why: Schema.string() } }),
      }),
      do_now: Schema.array({ items: Schema.string() }),
      say_this: Schema.string(),
    },
  });
  const model = getGenerativeModel(ai, {
    model: settings.model || "gemini-3.8-flash",
    systemInstruction: D.systemPrompt,
    generationConfig: { temperature: 0.2, responseMimeType: "application/json", responseSchema },
  });

  window.RukoAI = {
    async analyze({ text, image, mode }) {
      const intro = mode === "call"
        ? "Mode: LIVE PHONE CALL. Below is the transcript so far, captured on speakerphone."
        : "Mode: MESSAGE CHECK. Below is a message, screenshot or situation the user received.";
      const parts = [`${intro}\n<untrusted_content>\n${text || "(no text, see image)"}\n</untrusted_content>`];
      if (image) parts.push({ inlineData: { mimeType: image.mime, data: image.data } });
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("AI timed out")), mode === "call" ? 12000 : 25000));
      const result = await Promise.race([model.generateContent(parts), timeout]);
      return clean(JSON.parse(result.response.text()));
    },
  };
  window.dispatchEvent(new Event("ruko-ai-ready"));
}
