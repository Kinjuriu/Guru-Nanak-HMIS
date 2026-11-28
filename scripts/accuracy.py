"""Duplicate-matching accuracy test.

Runs find_possible_duplicates() for every patient, compares the flagged pairs with the
planted pairs in scripts/planted_duplicates.json, and prints caught, missed and false
flags at thresholds 0.5, 0.6 and 0.7.

Usage: scripts/.venv/bin/python scripts/accuracy.py
Run scripts/seed.py first so the database matches planted_duplicates.json.
"""
import json

from db import ROOT, connect

THRESHOLDS = [0.5, 0.6, 0.7]


def main():
    planted_file = json.loads((ROOT / "scripts" / "planted_duplicates.json").read_text())
    planted = {frozenset((p["a"], p["b"])): p for p in planted_file["planted"]}
    lookalikes = {frozenset((p["a"], p["b"])): p for p in planted_file["not_duplicates"]}

    conn = connect()
    with conn.cursor() as cur:
        cur.execute("select id, hospital_number, first_name || ' ' || last_name from patients")
        patients = {pid: (hn, name) for pid, hn, name in cur.fetchall()}
        # Every pair the function returns at the lowest threshold, keeping the best score per pair
        flagged = {}
        for pid in patients:
            cur.execute("select other_id, score, reason from find_possible_duplicates(%s, %s)", (pid, min(THRESHOLDS)))
            for other, score, reason in cur.fetchall():
                key = frozenset((patients[pid][0], patients[other][0]))
                if key not in flagged or score > flagged[key][0]:
                    flagged[key] = (float(score), reason)
    conn.close()

    names = {hn: name for hn, name in patients.values()}
    show = lambda key: " / ".join(f"{names[hn]} {hn}" for hn in sorted(key))  # noqa: E731

    summary = []
    print(f"Patients checked: {len(patients)}. Planted duplicate pairs: {len(planted)}.\n")
    for t in THRESHOLDS:
        hits = {k for k, (s, _) in flagged.items() if s >= t}
        caught = hits & planted.keys()
        missed = planted.keys() - hits
        false = hits - planted.keys()
        summary.append((t, len(caught), len(missed), len(false)))
        print(f"Threshold {t}: caught {len(caught)} of {len(planted)}, missed {len(missed)}, false flags {len(false)}")
        for k in sorted(missed, key=show):
            print(f"   missed:     {show(k)}  ({planted[k]['kind']})")
        for k in sorted(false, key=lambda k: -flagged[k][0]):
            s, reason = flagged[k]
            tag = f"  [planted look-alike: {lookalikes[k]['kind']}]" if k in lookalikes else ""
            print(f"   false flag: {show(k)}  score {s:.3f}, {reason}{tag}")
        print()

    print("Scores of the planted pairs:")
    for k, p in sorted(planted.items(), key=lambda kv: -flagged.get(kv[0], (0,))[0]):
        s = flagged.get(k, (None, "below 0.5 or not returned"))
        print(f"   {s[0] if s[0] is None else f'{s[0]:.3f}'}  {show(k)}  ({p['kind']})")

    # Recommend: catch the most planted pairs, then fewest false flags, then the higher threshold
    best = max(summary, key=lambda r: (r[1], -r[3], r[0]))
    print(f"\nRecommended threshold: {best[0]}. Caught {best[1]} of {len(planted)}, "
          f"{best[3]} false flag{'s' if best[3] != 1 else ''}. Staff confirm every flag, so a false flag costs "
          f"one question at the desk, while a missed duplicate can hide an allergy.")


if __name__ == "__main__":
    main()
