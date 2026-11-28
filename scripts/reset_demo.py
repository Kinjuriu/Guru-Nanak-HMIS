"""Reset the database to the start of the 5-minute demo, then print a checklist.

Runs seed.py --stage morning (Monday 30 Nov 2026, about 09:20): Mohammed is in service with
Dr Otieno, his possible duplicate is still open, he is not admitted yet, and Sr. Mary Wanjiku's
maternity night shift is marked absent with three people able to cover.

Usage: scripts/.venv/bin/python scripts/reset_demo.py
Run before every rehearsal and before the real demo. Exits with code 1 if any check fails.
"""
import json
import subprocess
import sys

from db import ROOT, connect


def main():
    seed = subprocess.run([sys.executable, str(ROOT / "scripts" / "seed.py"), "--stage", "morning"],
                          capture_output=True, text=True)
    if seed.returncode != 0:
        print(seed.stdout, seed.stderr)
        raise SystemExit("seed.py failed; nothing to check")

    conn = connect()
    cur = conn.cursor()
    one = lambda sql, *a: (cur.execute(sql, a), cur.fetchone())[1]  # noqa: E731
    checks = []

    def check(label, ok, detail=""):
        checks.append((bool(ok), label, detail))

    moh = one("select id from patients where hospital_number = 'GN-004512'")[0]

    row = one("""select d.status, d.score, d.reason from possible_duplicates d
                 join patients b on b.id = d.patient_b where d.patient_a = %s and b.hospital_number = 'GN-009871'""", moh)
    check("F1b  Mohammed GN-004512 / Mohamed GN-009871 duplicate is open",
          row and row[0] == "open", row and f"score {row[1]}, {row[2]}")

    row = one("""select a.status, s.full_name from appointments a join staff s on s.id = a.staff_id
                 where a.patient_id = %s and a.starts_at::date = '2026-11-30'""", moh)
    check("F7   Mohammed is in service with Dr Otieno", row == ("in_service", "Dr Daniel Otieno"), row and row[0])

    row = one("select vitals->>'bp' from visits where patient_id = %s and started_at::date = '2026-11-30'", moh)
    check("F3   Triage BP 188/118 recorded, no visit note yet",
          row and row[0] == "188/118"
          and one("select count(*) from visit_notes n join visits v on v.id = n.visit_id where v.patient_id = %s", moh)[0] == 4,
          "4 past notes only")

    n_adm = one("select count(*) from admissions where patient_id = %s", moh)[0]
    bed6 = one("""select count(*) from admissions a join beds b on b.id = a.bed_id join services s on s.id = a.ward_id
                  where s.code = 'MED_WARD' and b.label = 'Bed 6' and a.discharged_at is null""")[0]
    check("F8   Mohammed not admitted, Medical ward bed 6 free", n_adm == 0 and bed6 == 0)

    n_ct = one("select count(*) from orders o join visits v on v.id = o.visit_id where v.patient_id = %s and o.detail ilike 'CT head%%'", moh)[0]
    culture = one("select abnormal from results r join patients p on p.id = r.patient_id where p.last_name = 'Muthoni' and r.report->>'organism' is not null")
    check("F9   No CT head yet; Ann Muthoni's E. coli culture waiting", n_ct == 0 and culture == (True,))

    row = one("""select status, matched_patient is not null from booking_requests
                 where from_phone = '0733908112' and language = 'sw'""")
    n_new = one("select count(*) from booking_requests where status = 'new'")[0]
    check("F2   Fatuma's Kiswahili WhatsApp request is waiting", row == ("new", True), f"{n_new} requests to confirm")

    shift = one("""select sh.id, sh.status, sh.absent_reason, sh.starts_at at time zone 'Africa/Nairobi'
                   from shifts sh join staff s on s.id = sh.staff_id
                   where s.full_name = 'Sr. Mary Wanjiku' and sh.status = 'absent'""")
    check("F5   Sr. Mary Wanjiku's maternity night shift is absent",
          shift and shift[1] == "absent", shift and f"{shift[3]:%a %d %b %H:%M}, {shift[2]}")
    n_offers = one("select count(*) from cover_offers")[0]

    # cover_candidates() only answers the shift manager, admin or nurse in charge (003),
    # so ask as Sr. Harjit Kaur inside a transaction that is rolled back.
    names = []
    manager = one("select user_id from staff where full_name = 'Sr. Harjit Kaur'")
    if shift and manager and manager[0]:
        cur.execute("select set_config('request.jwt.claims', %s, true)",
                    (json.dumps({"sub": str(manager[0]), "role": "authenticated"}),))
        cur.execute("set local role authenticated")
        cur.execute("select full_name, employment_type, round(hours_this_week) from cover_candidates(%s)", (shift[0],))
        names = cur.fetchall()
        conn.rollback()
    expected = ["Sr. Faith Chebet", "Sr. Ruth Nyambura", "Sr. Gurpreet Sandhu"]
    check("F5   3 cover candidates, regulars first", [n[0] for n in names] == expected,
          ", ".join(f"{n[0]} ({n[1]}, {n[2]} h)" for n in names) if names
          else ("Sr. Harjit Kaur has no login" if not (manager and manager[0]) else "none"))
    check("F5   No cover offers sent yet", n_offers == 0)

    logins = one("""select count(distinct r.name) from staff s join roles r on r.id = s.role_id
                    where s.user_id is not null""")[0]
    check("     Every role has a demo login", logins == 6, f"{logins} of 6 roles")
    conn.close()

    print("Demo reset to Monday 30 November 2026, about 09:20 (seed.py --stage morning)\n")
    for ok, label, detail in checks:
        print(f"  [{'ok' if ok else 'XX'}] {label}" + (f"  ({detail})" if detail else ""))
    failed = sum(not ok for ok, _, _ in checks)
    print(f"\n{'Ready for the demo.' if not failed else f'{failed} check(s) failed. Fix before the demo.'}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
