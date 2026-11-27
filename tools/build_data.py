"""Build the website's data files from the HEARD repository.

    python tools/build_data.py            # reads ../HEARD and ../content_style_figures

Writes data/*.json, data/instances/<id>.json (one per content instance, loaded on demand) and
audio/<id>/<system>.mp3 for the delivery listening examples. Only releasable material is used:
AnnoMI transcript text (public domain), model outputs, judge verdicts and summary statistics. No
source audio (client turns, human therapist recordings) is copied.
"""
import collections
import csv
import json
import os
import statistics as st
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
PROJ = os.path.dirname(SITE)
REPO = os.path.join(PROJ, "HEARD")
STYLE = os.path.join(PROJ, "content_style_figures")
POLARIS = os.path.join(REPO, "new_systems", "polaris6")          # Polaris 6 text model (content track)
AGG = os.path.join(PROJ, "aggregate_rank", "out")                # final fits: 10 content systems, 12 delivery
DEL_RUN = os.path.join(REPO, "judges/delivery_track/runs/delivery_compare_b888a9f4_full_gemini-3.1-pro-preview/comparisons")
DATA = os.path.join(SITE, "data")
AUDIO = os.path.join(SITE, "audio")
sys.path.insert(0, STYLE)
import style_metrics as SM  # noqa: E402

# add Polaris 6 to the style metrics exactly as new_systems/polaris6/style.py does
SM.ORDER = SM.ORDER + ["polaris6"]
SM.GROUP["polaris6"], SM.LABEL["polaris6"] = "Text LLM", "Polaris 6"
_shipped_load = SM.load
SM.load = lambda root, s: ({f[:-4]: open(os.path.join(POLARIS, "responses", f), encoding="utf-8").read().strip()
                            for f in sorted(os.listdir(os.path.join(POLARIS, "responses"))) if f.endswith(".txt")}
                           if s == "polaris6" else _shipped_load(root, s))

SYSTEMS = {
    "human":              {"label": "Human therapist", "type": "human", "voice": "recorded"},
    "gpt_realtime_21":    {"label": "GPT-Realtime-2.1", "type": "s2s", "voice": "Marin", "org": "OpenAI"},
    "gpt_live_1":         {"label": "GPT-Live-1", "type": "s2s", "voice": "Marin", "org": "OpenAI"},
    "gemini38_live":      {"label": "Gemini 3.8 Live", "type": "s2s", "voice": "Kore", "org": "Google"},
    "qwen3_omni":         {"label": "Qwen3-Omni-30B", "type": "s2s", "voice": "default", "org": "Qwen (open)"},
    "minicpm_o":          {"label": "MiniCPM-o 4.5", "type": "s2s", "voice": "default", "org": "OpenBMB (open)"},
    "gemini31pro_text":   {"label": "Gemini 3.1 Pro", "type": "text", "org": "Google"},
    "gpt6_text":          {"label": "GPT-6 Astra", "type": "text", "org": "OpenAI"},
    "claude_opus55_text": {"label": "Claude Opus 5.5", "type": "text", "org": "Anthropic"},
    "polaris6":           {"label": "Polaris 6", "type": "text", "highlight": True},
    "gpt4o_mini_tts":     {"label": "GPT-4o-mini-TTS", "type": "tts", "voice": "Marin", "org": "OpenAI", "context": False},
    "gpt4o_mini_tts_ctx": {"label": "GPT-4o-mini-TTS (contextual)", "type": "tts", "voice": "Marin", "org": "OpenAI", "context": True},
    "gemini38_tts":       {"label": "Gemini 3.8 TTS", "type": "tts", "voice": "Kore", "org": "Google", "context": False},
    "gemini38_tts_ctx":   {"label": "Gemini 3.8 TTS (contextual)", "type": "tts", "voice": "Kore", "org": "Google", "context": True},
    "eleven_v4":          {"label": "ElevenLabs Eleven v4", "type": "tts", "voice": "Sarah", "org": "ElevenLabs", "context": False},
    "eleven_v3":          {"label": "Polaris 6", "type": "tts", "voice": "Penelope", "context": False, "highlight": True},
}
CONTENT_SYSTEMS = ["human", "gpt_realtime_21", "gpt_live_1", "gemini38_live", "qwen3_omni", "minicpm_o",
                   "gemini31pro_text", "gpt6_text", "claude_opus55_text", "polaris6"]
DELIVERY_SYSTEMS = ["human", "gpt_realtime_21", "gpt_live_1", "gemini38_live", "qwen3_omni", "minicpm_o",
                    "gpt4o_mini_tts", "gpt4o_mini_tts_ctx", "gemini38_tts", "gemini38_tts_ctx", "eleven_v4", "eleven_v3"]
QUESTIONS = {
    "understanding": {"label": "Understanding", "track": "content", "short": "Shows it understood the client"},
    "exploration": {"label": "Exploration", "track": "content", "short": "Invites the client to say more"},
    "respect_for_the_seekers_lead": {"label": "Respect for lead", "track": "content", "short": "Leaves decisions with the client"},
    "turn_form": {"label": "Turn-form", "track": "content", "short": "Works as one spoken turn"},
    "naturalness_of_delivery": {"label": "Naturalness", "track": "delivery", "short": "Human-sounding audio"},
    "text_voice_congruence": {"label": "Text-voice congruence", "track": "delivery", "short": "Tone fits the words"},
}
POOLED = {
    "content_overall": {"label": "All content questions", "track": "content",
                        "short": "Understanding, exploration, respect for lead and turn-form pooled"},
    "delivery_overall": {"label": "All delivery questions", "track": "delivery",
                         "short": "Naturalness and text-voice congruence pooled"},
}
# the 5 delivery moments where the judge most often heard a difference between renditions
# (non-tie share over all pairs, lines of 12-30 words), chosen for varied topics
DELIVERY_EXAMPLES = ["c33_u18", "c45_u22", "c56_u10", "c96_u42", "c61_u32"]
# the 5 moments in the reply explorer: the paper's Figures 1, 3 and 5, plus the two non-alcohol/smoking
# moments with the clearest gap between the therapist's single move and the models' stacked replies
EXPLORE = ["c8_u18", "c34_u6", "c101_u44", "c18_u197", "c56_u88"]
FEATURED = EXPLORE
FIG4 = ["RES", "REC", "QUO", "QUC", "GI", "AF", "SU", "EC", "RF", "ADP"]
CODE_NAMES = {"RES": "Simple reflection", "REC": "Complex reflection", "QUO": "Open question", "QUC": "Closed question",
              "GI": "Giving information", "AF": "Affirm", "SU": "Support", "EC": "Emphasize control", "RF": "Reframe",
              "ADP": "Advise with permission", "ADW": "Advise without permission", "ST": "Structure", "CO": "Confront",
              "DI": "Direct", "WA": "Warn", "RCP": "Raise concern with permission", "RCW": "Raise concern without permission",
              "FA": "Facilitate", "FI": "Filler"}


def dump(name, obj):
    path = os.path.join(DATA, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
    return os.path.getsize(path)


def rankings():
    """Ratings and 95% CIs from the final fits (content with Polaris 6, delivery with Polaris 6's voice), and
    rating groups (A highest) from the paired-bootstrap rule in aggregate_rank/tiers*.py, as in the paper."""
    c = json.load(open(os.path.join(AGG, "content_aggregate_rank_stability.json")))["categories"]
    d = json.load(open(os.path.join(AGG, "delivery_aggregate_rank_stability.json")))["categories"]
    tq = json.load(open(os.path.join(AGG, "tiers_per_question.json")))
    tp = json.load(open(os.path.join(AGG, "tiers.json")))
    groups = {**{k.split("/", 1)[1]: v for k, v in tq.items()},
              "content_overall": tp["content"], "delivery_overall": tp["delivery"]}
    out = {}
    for q in list(POOLED) + list(QUESTIONS):
        src = (c if q in c or q == "content_overall" else d)[q.replace("content_", "").replace("delivery_", "")
                                                              if q in POOLED else q]
        g = {r["model"]: chr(64 + r["tier"]) for r in groups[q]}
        assert set(g) == {r["model"] for r in src}, q
        out[q] = [{"system": r["model"], "rating": r["rating"], "ci": r["ci95"], "group": g[r["model"]]} for r in src]
    return out


def misc_stats():
    rows = (list(csv.DictReader(open(os.path.join(REPO, "content_track/misc/results/misc_replies.csv")))) +
            list(csv.DictReader(open(os.path.join(POLARIS, "misc/results/misc_replies.csv")))))
    out = {}
    for s in CONTENT_SYSTEMS:
        mine = [set(r["volley_codes"].split()) for r in rows if r["system"] == s]
        out[s] = {"n": len(mine),
                  # whole percentages rounded as the paper's figure does (Python round, halves to even)
                  "pct": {c: (lambda x: x if x < 1 and x > 0 else int(f"{x:.0f}"))(100 * sum(c in v for v in mine) / len(mine)) for c in FIG4},
                  "types": round(st.mean(len(v & set(FIG4)) for v in mine), 2)}   # the paper counts the Figure 4 codes
    return out


def style_stats():
    res = SM.analyse(REPO)
    out = {}
    for s in CONTENT_SYSTEMS:
        r = res[s]
        top, k = r["openers"][0]
        out[s] = {"lengths": r["lengths"], "median": r["words_median"], "q1": r["words_q1"], "q3": r["words_q3"],
                  "top_opener": top, "top_opener_pct": round(r["top_opener_pct"], 1),
                  "openers": [[o, c] for o, c in r["openers"][:3]],
                  "stock": {k2: round(v, 1) for k2, v in r["stock_reply_pct"].items()}}
    names = {"makes (complete) sense": "That makes sense", "that sounds [hard]": "That sounds really tough",
             "that's / must be [hard]": "That must be really tough", "understandable / valid": "That's completely understandable",
             "it's okay to feel": "It's okay to feel", "I can (only) imagine": "I can imagine",
             "I'm sorry (to hear)": "I'm sorry to hear", "I understand / can see why": "I can see why",
             "thanks for sharing": "Thanks for sharing", "takes courage": "That takes a lot of courage",
             "you're not alone": "You're not alone", "I'm (not) here to": "I'm not here to push you",
             "carrying a lot / that's a lot": "You're carrying a lot"}
    return {"systems": out, "phrases": names}


def instances():
    inst = json.load(open(os.path.join(REPO, "data/content_instances.json")))
    utt = collections.defaultdict(list)
    for f in (os.path.join(REPO, "content_track/misc/results/misc_utterances.csv"),
              os.path.join(POLARIS, "misc/results/misc_utterances.csv")):
        rows = sorted(csv.DictReader(open(f)), key=lambda r: (r["instance_id"], r["system"], int(r.get("index") or 0)))
        for r in rows:
            utt[(r["instance_id"], r["system"])].append([r["code"], r["text"]])
    verdicts = collections.defaultdict(list)
    for r in csv.DictReader(open(os.path.join(REPO, "judges/content_track/verdicts.csv"))):
        verdicts[r["instance_id"]].append([r["system_1"], r["system_2"], r["question"], r["winner"], int(r["margin"] or 0), r["reasoning"]])
    run = "content_52ba793c_frozen_9f8f384a_plus_polaris6_gemini_3_1_pro_preview"      # Polaris 6 pairs
    pdir = os.path.join(POLARIS, "judge/runs", run, "pairs")
    for fn in sorted(os.listdir(pdir)):
        seen = {}
        for line in open(os.path.join(pdir, fn), encoding="utf-8"):
            if line.strip():
                r = json.loads(line)
                if r["instance_id"] in EXPLORE and isinstance(r.get("row_index"), int):
                    seen[r["row_index"]] = r                        # last record per row wins
        for r in seen.values():
            ev = r.get("evaluation") or {}
            if ev.get("error"):
                continue
            a, b = r["conversation_a_metadata"]["model_name"], r["conversation_b_metadata"]["model_name"]
            for q in ("understanding", "exploration", "respect_for_the_seekers_lead", "turn_form"):
                v = ev.get(q)
                if isinstance(v, dict):
                    verdicts[r["instance_id"]].append([a, b, q, v.get("winner"), int(v.get("margin") or 0), v.get("reasoning", "")])
    index, total = [], 0
    for e in inst:
        iid = e["instance_id"]
        if iid not in EXPLORE:
            continue
        reps = {}
        for s in CONTENT_SYSTEMS:
            src = (os.path.join(POLARIS, "responses", f"{iid}.txt") if s == "polaris6" else
                   os.path.join(REPO, "content_track/responses", s, f"{iid}.txt"))
            t = (e["reference_therapist_text"] if s == "human" else open(src, encoding="utf-8").read()).strip()
            reps[s] = {"text": t, "words": len(SM.words(t)), "misc": utt.get((iid, s), [])}
        hist = [{"speaker": sp, "text": tx} for sp, tx in zip(e["prev_speakers"], e["dialogue_history"])]
        total += dump(f"instances/{iid}.json", {
            "id": iid, "topic": e["topic"].strip(), "history": hist, "client": e["last_client_text"],
            "replies": reps, "verdicts": verdicts[iid]})
        index.append({"id": iid, "topic": e["topic"].strip(), "client": e["last_client_text"],
                      "featured": iid in FEATURED, "conv": e["transcript_id"]})
    index.sort(key=lambda x: EXPLORE.index(x["id"]))
    return index, total


def delivery_examples():
    inst = {e["instance_id"]: e for e in json.load(open(os.path.join(REPO, "data/content_instances.json")))}
    ver = collections.defaultdict(list)
    for r in csv.DictReader(open(os.path.join(REPO, "judges/delivery_track/verdicts.csv"))):
        if r["instance_id"] in DELIVERY_EXAMPLES and r["question"] in QUESTIONS:
            ver[r["instance_id"]].append([r["played_first"], r["played_second"], r["question"], r["winner"],
                                          int(r["margin"] or 0), r["reasoning"]])
    # Polaris 6's voice (eleven_v3) was judged in the same run; its pairs are not in verdicts.csv
    for iid in DELIVERY_EXAMPLES:
        for fn in sorted(os.listdir(DEL_RUN)):
            if not fn.startswith(iid + "__"):
                continue
            _, a, b = fn[:-5].split("__")
            if "eleven_v3" not in (a, b) or a not in DELIVERY_SYSTEMS or b not in DELIVERY_SYSTEMS:
                continue                                            # also drops eleven_v3_rebecka
            rec = json.load(open(os.path.join(DEL_RUN, fn)))
            if rec.get("prompt_version") != "delivery_compare_b888a9f4" or rec.get("error") or not rec.get("verdicts"):
                continue
            for q, v in rec["verdicts"].items():
                if q in QUESTIONS:
                    ver[iid].append([a, b, q, v["winner"], int(v.get("margin") or 0), v.get("reasoning", "")])
    out, size = [], 0
    for iid in DELIVERY_EXAMPLES:
        e = inst[iid]
        audio = {}
        for s in DELIVERY_SYSTEMS:
            if s == "human":
                continue                       # source audio: not redistributed
            src = os.path.join(REPO, "delivery_track/responses", s, f"{iid}.wav")
            dst = os.path.join(AUDIO, iid, f"{s}.mp3")
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            if not os.path.exists(dst):
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-ac", "1", "-ar", "24000",
                                "-b:a", "64k", dst], check=True)
            audio[s] = f"audio/{iid}/{s}.mp3"
            size += os.path.getsize(dst)
        hist = [{"speaker": sp, "text": tx} for sp, tx in zip(e["prev_speakers"], e["dialogue_history"])][-4:]
        out.append({"id": iid, "topic": e["topic"].strip(), "history": hist, "client": e["last_client_text"],
                    "line": e["reference_therapist_text"], "audio": audio, "verdicts": ver[iid]})
    return out, size


ABL = os.path.join(REPO, "ablations", "client_tone", "runs", "v4")
TONE_MODELS = ["gemini38_live", "gpt_realtime_21", "qwen3_omni", "minicpm_o"]
# 5 moments that show the paper's conclusion: an emotionally loaded client turn (so the distressed voice is
# natural) where each model's replies to the neutral and distressed client stay closest (word-sequence
# similarity, small length change) and the content judge mostly calls them a tie (75-94%)
TONE_EXAMPLES = ["c78_u6", "c6_u36", "c77_u14", "c94_u6", "c80_u22"]


def mp3(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-ac", "1", "-ar", "24000", "-b:a", "64k", dst], check=True)
    return os.path.getsize(dst)


def client_tone():
    """Client-tone ablation: delivery effect sizes, content-judge outcomes and listen/read examples.
    The client clips here are ElevenLabs re-voicings of the transcript (not source audio)."""
    ac = json.load(open(os.path.join(ABL, "analysis", "delivery_acoustics_summary.json")))
    cj = json.load(open(os.path.join(ABL, "analysis", "content_judge_summary.json")))
    feats = list(ac["client_clips_positive_control"])
    acoustic = {"features": [{"key": f, "label": ac["models"]["gemini38_live"]["features"][f]["label"],
                              "dimension": ac["models"]["gemini38_live"]["features"][f]["dimension"],
                              "calmer": ac["models"]["gemini38_live"]["features"][f]["calmer_direction"],
                              "client_dz": round(ac["client_clips_positive_control"][f]["dz"], 3),
                              "client_p": ac["client_clips_positive_control"][f]["wilcoxon_p"],
                              "models": {m: {"dz": round(ac["models"][m]["features"][f]["dz"], 3),
                                             "median_change": ac["models"][m]["features"][f]["median_change"],
                                             "holm_p": ac["models"][m]["features"][f]["holm_p"],
                                             "n": ac["models"][m]["features"][f]["n"]} for m in TONE_MODELS}}
                             for f in feats]}
    judge = {m: {q: {k: v for k, v in a.items() if k in ("distressed_wins", "neutral_wins", "ties", "mean_signed_margin", "sign_test_p")}
                 for q, a in cj[m]["aspects"].items()} for m in TONE_MODELS}
    inst = {e["instance_id"]: e for e in json.load(open(os.path.join(REPO, "data/content_instances.json")))}
    examples, size = [], 0
    for iid in TONE_EXAMPLES:
        e = inst[iid]
        ex = {"id": iid, "topic": e["topic"].strip(), "client": e["last_client_text"],
              "history": [{"speaker": sp, "text": tx} for sp, tx in zip(e["prev_speakers"], e["dialogue_history"])][-2:],
              "client_audio": {}, "replies": {}}
        for cond in ("neutral", "extreme"):
            size += mp3(os.path.join(ABL, "audio", cond, f"{iid}.wav"), os.path.join(AUDIO, "client_tone", iid, f"client_{cond}.mp3"))
            ex["client_audio"][cond] = f"audio/client_tone/{iid}/client_{cond}.mp3"
            for m in TONE_MODELS:
                src = os.path.join(ABL, "s2s", "content", cond, m, f"{iid}.wav")
                size += mp3(src, os.path.join(AUDIO, "client_tone", iid, f"{m}_{cond}.mp3"))
                txt = open(src[:-4] + ".txt", encoding="utf-8").read().strip()
                ex["replies"].setdefault(m, {})[cond] = {"text": txt, "words": len(SM.words(txt)),
                                                         "audio": f"audio/client_tone/{iid}/{m}_{cond}.mp3"}
        examples.append(ex)
    return {"models": TONE_MODELS, "acoustic": acoustic, "judge": judge, "examples": examples}, size


def main():
    os.makedirs(DATA, exist_ok=True)
    sizes = {}
    sizes["meta.json"] = dump("meta.json", {"systems": SYSTEMS, "content_systems": CONTENT_SYSTEMS,
                                            "delivery_systems": DELIVERY_SYSTEMS, "questions": QUESTIONS, "pooled": POOLED,
                                            "codes": CODE_NAMES, "fig4_codes": FIG4})
    sizes["rankings.json"] = dump("rankings.json", rankings())
    sizes["misc.json"] = dump("misc.json", misc_stats())
    sizes["style.json"] = dump("style.json", style_stats())
    idx, tot = instances()
    sizes["instances_index.json"] = dump("instances_index.json", idx)
    sizes["instances/*.json (5)"] = tot
    ex, asize = delivery_examples()
    sizes["delivery_examples.json"] = dump("delivery_examples.json", ex)
    sizes["audio/*.mp3"] = asize
    tone, tsize = client_tone()
    sizes["client_tone.json"] = dump("client_tone.json", tone)
    sizes["audio/client_tone/*.mp3"] = tsize
    for k, v in sizes.items():
        print(f"{k:28s} {v / 1e6:7.2f} MB")


if __name__ == "__main__":
    main()
