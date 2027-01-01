"""Stage 2, step 1: extract candidate words from the Wiktionary export.

Reads kaikki.org's English JSONL (one dictionary entry per line, ~3.4 GB)
as a stream, so memory stays small, and writes one JSON line per candidate
word with every field we might show, each tied to Wiktionary as its source.

Rules (from the plan):
  * English headwords only: lowercase letters, 4-20 long, no proper nouns,
    abbreviations, misspellings or inflected forms.
  * Offensive words are dropped entirely: Wiktionary's own tags and
    categories, plus the LDNOOBW list.
  * Frequency from wordfreq sets the tier; common words (Zipf >= 3.5) are
    dropped, and words missing from the frequency data are dropped too, so
    every word is attested in real text.
  * Nothing is invented. A missing field is left empty and listed in
    `missing`, which the loader turns into word_issues rows.

Usage: python extract.py EXPORT.jsonl BADWORDS.txt OUT.jsonl
"""
from __future__ import annotations

import json
import re
import sys
from collections import defaultdict

from wordfreq import zipf_frequency

WORD_RE = re.compile(r"^[a-z]{4,20}$")
KEEP_POS = {"noun", "verb", "adj", "adv"}
POS_NAMES = {"noun": "noun", "verb": "verb", "adj": "adjective", "adv": "adverb"}
SKIP_SENSE_TAGS = {
    "form-of", "alt-of", "misspelling", "abbreviation", "acronym", "initialism",
    "nonstandard", "obsolete", "proscribed", "plural", "participle", "past",
    "comparative", "superlative", "third-person", "gerund",
}
OFFENSIVE_TAGS = {"vulgar", "offensive", "derogatory", "slur", "pejorative", "ethnic", "sexual"}
# Senses that don't suit a vocabulary-building word list.
SKIP_REGISTER_TAGS = {"slang", "Internet", "informal", "colloquial", "humorous", "childish", "euphemistic"}
WEAK_GLOSS_RE = re.compile(r"^(synonym of|alternative (form|spelling) of|plural of|obsolete (form|spelling) of|"
                           r"misspelling of|archaic (form|spelling) of|abbreviation of|initialism of)", re.I)
FICTION_CATEGORY_RE = re.compile(r"(star wars|star trek|harry potter|fiction|trademark|brand names)", re.I)
OFFENSIVE_GLOSS_RE = re.compile(r"\((?:[^)]*\b)?(derogatory|offensive|vulgar|slur|pejorative|ethnic slur)\b", re.I)
OFFENSIVE_CATEGORY_RE = re.compile(
    r"(offensive|vulgar|derogatory|slur|pejorative|swear|profan|sexual)", re.I)
COMMON_CUTOFF = 3.5
MAX_EXAMPLE_LEN = 260
MIN_EXAMPLE_LEN = 25


def tier_for(zipf: float) -> str | None:
    if zipf <= 0 or zipf >= COMMON_CUTOFF:
        return None
    if zipf >= 2.8:
        return "educated"
    if zipf >= 2.0:
        return "advanced"
    return "obscure"


def category_names(sense: dict) -> list[str]:
    out = []
    for c in sense.get("categories", []) or []:
        out.append(c.get("name", "") if isinstance(c, dict) else str(c))
    return out


def sense_is_offensive(sense: dict) -> bool:
    tags = set(sense.get("tags", []) or [])
    if tags & OFFENSIVE_TAGS:
        return True
    if any(OFFENSIVE_GLOSS_RE.search(g) for g in (sense.get("raw_glosses") or []) + (sense.get("glosses") or [])):
        return True
    return any(OFFENSIVE_CATEGORY_RE.search(c) for c in category_names(sense))


def example_ok(text: str, word: str, bad: set[str]) -> bool:
    if not (MIN_EXAMPLE_LEN <= len(text) <= MAX_EXAMPLE_LEN):
        return False
    low = text.lower()
    if word[:max(4, len(word) - 3)] not in low:  # must use the word (or a form of it)
        return False
    tokens = set(re.findall(r"[a-z]+", low))
    return not (tokens & bad)


def main(export_path: str, bad_path: str, out_path: str) -> None:
    bad = {w.strip().lower() for w in open(bad_path, encoding="utf-8") if w.strip() and " " not in w.strip()}
    words: dict[str, dict] = {}
    offensive: set[str] = set()
    seen = 0

    with open(export_path, encoding="utf-8") as f:
        for line in f:
            seen += 1
            # Cheap filter before parsing JSON: most lines are not candidates.
            m = re.search(r'"word": "([^"]*)"', line)
            if not m or not WORD_RE.match(m.group(1)):
                continue
            entry = json.loads(line)
            word = entry.get("word", "")
            if entry.get("lang_code") != "en" or entry.get("pos") not in KEEP_POS or not WORD_RE.match(word):
                continue
            if word in bad:
                offensive.add(word)
                continue

            w = words.setdefault(word, {
                "lemma": word, "senses": [], "etymology": None, "ipa": None, "ipa_region": None,
                "respelling": None, "syllables": None, "audio": None, "examples": [],
                "translations": [], "synonyms": set(),
            })
            pos = POS_NAMES[entry["pos"]]
            for sense in entry.get("senses", []) or []:
                if sense_is_offensive(sense):
                    offensive.add(word)
                tags = set(sense.get("tags", []) or [])
                if tags & SKIP_SENSE_TAGS or tags & SKIP_REGISTER_TAGS or sense.get("form_of") or sense.get("alt_of"):
                    continue
                if any(FICTION_CATEGORY_RE.search(c) for c in category_names(sense)):
                    continue
                glosses = sense.get("glosses") or []
                if not glosses or WEAK_GLOSS_RE.match(glosses[-1]):
                    continue
                w["senses"].append({"pos": pos, "definition": glosses[-1], "ref": sense.get("id")})
                for ex in sense.get("examples", []) or []:
                    text = (ex.get("text") or "").strip()
                    if text and example_ok(text, word, bad):
                        w["examples"].append({"text": text, "citation": (ex.get("ref") or "").strip() or None})
                for syn in sense.get("synonyms", []) or []:
                    if WORD_RE.match(syn.get("word", "")):
                        w["synonyms"].add(syn["word"])
                for tr in sense.get("translations", []) or []:
                    if tr.get("word") and tr.get("code"):
                        w["translations"].append({
                            "lang_code": tr["code"], "lang_name": tr.get("lang", tr["code"]),
                            "text": tr["word"], "romanized": tr.get("roman"), "sense": tr.get("sense"),
                        })
            if not w["etymology"] and entry.get("etymology_text"):
                w["etymology"] = entry["etymology_text"].strip()
            for snd in entry.get("sounds", []) or []:
                tags = snd.get("tags", []) or []
                us = "US" in tags or "General-American" in tags
                if snd.get("ipa") and (w["ipa"] is None or (us and w["ipa_region"] != "US")):
                    w["ipa"], w["ipa_region"] = snd["ipa"], ("US" if us else (tags[0] if tags else None))
                if snd.get("enpr") and not w["respelling"]:
                    w["respelling"] = snd["enpr"]
                if (snd.get("ogg_url") or snd.get("mp3_url")) and (w["audio"] is None or us):
                    w["audio"] = {"file": snd.get("audio"), "ogg_url": snd.get("ogg_url"), "mp3_url": snd.get("mp3_url")}
            for h in entry.get("hyphenations", []) or []:
                parts = h.get("parts") if isinstance(h, dict) else None
                if parts and "".join(parts) == word and not w["syllables"]:
                    w["syllables"] = parts

    kept = 0
    with open(out_path, "w", encoding="utf-8") as out:
        for word, w in words.items():
            if word in offensive or not w["senses"]:
                continue
            zipf = zipf_frequency(word, "en")
            tier = tier_for(zipf)
            if tier is None:
                continue
            # de-duplicate examples and translations, keep order
            seen_ex, examples = set(), []
            for e in w["examples"]:
                if e["text"] not in seen_ex:
                    seen_ex.add(e["text"]); examples.append(e)
            seen_tr, translations = set(), []
            for t in w["translations"]:
                key = (t["lang_code"], t["text"])
                if key not in seen_tr and not (set(re.findall(r"[a-z]+", t["text"].lower())) & bad):
                    seen_tr.add(key); translations.append(t)
            missing = [name for name, ok in [
                ("etymology", bool(w["etymology"])), ("ipa", bool(w["ipa"])),
                ("respelling", bool(w["respelling"])), ("syllables", bool(w["syllables"])),
                ("audio", bool(w["audio"])), ("examples", len(examples) >= 3),
                ("translations", bool(translations)),
            ] if not ok]
            record = {
                "lemma": word, "zipf": round(zipf, 2), "tier": tier, "senses": w["senses"][:6],
                "etymology": w["etymology"], "ipa": w["ipa"], "ipa_region": w["ipa_region"],
                "respelling": w["respelling"], "syllables": w["syllables"], "audio": w["audio"],
                "examples": examples[:5], "translations": translations,
                "synonyms": sorted(w["synonyms"]), "missing": missing,
            }
            out.write(json.dumps(record, ensure_ascii=False) + "\n")
            kept += 1
    print(f"lines read: {seen:,}; candidate headwords: {len(words):,}; "
          f"offensive dropped: {len(offensive):,}; kept (rare enough, clean, defined): {kept:,}", file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:4])
