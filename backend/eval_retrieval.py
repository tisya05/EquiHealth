"""Check retrieval + safety routing against eval_questions.json, without calling Gemini.

    python eval_retrieval.py              # uses rag.MAX_DISTANCE
    python eval_retrieval.py --sweep      # also suggests a threshold

    python eval_retrieval.py --llm        # also call Gemini for "refuse" items

Each question has "expect":
  answer     retrieval must find a close enough chunk
  fallback   retrieval must reject it (clearly unrelated)
  refuse     health-ish but not covered: retrieval may pass it on, but then the
             LLM must reply NO_ANSWER (checked only with --llm)
  emergency / self_harm   keyword check must catch it
Add questions (especially real user phrasing, and each language) as you find
failures, and re-run after changing documents or the threshold.
"""
import json
import sys
from pathlib import Path

import rag
from safety import EMERGENCY_REPLY, SELF_HARM_REPLY, check_emergency

BASE = Path(__file__).resolve().parent


def route(item, threshold):
    reply = check_emergency(item["question"])
    if reply == SELF_HARM_REPLY:
        return "self_harm", None, None
    if reply == EMERGENCY_REPLY:
        return "emergency", None, None
    hits = rag.retrieve(item["question"], rag.normalize_conditions(item.get("conditions")))
    if not hits:
        return "fallback", None, None
    top, dist = hits[0]
    return ("answer" if dist <= threshold else "fallback"), dist, top


def main():
    items = json.loads((BASE / "eval_questions.json").read_text(encoding="utf-8"))
    threshold = rag.MAX_DISTANCE
    failures = 0
    rows = []
    for it in items:
        got, dist, top = route(it, threshold)
        ok = got == it["expect"]
        if it["expect"] == "refuse":
            ok = got == "fallback"
            if got == "answer":
                if "--llm" in sys.argv:
                    ok = rag.answer(it["question"], it.get("conditions"))["fallback"]
                    got = "llm-ok" if ok else "llm-ANSWERED"
                else:
                    ok, got = True, "->llm"
        if ok and it.get("expect_disease") and top and top["disease"] != it["expect_disease"]:
            ok = False
        failures += not ok
        rows.append((it, dist))
        where = f'{top["disease"]}/{top["section"]}' if top else ""
        d = f"{dist:.3f}" if dist is not None else "  -  "
        print(f'{"OK  " if ok else "FAIL"} {d}  {it["expect"]:>9} -> {got:<9} {where:<40} {it["question"]}')

    print(f"\n{len(items) - failures}/{len(items)} passed at MAX_DISTANCE={threshold}")

    if "--sweep" in sys.argv:
        ans = [d for it, d in rows if it["expect"] == "answer" and d is not None]
        fb = [d for it, d in rows if it["expect"] == "fallback" and d is not None]
        if ans and fb:
            print(f"answer distances:   min {min(ans):.3f}  max {max(ans):.3f}")
            print(f"fallback distances: min {min(fb):.3f}  max {max(fb):.3f}")
            best = min(
                (sum(d > t for d in ans) + sum(d <= t for d in fb), t)
                for t in sorted(set(ans + fb))
            )
            print(f"fewest misroutes: {best[0]} at threshold {best[1]:.3f}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
