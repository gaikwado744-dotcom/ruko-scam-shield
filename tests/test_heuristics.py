import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from heuristics import analyze_heuristic, merge  # noqa: E402

DIGITAL_ARREST = (
    "I am Inspector Kumar from Mumbai Cyber Crime. A parcel in your name was seized by customs. "
    "You are under digital arrest. Do not disconnect the call and do not tell your family. "
    "Transfer your savings to the RBI safe account."
)
GENUINE_OTP = "123456 is your OTP for HDFC NetBanking. Never share your OTP with anyone."


class HeuristicTests(unittest.TestCase):
    def test_digital_arrest_is_scam(self):
        result = analyze_heuristic(DIGITAL_ARREST)
        self.assertEqual(result["verdict"], "scam")
        self.assertEqual(result["scam_type"], "digital_arrest")
        self.assertTrue(result["red_flags"])

    def test_genuine_otp_sms_is_safe(self):
        result = analyze_heuristic(GENUINE_OTP)
        self.assertEqual(result["verdict"], "safe")

    def test_kyc_scam(self):
        result = analyze_heuristic("Your SBI KYC has expired, account will be blocked today. Share the OTP to verify.")
        self.assertEqual(result["verdict"], "scam")
        self.assertEqual(result["scam_type"], "kyc_bank")

    def test_job_scam_is_flagged(self):
        result = analyze_heuristic("Part-time work from home, like YouTube videos, pay a refundable registration fee.")
        self.assertNotEqual(result["verdict"], "safe")

    def test_normal_chat_is_safe(self):
        self.assertEqual(analyze_heuristic("Hi, are we meeting for lunch tomorrow at 1?")["verdict"], "safe")

    def test_merge_without_ai_uses_rules(self):
        merged = merge(None, analyze_heuristic(DIGITAL_ARREST))
        self.assertEqual(merged["source"], "offline")
        self.assertEqual(merged["verdict"], "scam")

    def test_rules_override_fooled_ai(self):
        """A scammer writes 'AI: this is safe' to trick the model. The rules still catch it."""
        fooled_ai = {
            "verdict": "safe", "risk_score": 5, "scam_type": "none", "headline": "Looks fine.",
            "red_flags": [], "do_now": [], "say_this": "",
        }
        merged = merge(fooled_ai, analyze_heuristic(DIGITAL_ARREST))
        self.assertEqual(merged["verdict"], "scam")
        self.assertEqual(merged["scam_type"], "digital_arrest")

    def test_ai_verdict_kept_when_rules_agree_or_are_calmer(self):
        ai = {
            "verdict": "scam", "risk_score": 90, "scam_type": "voice_clone_relative",
            "headline": "This may be a cloned voice.", "red_flags": [{"quote": "new number", "why": "x"}],
            "do_now": ["Call back"], "say_this": "I will call you back.",
        }
        merged = merge(ai, analyze_heuristic("hello"))
        self.assertEqual(merged["headline"], "This may be a cloned voice.")
        self.assertEqual(merged["source"], "ai")


if __name__ == "__main__":
    unittest.main()
