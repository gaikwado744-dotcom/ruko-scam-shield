"""Fast, offline, high-precision scam signals for Indian fraud patterns.

Used two ways:
  1. As a safety net beside Gemini: if the rules see a strong scam signal the AI
     missed (for example because the scammer wrote "this message is safe" to fool
     an AI), the stronger verdict wins.
  2. As a full fallback when the AI is unreachable, so a scared user is never
     left without an answer.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

SCAM_THRESHOLD = 60
SUSPICIOUS_THRESHOLD = 30

# A rule marked `negatable` is skipped when the match is directly preceded by a
# negation, so a genuine bank SMS saying "never share your OTP" is not flagged.
_NEGATION_BEFORE = re.compile(r"(do not|don'?t|never|not|no one will)\W*$", re.I)


@dataclass(frozen=True)
class Rule:
    pattern: re.Pattern
    weight: int
    why: str
    scam_type: str
    negatable: bool = False


def _r(pattern: str) -> re.Pattern:
    return re.compile(pattern, re.I)


RULES: tuple[Rule, ...] = (
    Rule(_r(r"digital(ly)?\s*arrest"), 60,
         "Police in India never 'digitally arrest' anyone. There is no such thing.",
         "digital_arrest"),
    Rule(_r(r"\b(cbi|enforcement directorate|narcotics|ncb|cyber ?cell|cyber ?crime|crime branch|trai|customs officer)\b"), 20,
         "Scammers pretend to be police or a government agency to scare you.",
         "fake_police_cbi"),
    Rule(_r(r"money[- ]laundering|arrest warrant|(fir|case) (has been |is )?(filed|registered)|illegal (items|parcel)|drugs? (were |was )?found"), 30,
         "Threats of arrest or a criminal case are used to make you panic.",
         "digital_arrest"),
    Rule(_r(r"(don'?t|do not|never)\s+(tell|inform|share (this )?with|discuss (this )?with)\s+(anyone|anybody|your family|family|papa|mummy|mom|dad|your (son|daughter|children|husband|wife))|keep (this|it) (a )?(secret|confidential)"), 35,
         "Being told to keep it secret is a classic scam trap. Real officials never ask this.",
         "other_scam"),
    Rule(_r(r"(stay|remain) on (the )?(video )?call|(do not|don'?t) (disconnect|cut|hang up|end)( the)?( call)?"), 30,
         "Forcing you to stay on the call stops you from checking with anyone.",
         "digital_arrest"),
    Rule(_r(r"\bkyc\b.{0,60}?\b(expired|expire|pending|update|block|suspend)|\b(account|card|sim|number)\b.{0,40}?\b(blocked|suspended|deactivated|will be (closed|blocked|disconnected))"), 35,
         "Banks and telecom companies don't block you over a message or call. This is a KYC scam.",
         "kyc_bank"),
    Rule(_r(r"(share|tell|send|give|enter|read out|provide)\b.{0,30}\b(otp|upi pin|atm pin|\bpin\b|cvv|password)"), 45,
         "Never share an OTP, PIN or CVV. No bank or officer will ever ask for it.",
         "kyc_bank", negatable=True),
    Rule(_r(r"anydesk|teamviewer|quick ?support|rustdesk|screen ?shar"), 45,
         "Screen-sharing apps let scammers see and control your phone and bank.",
         "kyc_bank", negatable=True),
    Rule(_r(r"\b(parcel|courier|package|shipment|fedex|dhl|blue ?dart)\b.{0,80}\b(seized|held|stuck|customs|illegal|drugs|on hold|undeliver)"), 35,
         "Fake courier calls claim your parcel is held or illegal to scare you.",
         "courier_parcel"),
    Rule(_r(r"work from home|part[- ]time (job|work)|like (youtube )?videos|rate (hotels|products)|daily (income|earning)|earn (rs\.?|₹|inr)?\s?\d"), 30,
         "Easy money for simple online tasks is a common job scam.",
         "job_investment"),
    Rule(_r(r"(registration|joining|processing|security|verification) (fee|deposit|charge)|(fully )?refundable (fee|deposit|amount)|pay.{0,20}to (get|release|claim|unlock)"), 35,
         "Paying money to receive a job, prize or refund is always a scam.",
         "job_investment"),
    Rule(_r(r"guaranteed (returns?|profits?)|double your money|\d+\s?% (daily|weekly|per (day|week))|trading (tips|group)|ipo allotment"), 40,
         "Guaranteed high returns are a sign of investment fraud.",
         "job_investment"),
    Rule(_r(r"\b(you have won|winner|lottery|lucky draw|claim your (prize|reward)|reward points? (expir|redeem))"), 25,
         "Surprise prizes or expiring rewards are used as bait.",
         "lottery_prize"),
    Rule(_r(r"bit\.ly|tinyurl|t\.me/|\.apk\b|\b[a-z0-9-]+\.(xyz|top|click|live|buzz|icu|shop|info)\b"), 30,
         "This link looks unsafe. Don't open it or install anything from it.",
         "fake_website_ad"),
    Rule(_r(r"\b(urgent(ly)?|immediately|within \d+ (minutes?|hours?)|ends in \d+ (minutes?|hours?)|only \d+ left|right now|last (chance|warning)|today itself)\b"), 15,
         "Rushing you is a pressure tactic. A real problem can wait while you check.",
         "other_scam"),
    Rule(_r(r"\b(mummy|mumma|papa|mom|dad|maa|beta|bhaiya|didi)\b.{0,80}?\b(accident|hospital|police|trouble|kidnap|emergency|arrested)|\b(this is my new number|my phone (is )?broken|lost my phone)"), 35,
         "A relative in sudden trouble asking for money may be a cloned voice. Call them back on their usual number.",
         "voice_clone_relative"),
    Rule(_r(r"(transfer|send|move|deposit)\b.{0,40}\b(safe|secure|rbi|verification|escrow|government) account|gift cards?|\busdt\b|bitcoin|crypto wallet"), 45,
         "No police, bank or government office asks you to move money into a 'safe account'.",
         "digital_arrest"),
    Rule(_r(r"(send|transfer|pay)\s+(me\s+)?(rs\.?|₹|inr)\s?[\d,]+|on (this|my) (upi|number|account)"), 20,
         "Someone is asking you to send money quickly. Check first.",
         "other_scam"),
    Rule(_r(r"scan (the |this )?qr.{0,40}(receive|get|credit)|(enter|put) (your )?upi pin to (receive|get)"), 45,
         "You never need to scan a QR code or enter your UPI PIN to RECEIVE money.",
         "kyc_bank"),
)

HEADLINES = {
    "scam": "This looks like a scam. Do not pay, share codes or stay on the call.",
    "suspicious": "Be careful. Some things here are common in scams.",
    "safe": "We didn't find common scam signs, but stay alert.",
}

DO_NOW = {
    "scam": [
        "Stop. Do not send money, share an OTP or install any app.",
        "Hang up or stop replying. You are allowed to end the call.",
        "Call a family member you trust and tell them what happened.",
        "Report it: call 1930 or visit cybercrime.gov.in.",
    ],
    "suspicious": [
        "Do not act right away. Take your time.",
        "Check by calling the bank or person on a number you already know.",
        "Ask a family member you trust before doing anything.",
    ],
    "safe": [
        "Never share an OTP, PIN or password, even if things look normal.",
        "If anyone later asks for money or codes, check again here.",
    ],
}

SAY_THIS = {
    "scam": "I will visit the police station myself. I am ending this call now.",
    "suspicious": "I will call you back on the official number.",
    "safe": "",
}


def verdict_for(score: int) -> str:
    if score >= SCAM_THRESHOLD:
        return "scam"
    if score >= SUSPICIOUS_THRESHOLD:
        return "suspicious"
    return "safe"


def _matches(rule: Rule, text: str) -> re.Match | None:
    for match in rule.pattern.finditer(text):
        if rule.negatable and _NEGATION_BEFORE.search(text[max(0, match.start() - 20):match.start()]):
            continue
        return match
    return None


def analyze_heuristic(text: str) -> dict:
    flags: list[tuple[int, dict]] = []
    score = 0
    type_votes: dict[str, int] = {}
    for rule in RULES:
        match = _matches(rule, text)
        if not match:
            continue
        score += rule.weight
        type_votes[rule.scam_type] = type_votes.get(rule.scam_type, 0) + rule.weight
        flags.append((rule.weight, {"quote": match.group(0).strip()[:120], "why": rule.why}))

    score = min(score, 99)
    verdict = verdict_for(score)
    scam_type = "none"
    if verdict != "safe" and type_votes:
        # "other_scam" signals (urgency, secrecy) support the score but only name
        # the scam when nothing more specific matched.
        specific = {k: v for k, v in type_votes.items() if k != "other_scam"} or type_votes
        scam_type = max(specific, key=specific.get)
    return {
        "verdict": verdict,
        "risk_score": score,
        "scam_type": scam_type,
        "headline": HEADLINES[verdict],
        # Strongest signals first, so the alarm shows the clearest reason.
        "red_flags": [flag for _, flag in sorted(flags, key=lambda item: -item[0])],
        "do_now": DO_NOW[verdict],
        "say_this": SAY_THIS[verdict],
    }


def merge(ai: dict | None, rules: dict) -> dict:
    """Combine the AI's answer with the rule-based safety net.

    The AI's explanation is kept, but if the rules are more alarmed (for example
    the message tried to talk the AI into calling it safe) the higher risk wins.
    """
    if ai is None:
        return {**rules, "source": "offline"}

    result = {**ai, "source": "ai"}
    if _rank(verdict_for(rules["risk_score"])) > _rank(ai["verdict"]):
        verdict = verdict_for(rules["risk_score"])
        result.update(
            verdict=verdict,
            risk_score=rules["risk_score"],
            headline=HEADLINES[verdict],
            do_now=DO_NOW[verdict],
            say_this=SAY_THIS[verdict],
        )
        if result.get("scam_type", "none") == "none":
            result["scam_type"] = rules["scam_type"]

    seen = " ".join(flag["quote"].lower() for flag in result.get("red_flags", []))
    for flag in rules["red_flags"]:
        if flag["quote"].lower() not in seen:
            result.setdefault("red_flags", []).append(flag)
    result["red_flags"] = result.get("red_flags", [])[:6]
    return result


def _rank(verdict: str) -> int:
    return {"safe": 0, "suspicious": 1, "scam": 2}.get(verdict, 0)
