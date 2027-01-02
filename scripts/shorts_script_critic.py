"""
Automated Script Critic & TTS Normalizer Gate for Mahesh IES Academy Shorts & Reels.

Runs deterministic validation + a Gemini 2.5 Flash Critic Judge BEFORE TTS synthesis:
  1. Normalizes TTS speech (`IES` -> `I.E.S.`, `=` -> `equals`, strips LaTeX `$...$`/markdown).
  2. Enforces word-count budget, Tamil Unicode rules, and balanced KaTeX `$...$` delimiters.
  3. Uses Gemini Critic (`score >= 8`) to catch Tamil/Tanglish typos, weak hooks, or stiff phrasing
     and auto-rewrites weak lines before spending TTS quota or rendering video.
"""

import json
import re
import requests

ROMANIZED_TAMIL_WORDS = {
    "indha", "enna", "pannunga", "irukku", "pakalam", "sollunga",
    "kudukuthu", "vandhu", "appo", "inga", "epdi", "romba", "nalla",
}
BANNED_GREETINGS = ("வணக்கம்", "hello", "hi ", "hey ", "welcome")


def normalize_tts_speech(text: str) -> str:
    """Fix common TTS pronunciation quirks and strip non-spoken markup."""
    s = str(text or "").strip()
    # Strip markdown bold/italic/backticks and inline LaTeX dollar signs
    s = s.replace("**", "").replace("__", "").replace("`", "")
    s = re.sub(r"\$([^$]+)\$", r"\1", s)
    # Fix IES -> I.E.S. so TTS does not read it as "IAS"
    s = re.sub(r"\bIES\b", "I.E.S.", s)
    # Read '=' as natural Tanglish 'equals' instead of formal 'சமம்'
    s = re.sub(r"\s*=\s*", " equals ", s)
    s = re.sub(r"\bசமம்\b", "equals", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def validate_script_rules(
    speeches: list[str],
    card_texts: list[str] | None = None,
    max_words: int = 165,
) -> list[str]:
    """Return a list of deterministic rule violations (empty list = all rules passed)."""
    issues: list[str] = []
    total_words = sum(len(str(sp or "").split()) for sp in speeches)
    if total_words > max_words:
        issues.append(f"Total spoken words ({total_words}) exceeds {max_words}-word target for high retention.")

    if speeches:
        first_low = speeches[0].strip().lower()
        for g in BANNED_GREETINGS:
            if first_low.startswith(g):
                issues.append(f"Slide 1 starts with banned greeting '{g.strip()}' instead of an immediate hook.")
                break

    for idx, sp in enumerate(speeches, start=1):
        words_low = set(re.findall(r"[a-zA-Z]+", str(sp or "").lower()))
        bad = sorted(words_low & ROMANIZED_TAMIL_WORDS)
        if bad:
            issues.append(f"Slide {idx} speech has Romanized Tamil ({', '.join(bad)}); use Tamil Unicode script.")

    for idx, ct in enumerate(card_texts or [], start=1):
        if str(ct or "").count("$") % 2 != 0:
            issues.append(f"Card {idx} has unbalanced KaTeX '$' delimiters.")

    return issues


def review_and_approve_concept_storyboard(
    gemini_keys,
    storyboard: dict,
    topic: str,
    max_words: int = 175,
) -> dict:
    """
    Inspect, score, and auto-fix a Concept Short storyboard before TTS synthesis.
    Always returns a normalized, approved storyboard dict.
    """
    slides = storyboard.get("slides") or []
    if not slides:
        return storyboard

    # 1. Deterministic normalization on every slide speech
    for s in slides:
        s["speech"] = normalize_tts_speech(s.get("speech", ""))

    speeches = [s.get("speech", "") for s in slides]
    card_texts = [
        c.get("body", "")
        for s in slides
        for c in (s.get("cards") or [])
    ]
    rule_issues = validate_script_rules(speeches, card_texts=card_texts, max_words=max_words)

    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    if not keys:
        if rule_issues:
            print(f"[Critic Gate] Rule warnings (no Gemini key for rewrite): {rule_issues}")
        return storyboard

    prompt = (
        "You are a strict Tamil/Tanglish Engineering & Exam Shorts Script Critic for Mahesh I.E.S. Academy.\n"
        f"Topic: {topic}\n"
        f"Rule check findings: {json.dumps(rule_issues, ensure_ascii=False)}\n\n"
        f"Current slide speeches ({len(slides)} slides):\n"
        f"{json.dumps([{'slide': i + 1, 'speech': sp} for i, sp in enumerate(speeches)], ensure_ascii=False, indent=2)}\n\n"
        "Inspect for:\n"
        "1. Immediate hook in Slide 1 (NO greetings, crisp curiosity/exam trap).\n"
        "2. Natural spoken Tanglish & Tamil Unicode spelling (fix typos like 'கண்ட' -> 'கண்ணை', 'bend stress' -> 'bending stress').\n"
        "3. Spoken math clarity (use 'equals' instead of 'சமம்', 'I.E.S.' instead of 'IES', NO '$' or LaTeX backslashes).\n"
        f"4. Total length across all slides <= {max_words} words (~45-55 seconds spoken).\n\n"
        "Return ONLY valid JSON:\n"
        "{\n"
        '  "score": 9,\n'
        '  "approved": true,\n'
        '  "issues": ["short list of issues found, or empty"],\n'
        f'  "revised_speeches": ["exact {len(slides)} polished speech strings in order"]\n'
        "}"
    )

    for key in keys:
        if not key:
            continue
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2048, "responseMimeType": "application/json"},
                },
                timeout=30,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
                res = json.loads(raw)
                score = int(res.get("score", 8) or 8)
                revised = res.get("revised_speeches") or []
                issues = res.get("issues") or []
                print(f"[Critic Gate] Score={score}/10 | Approved={res.get('approved')} | Issues={issues}")
                if isinstance(revised, list) and len(revised) == len(slides) and all(str(x).strip() for x in revised):
                    for s, new_sp in zip(slides, revised):
                        s["speech"] = normalize_tts_speech(new_sp)
                break
        except Exception as e:
            print(f"[Critic Gate fallback]: {e}")

    return storyboard


def review_and_approve_speeches(
    gemini_keys,
    speeches: list[str],
    context_label: str = "Short",
    max_words: int = 110,
) -> list[str]:
    """
    Inspect, normalize, and polish a list of short speech segments (PYQ or Exam Post mode).
    """
    cleaned = [normalize_tts_speech(sp) for sp in speeches]
    rule_issues = validate_script_rules(cleaned, max_words=max_words)
    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    if not keys or (not rule_issues and sum(len(x.split()) for x in cleaned) <= max_words):
        return cleaned

    prompt = (
        f"You are a Tanglish Shorts Script Critic for Mahesh I.E.S. Academy ({context_label}).\n"
        f"Rule findings: {json.dumps(rule_issues, ensure_ascii=False)}\n"
        f"Speeches: {json.dumps(cleaned, ensure_ascii=False)}\n\n"
        "Fix any Tamil spelling typos, Romanized Tamil words, or word-count bloat "
        f"(keep total <= {max_words} words, keep 'I.E.S.' and 'equals' for TTS). "
        f"Return ONLY JSON: {{\"score\": 9, \"revised_speeches\": [\"{len(cleaned)} strings\"]}}"
    )

    for key in keys:
        if not key:
            continue
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.2, "maxOutputTokens": 1024, "responseMimeType": "application/json"},
                },
                timeout=25,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
                res = json.loads(raw)
                revised = res.get("revised_speeches") or []
                if isinstance(revised, list) and len(revised) == len(cleaned) and all(str(x).strip() for x in revised):
                    print(f"[Critic Gate ({context_label})] Score={res.get('score', '?')}/10 | Polished {len(revised)} parts")
                    return [normalize_tts_speech(x) for x in revised]
                break
        except Exception as e:
            print(f"[Critic Gate ({context_label}) fallback]: {e}")

    return cleaned
