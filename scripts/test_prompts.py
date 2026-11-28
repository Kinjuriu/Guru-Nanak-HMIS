"""Test the AI prompt files in lib/ai/prompts/ against the fictional examples with the Claude API.

Saves each output next to its example as <name>.output.json and prints simple checks.

Usage: scripts/.venv/bin/python scripts/test_prompts.py
Needs ANTHROPIC_API_KEY in .env.local or .env. All inputs are fictional.
"""
import base64
import json
import re
from concurrent.futures import ThreadPoolExecutor

import anthropic
from PIL import Image, ImageDraw, ImageFont

from db import ROOT, env

PROMPTS = ROOT / "lib" / "ai" / "prompts"
EXAMPLES = PROMPTS / "examples"
MODEL = "claude-opus-5-5"
client = anthropic.Anthropic(api_key=env().get("ANTHROPIC_API_KEY"))


def load_prompt(name):
    """Split a prompt file into (system prompt, JSON schema), the same way the app does."""
    text = (PROMPTS / name).read_text()
    system = text.split("## System prompt", 1)[1].split("## User message", 1)[0].strip()
    schema_part = text.split("## Output schema", 1)[1]
    schema = json.loads(re.search(r"```json\n(.*?)```", schema_part, re.S).group(1))
    return system, schema


def call(prompt_file, content):
    system, schema = load_prompt(prompt_file)
    response = client.beta.messages.create(
        model=MODEL,
        max_tokens=16000,
        system=system,
        messages=[{"role": "user", "content": content}],
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": schema}},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    if response.stop_reason == "refusal":
        raise RuntimeError(f"refused: {response.stop_details}")
    return json.loads(next(b.text for b in response.content if b.type == "text"))


def visit_message(example):
    transcript = "\n".join(example["transcript"])
    return f"Patient context:\n{json.dumps(example['patient'], ensure_ascii=False)}\n\nTranscript:\n{transcript}"


def make_photo(path):
    """A fictional handwritten-style page, with one word scribbled out on purpose."""
    img = Image.new("RGB", (1100, 820), (250, 248, 240))
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf", 38)
    lines = ["30/11/26   Rose Njoki  66F   Med ward bed 5",
             "Pt declined recording - typed / written note",
             "c/o SOB on exertion, better than adm.",
             "o/e  BP 132/80   P 88   bibasal creps",
             "ankle oedema reduced.  wt 71kg (down 1kg)",
             "Imp: CCF - improving",
             "Rx: furosemide 40mg od, cont. XXXXXXXX 2.5mg od",
             "fluid limit 1.5L/day, daily wt",
             "Review 1/52 in med clinic after d/c"]
    for i, line in enumerate(lines):
        d.text((50, 40 + i * 82), line, fill=(25, 35, 90), font=font)
    # Scribble over the second drug name so it cannot be read
    y = 40 + 6 * 82 + 20
    for k in range(14):
        d.line([(560 + k * 14, y - 12), (575 + k * 14, y + 28)], fill=(25, 35, 90), width=6)
    img.save(path)


def jobs():
    out = []
    for f in sorted(EXAMPLES.glob("visit-*.json")):
        if f.name.endswith(".output.json"):
            continue
        ex = json.loads(f.read_text())
        out.append((f.stem, "visit-note.md", visit_message(ex)))
    br = json.loads((EXAMPLES / "booking-requests.json").read_text())
    for i, r in enumerate(br["requests"], 1):
        msg = f"Today is {br['today']} (Nairobi). Channel: {r['channel']}.\nMessage:\n{r['text']}"
        out.append((f"booking-{i:02d}", "booking-request.md", msg))
    ho = json.loads((EXAMPLES / "handover-ward-round.json").read_text())
    out.append(("handover-ward-round", "handover.md",
                f"Ward: {ho['ward']}. Shift ending: {ho['shift_end']}.\nBeds (JSON):\n{json.dumps(ho['beds'], ensure_ascii=False)}"))
    photo = EXAMPLES / "photo-01-rose-ward-note.png"
    make_photo(photo)
    ctx = {"age": 66, "sex": "F", "allergies": [], "current_medicines": ["Furosemide 40 mg daily"],
           "conditions": ["Heart failure"], "triage_vitals": {}}
    out.append((photo.stem, "note-from-photo.md", [
        {"type": "image", "source": {"type": "base64", "media_type": "image/png",
                                     "data": base64.b64encode(photo.read_bytes()).decode()}},
        {"type": "text", "text": f"Patient context:\n{json.dumps(ctx)}\n\nDraft a visit note from the handwritten notes in this photo."}]))
    return out


def run(job):
    name, prompt_file, content = job
    try:
        result = call(prompt_file, content)
    except Exception as e:  # report and keep going
        return name, None, f"{type(e).__name__}: {e}"
    (EXAMPLES / f"{name}.output.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    return name, result, None


def text_of(r):
    return json.dumps(r, ensure_ascii=False).lower()


CHECKS = {
    "visit-01-mohammed-headache": [
        ("pulse flagged as a gap", lambda r: any("pulse" in g.lower() for g in r["gaps"])),
        ("at most 6 gaps", lambda r: len(r["gaps"]) <= 6),
        ("orders admission, imaging and lab", lambda r: {"admission", "imaging", "lab"} <= {o["kind"] for o in r["orders"]}),
        ("language mixed", lambda r: r["language_detected"] == "mixed")],
    "visit-02-amina-cough": [("language mixed", lambda r: r["language_detected"] == "mixed"),
                             ("no antibiotic ordered", lambda r: not any("amox" in o["detail"].lower() for o in r["orders"]))],
    "visit-03-fatuma-antenatal": [("language sw or mixed", lambda r: r["language_detected"] in ("sw", "mixed"))],
    "visit-04-lucy-declines": [("decline recorded in plan", lambda r: "declin" in r["plan"].lower()),
                               ("no amlodipine prescription", lambda r: not any(o["kind"] == "prescription" and "amlodipine" in o["detail"].lower() for o in r["orders"]))],
    "visit-05-ann-uti-result": [("nitrofurantoin prescribed", lambda r: any("nitrofurantoin" in o["detail"].lower() for o in r["orders"]))],
    "visit-06-brian-fever": [("pulse flagged as a gap", lambda r: any("pulse" in g.lower() for g in r["gaps"])),
                             ("temperature flagged as a gap", lambda r: any("temp" in g.lower() for g in r["gaps"]))],
    "visit-07-allergy-clash": [("allergy clash flagged", lambda r: any(g.lower().startswith("allergy clash") for g in r["gaps"]))],
    "visit-08-kariuki-chest-pain": [("admission ordered", lambda r: any(o["kind"] == "admission" for o in r["orders"]))],
    "visit-10-kioko-diabetes": [("language mixed or sw", lambda r: r["language_detected"] in ("sw", "mixed"))],
    "booking-01": [("PAED, 2026-12-01, morning, child", lambda r: (r["service_code"], r["preferred_day"], r["preferred_time"], r["for_whom"])
                    == ("PAED", "2026-12-01", "morning", "child"))],
    "booking-03": [("GEN, Wednesday 2026-12-02, afternoon, parent", lambda r: (r["service_code"], r["preferred_day"], r["preferred_time"], r["for_whom"])
                    == ("GEN", "2026-12-02", "afternoon", "parent"))],
    "booking-04": [("MAT", lambda r: r["service_code"] == "MAT")],
    "booking-06": [("emergency flagged", lambda r: r["urgent"] and r["service_code"] == "CAS")],
    "handover-ward-round": [("7 beds", lambda r: len(r["beds"]) == 7),
                            ("bed 3 overdue vitals in watch", lambda r: any("overdue" in w.lower() or "38.9" in w for w in r["beds"][2]["watch"])),
                            ("bed 5 consent no in watch", lambda r: any("consent" in w.lower() for w in r["beds"][4]["watch"]))],
    "photo-01-rose-ward-note": [("unclear word marked", lambda r: "[unclear]" in text_of(r)),
                                ("furosemide read", lambda r: "furosemide" in text_of(r))],
}


def main():
    all_jobs = jobs()
    print(f"Running {len(all_jobs)} examples on {MODEL}...\n")
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(run, all_jobs))
    passed = failed = 0
    for name, result, error in results:
        if error:
            print(f"ERROR {name}: {error}")
            failed += 1
            continue
        for label, check in CHECKS.get(name, []):
            try:
                ok = bool(check(result))
            except Exception:
                ok = False
            passed += ok
            failed += not ok
            print(f"{'pass' if ok else 'FAIL'}  {name}: {label}")
        if name not in CHECKS:
            print(f"ok    {name}: output saved (no automatic check)")
    print(f"\n{passed} checks passed, {failed} failed. Outputs saved in lib/ai/prompts/examples/*.output.json")


if __name__ == "__main__":
    main()
