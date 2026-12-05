"use strict";

/* Offline scam rules in the browser: the same logic as heuristics.py, using the
   rule data exported by tools/build_rules_js.py. Exposes window.RukoRules. */
(() => {
  const D = window.RUKO_RULES_DATA;
  const negation = new RegExp(D.negationBefore, "i");
  const rules = D.rules.map((r) => ({ ...r, regex: new RegExp(r.pattern, "gi") }));
  const RANK = { safe: 0, suspicious: 1, scam: 2 };

  const verdictFor = (score) =>
    score >= D.scamThreshold ? "scam" : score >= D.suspiciousThreshold ? "suspicious" : "safe";

  function firstMatch(rule, text) {
    rule.regex.lastIndex = 0;
    let m;
    while ((m = rule.regex.exec(text)) !== null) {
      if (m[0] === "") { rule.regex.lastIndex++; continue; }
      if (rule.negatable && negation.test(text.slice(Math.max(0, m.index - 20), m.index))) continue;
      return m;
    }
    return null;
  }

  function analyze(text) {
    const flags = [];
    const votes = {};
    let score = 0;
    for (const rule of rules) {
      const m = firstMatch(rule, text);
      if (!m) continue;
      score += rule.weight;
      votes[rule.type] = (votes[rule.type] || 0) + rule.weight;
      flags.push({ weight: rule.weight, quote: m[0].trim().slice(0, 120), why: rule.why });
    }
    score = Math.min(score, 99);
    const verdict = verdictFor(score);
    let scamType = "none";
    if (verdict !== "safe" && Object.keys(votes).length) {
      const specific = Object.entries(votes).filter(([k]) => k !== "other_scam");
      const pool = specific.length ? specific : Object.entries(votes);
      scamType = pool.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0];
    }
    return {
      verdict,
      risk_score: score,
      scam_type: scamType,
      headline: D.headlines[verdict],
      red_flags: flags.sort((a, b) => b.weight - a.weight).map(({ quote, why }) => ({ quote, why })),
      do_now: D.doNow[verdict],
      say_this: D.sayThis[verdict],
    };
  }

  /* Keep the AI's explanation, but if the rules are more alarmed the higher risk wins. */
  function merge(ai, offline) {
    if (!ai) return { ...offline, source: "offline" };
    const result = { ...ai, source: "ai", red_flags: [...(ai.red_flags || [])] };
    const ruleVerdict = verdictFor(offline.risk_score);
    if (RANK[ruleVerdict] > RANK[ai.verdict]) {
      Object.assign(result, {
        verdict: ruleVerdict,
        risk_score: offline.risk_score,
        headline: D.headlines[ruleVerdict],
        do_now: D.doNow[ruleVerdict],
        say_this: D.sayThis[ruleVerdict],
      });
      if (!result.scam_type || result.scam_type === "none") result.scam_type = offline.scam_type;
    }
    const seen = result.red_flags.map((f) => f.quote.toLowerCase()).join(" ");
    for (const flag of offline.red_flags) {
      if (!seen.includes(flag.quote.toLowerCase())) result.red_flags.push(flag);
    }
    result.red_flags = result.red_flags.slice(0, 6);
    return result;
  }

  window.RukoRules = { analyze, merge, verdictFor };
})();
