"""Seed GNRSH HMIS with fictional demo data.

Every person, phone number and record here is made up.

Usage:
  scripts/.venv/bin/python scripts/seed.py                    # full story up to Mohammed's admission at 12:10
  scripts/.venv/bin/python scripts/seed.py --stage morning    # stop before Mohammed's visit note (demo start)
  scripts/.venv/bin/python scripts/seed.py --day 2026-11-29   # move "today" to another date

Safe to re-run: clears all seeded tables first (reference data from 002 is kept).
Staff logins (staff.user_id) are kept across re-runs.
IDs are stable between runs, so the same person always has the same uuid.
"""
import argparse
import json
import random
import uuid
from datetime import date, datetime, time, timedelta, timezone

from psycopg2.extras import Json, execute_values

from db import ROOT, connect

TZ = timezone(timedelta(hours=3))  # Nairobi
NS = uuid.UUID("6f1c2b1e-9a40-4c3e-8f6a-2a7d1e0b5c11")
rng = random.Random(2026)

SEEDED_TABLES = [
    "audit_log", "cover_offers", "availability", "shifts", "admissions", "results", "orders",
    "visit_notes", "visits", "booking_requests", "appointments", "possible_duplicates",
    "guardians", "patients", "staff",
]


def uid(*parts) -> str:
    return str(uuid.uuid5(NS, "|".join(str(p) for p in parts)))


def ts(d: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm), TZ)


# ---------- Name lists (fictional combinations) ----------

CHRISTIAN_M = ["John", "Peter", "James", "Joseph", "David", "Samuel", "Daniel", "Paul", "Kevin", "Dennis",
               "Stephen", "Moses", "Charles", "George", "Francis", "Anthony", "Patrick", "Collins", "Victor", "Eric"]
CHRISTIAN_F = ["Mary", "Grace", "Faith", "Mercy", "Esther", "Jane", "Ruth", "Catherine", "Joyce", "Agnes",
               "Caroline", "Diana", "Susan", "Beatrice", "Margaret", "Sharon", "Purity", "Violet", "Alice", "Eunice"]

COMMUNITIES = {
    "kikuyu":   {"m": CHRISTIAN_M + ["Kamau", "Njoroge", "Mwangi", "Githinji"],
                 "f": CHRISTIAN_F + ["Wanjiku", "Wambui", "Njeri", "Nyambura", "Wairimu", "Muthoni", "Waithera"],
                 "last": ["Kamau", "Mwangi", "Njoroge", "Kariuki", "Maina", "Kimani", "Gitau", "Ndungu", "Waweru", "Githinji", "Macharia", "Wainaina"]},
    "luo":      {"m": CHRISTIAN_M, "f": CHRISTIAN_F + ["Achieng", "Akinyi", "Atieno", "Adhiambo", "Awino", "Anyango"],
                 "last": ["Otieno", "Odhiambo", "Ochieng", "Onyango", "Owino", "Okoth", "Omondi", "Ouma", "Oduor", "Awuor", "Odera"]},
    "luhya":    {"m": CHRISTIAN_M, "f": CHRISTIAN_F + ["Nekesa", "Nafula", "Naliaka"],
                 "last": ["Wekesa", "Wafula", "Barasa", "Simiyu", "Wanjala", "Makokha", "Juma", "Shikuku", "Masinde"]},
    "kalenjin": {"m": CHRISTIAN_M + ["Kiprono", "Kipchumba", "Kibet"], "f": CHRISTIAN_F + ["Chebet", "Jeptoo", "Chepkoech", "Jerotich"],
                 "last": ["Kiprono", "Cheruiyot", "Kiptoo", "Kibet", "Rotich", "Koech", "Langat", "Kirui", "Biwott", "Kiplagat"]},
    "kamba":    {"m": CHRISTIAN_M + ["Mutua", "Kioko", "Mutuku"], "f": CHRISTIAN_F + ["Mwende", "Ndinda", "Mumbua", "Kanini"],
                 "last": ["Mutua", "Musyoka", "Kioko", "Mutuku", "Kilonzo", "Nzioka", "Wambua", "Muli", "Ndolo"]},
    "somali":   {"m": ["Abdi", "Hassan", "Ahmed", "Abdirahman", "Omar", "Ali", "Ibrahim", "Yusuf", "Mahad"],
                 "f": ["Halima", "Hodan", "Sahra", "Ifrah", "Khadija", "Asha", "Maryan", "Hawa"],
                 "last": ["Hussein", "Abdullahi", "Mohamud", "Farah", "Osman", "Warsame", "Hassan", "Aden", "Noor"]},
    "coast":    {"m": ["Salim", "Bakari", "Omari", "Rashid", "Juma", "Hamisi", "Athumani"],
                 "f": ["Mwanaisha", "Zawadi", "Rehema", "Aisha", "Mwanajuma", "Fatma", "Saumu", "Riziki"],
                 "last": ["Salim", "Bakari", "Mwinyi", "Said", "Athman", "Kassim", "Mwakio", "Chigamba"]},
    "asian":    {"m": ["Gurpreet", "Jaswinder", "Ravinder", "Amandeep", "Rajesh", "Sanjay", "Vikram", "Kuldip"],
                 "f": ["Simran", "Harpreet", "Navneet", "Priya", "Anjali", "Manjit", "Kiran", "Rupinder"],
                 "last_m": ["Singh", "Patel", "Shah", "Sandhu", "Bhogal", "Sehmi"],
                 "last_f": ["Kaur", "Patel", "Shah", "Sandhu", "Bhogal", "Sehmi"]},
}
COMMUNITY_WEIGHTS = {"kikuyu": 24, "luo": 18, "luhya": 15, "kalenjin": 12, "kamba": 11, "somali": 7, "coast": 7, "asian": 6}
ALLERGIES = ["penicillin", "sulfa drugs", "aspirin", "ibuprofen", "peanuts", "latex", "codeine"]
RESERVED_PHONES = {"0712345678", "0733908112"}


def pick_community():
    return rng.choices(list(COMMUNITY_WEIGHTS), weights=list(COMMUNITY_WEIGHTS.values()))[0]


def make_name(community, sex, last=None):
    c = COMMUNITIES[community]
    first = rng.choice(c["m"] if sex == "M" else c["f"])
    if last is None:
        last = rng.choice(c.get("last") or (c["last_m"] if sex == "M" else c["last_f"]))
    middle = rng.choice(c["m"] if sex == "M" else c["f"]) if rng.random() < 0.3 else None
    if middle == first:
        middle = None
    return first, middle, last


used_phones = set(RESERVED_PHONES)


def new_phone():
    while True:
        p = rng.choice(["07", "07", "07", "01"]) + "".join(rng.choice("0123456789") for _ in range(8))
        if p not in used_phones:
            used_phones.add(p)
            return p


used_numbers = set()


def hospital_number(fixed=None):
    if fixed:
        used_numbers.add(fixed)
        return fixed
    while True:
        n = f"GN-{rng.randint(1000, 12999):06d}"
        if n not in used_numbers:
            used_numbers.add(n)
            return n


# ---------- Builders ----------

class Data:
    def __init__(self):
        self.staff, self.patients, self.guardians = [], [], []
        self.appointments, self.requests, self.visits, self.notes = [], [], [], []
        self.orders, self.results, self.admissions = [], [], []
        self.shifts, self.availability, self.audit, self.duplicates = [], [], [], []
        self.planted, self.not_duplicates = [], []
        self.by_hn = {}
        self.staff_by_name = {}


D = Data()


def add_patient(hn=None, first="", last="", sex="F", dob=None, middle=None, phone=None, lang="en",
                allergies=None, consent=True, source="new", national_id="auto", created=None, key=None):
    hn = hospital_number(hn)
    adult = (date(2026, 11, 30) - dob).days >= 18 * 365
    if national_id == "auto":
        national_id = str(rng.randint(10_000_000, 39_999_999)) if adult and rng.random() < 0.85 else None
    if created is None:
        created = ts(date(rng.randint(2015, 2019), rng.randint(1, 12), rng.randint(1, 28)), 10) if source == "migrated" \
            else ts(date(rng.randint(2020, 2026), rng.randint(1, 10), rng.randint(1, 28)), 10)
    row = dict(id=uid("patient", key or hn), hospital_number=hn, first_name=first, middle_name=middle,
               last_name=last, sex=sex, date_of_birth=dob, national_id=national_id, phone=phone,
               preferred_language=lang, allergies=allergies or [], consent_recording=consent,
               consent_at=created if consent else None, source=source, created_at=created)
    D.patients.append(row)
    D.by_hn[hn] = row
    return row


def add_guardian(child, full_name, relationship, phone, position, guardian=None):
    D.guardians.append(dict(id=uid("guardian", child["id"], position), child_id=child["id"],
                            guardian_patient_id=guardian["id"] if guardian else None,
                            full_name=full_name, relationship=relationship, phone=phone, position=position))


def full(p):
    return " ".join(x for x in (p["first_name"], p["middle_name"], p["last_name"]) if x)


def add_staff(name, role, cadre, quals, dept, emp="regular", licence=None, phone=None, active=True, max_hours=45):
    row = dict(id=uid("staff", name), user_id=None, full_name=name, role_id=role, cadre=cadre,
               qualifications=quals, licence_expiry=licence, employment_type=emp, department=dept,
               max_hours_week=max_hours, phone=phone or new_phone(), active=active)
    D.staff.append(row)
    D.staff_by_name[name] = row
    return row


def S(name):
    return D.staff_by_name[name]["id"]


def add_visit(patient, service, staff, started, vitals=None, appointment=None):
    row = dict(id=uid("visit", len(D.visits)), patient_id=patient["id"], appointment_id=appointment,
               service_id=service, staff_id=staff, started_at=started, vitals=vitals)
    D.visits.append(row)
    return row


def add_note(visit, source, status, draft=None, final=None, transcript=None, approved_by=None, approved_at=None):
    D.notes.append(dict(id=uid("note", visit["id"]), visit_id=visit["id"], source=source, transcript=transcript,
                        draft=draft, final=final, status=status, approved_by=approved_by, approved_at=approved_at))


def add_order(visit, kind, detail, status, at):
    row = dict(id=uid("order", len(D.orders)), visit_id=visit["id"], kind=kind, detail=detail, status=status, ordered_at=at)
    D.orders.append(row)
    return row


def add_appt(patient, service, staff, start, minutes=30, status="confirmed", channel="phone", priority="normal", checked_in=None):
    row = dict(id=uid("appt", len(D.appointments)), patient_id=patient["id"], service_id=service, staff_id=staff,
               starts_at=start, ends_at=start + timedelta(minutes=minutes), status=status, channel=channel,
               priority=priority, checked_in_at=checked_in)
    D.appointments.append(row)
    return row


def add_audit(at, staff, action, table, record, detail):
    D.audit.append(dict(at=at, staff_id=staff, action=action, table_name=table, record_id=record, detail=detail))


def short_note(complaint, assessment, plan, exam="Examined; findings recorded in vitals."):
    return dict(complaint=complaint, history="See previous visits.", examination=exam,
                assessment=assessment, plan=plan, orders=[], gaps=[], language_detected="en")


# ---------- Main build ----------

def build(day: date, stage: str, ref):
    svc, role, beds = ref["services"], ref["roles"], ref["beds"]
    d = lambda n: day + timedelta(days=n)  # noqa: E731  day offset
    week_start = day  # the roster week starts on the demo day (a Monday in the wireframes)
    lic = lambda: date(2027, rng.randint(1, 12), rng.randint(1, 28))  # noqa: E731

    # ===== Staff (30) =====
    MAT_Q = ["KRCHN", "midwife"]
    add_staff("Dr Daniel Otieno", role["doctor"], "doctor", ["MBChB"], "General", licence=lic())
    add_staff("Dr Esther Wambui", role["doctor"], "doctor", ["MBChB"], "General", licence=lic())
    add_staff("Dr Simran Kaur", role["doctor"], "doctor", ["MBChB", "MMed Paediatrics"], "Paediatrics", licence=lic())
    add_staff("Dr Nelson Mutua", role["doctor"], "doctor", ["MBChB", "MMed Radiology"], "Imaging", licence=lic())
    add_staff("Dr Kevin Kiprono", role["doctor"], "doctor", ["MBChB"], "Casualty", licence=lic())
    add_staff("Dr Ali Hassan", role["doctor"], "doctor", ["MBChB"], "Casualty", licence=lic())
    add_staff("Dr Omar Abdi", role["doctor"], "doctor", ["MBChB"], "Casualty", emp="locum", licence=lic())
    add_staff("Joseph Mwangi", role["doctor"], "clinical_officer", ["Diploma Clinical Medicine"], "Casualty", licence=lic())
    add_staff("Mercy Chepkoech", role["doctor"], "clinical_officer", ["Diploma Clinical Medicine"], "Casualty", licence=lic())
    # Maternity nurses: the cover demo (wireframe 05)
    add_staff("Sr. Mary Wanjiku", role["nurse"], "nurse", MAT_Q, "Maternity", licence=lic())
    add_staff("Sr. Faith Chebet", role["nurse"], "nurse", MAT_Q, "Maternity", licence=lic())
    add_staff("Sr. Ruth Nyambura", role["nurse"], "nurse", MAT_Q, "Maternity", licence=lic())
    add_staff("Sr. Gurpreet Sandhu", role["nurse"], "nurse", MAT_Q, "Maternity", emp="locum", licence=lic())
    add_staff("Sr. Jane Akinyi", role["nurse"], "nurse", MAT_Q, "Maternity", licence=lic())
    add_staff("Sr. Beatrice Moraa", role["nurse"], "nurse", MAT_Q, "Maternity", licence=lic())
    # Medical ward and casualty nurses
    add_staff("Sr. Lilian Achieng", role["nurse"], "nurse", ["KRCHN"], "Medical ward", licence=lic())
    add_staff("Sr. Agnes Mutiso", role["nurse_in_charge"], "nurse", ["KRCHN"], "Medical ward", licence=lic())
    add_staff("Peter Ouma", role["nurse"], "nurse", ["KRCHN"], "Medical ward", licence=lic())
    add_staff("Sr. Naomi Jeptoo", role["nurse"], "nurse", ["KRCHN"], "Medical ward", licence=lic())
    add_staff("Hassan Abdullahi", role["nurse"], "nurse", ["KRCHN"], "Medical ward", emp="locum", licence=lic())
    add_staff("Sr. Wairimu Gitau", role["nurse"], "nurse", ["KRCHN"], "Casualty", licence=lic())
    add_staff("Sr. Jackline Nekesa", role["nurse"], "nurse", ["KRCHN"], "Casualty", licence=lic())
    # Management, front desk, admin, lab, imaging
    add_staff("Sr. Harjit Kaur", role["shift_manager"], "nurse", ["KRCHN"], "Nursing", licence=lic())
    add_staff("Wanjiru Kamau", role["front_desk"], "front_desk", [], "Reception")
    add_staff("Zawadi Mwakio", role["front_desk"], "front_desk", [], "Reception")
    add_staff("Peter Njoroge", role["front_desk"], "front_desk", [], "Reception", active=False)
    add_staff("Paramjit Singh", role["admin"], "admin", [], "Administration")
    add_staff("Moses Kiprotich", role["nurse"], "lab", ["Diploma Medical Laboratory"], "Laboratory")
    add_staff("Dennis Ochieng", role["nurse"], "lab", ["Diploma Medical Laboratory"], "Laboratory")
    add_staff("Salim Juma", role["nurse"], "radiographer", ["Diploma Radiography"], "Imaging")
    # Lab and radiographer staff use the nurse role for now: no lab role exists in 002.

    OT, WA, KA = S("Dr Daniel Otieno"), S("Dr Esther Wambui"), S("Dr Simran Kaur")
    ACH, WK = S("Sr. Lilian Achieng"), S("Wanjiru Kamau")

    # ===== Shifts: two weeks, Monday before the demo week to Sunday after =====
    def shift(name, service, start, hours, status="scheduled", reason=None, qual="auto"):
        st = D.staff_by_name[name]
        if qual == "auto":
            qual = "midwife" if service == "MAT_WARD" else ("KRCHN" if st["cadre"] == "nurse" else None)
        D.shifts.append(dict(id=uid("shift", name, start.isoformat()), staff_id=st["id"], service_id=svc[service],
                             required_cadre=st["cadre"], required_qualification=qual, starts_at=start,
                             ends_at=start + timedelta(hours=hours), status=status, absent_reason=reason,
                             covered_by=None, approved_by=None))

    prev = week_start - timedelta(days=7)
    # Patterns: {week: {weekday: "D", "S" or "N"}}; D = 07:00 to 19:00, S = 07:00 to 16:00, N = 19:00 to 07:00.
    # Maternity patterns are hand-set so wireframe 05 holds on the demo day:
    #   Faith 24 h this week, last shift ended yesterday 19:00; Ruth 33 h, last ended today 07:00;
    #   Gurpreet (locum) 0 h, last shift 3 days ago, available tonight; Akinyi on tonight;
    #   Moraa 48 h (over the limit); Mary's night shift tonight is absent.
    patterns = {
        "Sr. Mary Wanjiku":    ("MAT_WARD", {0: {0: "N", 2: "N", 4: "N"}, 1: {0: "N", 2: "N", 4: "N"}}),
        "Sr. Faith Chebet":    ("MAT_WARD", {0: {0: "D", 2: "D", 6: "D"}, 1: {1: "D", 3: "D"}}),
        "Sr. Ruth Nyambura":   ("MAT_WARD", {0: {1: "D", 3: "D", 6: "N"}, 1: {2: "D", 4: "D", 5: "S"}}),
        "Sr. Gurpreet Sandhu": ("MAT_WARD", {0: {1: "N", 4: "D"}, 1: {}}),
        "Sr. Jane Akinyi":     ("MAT_WARD", {0: {1: "N", 3: "N", 5: "D"}, 1: {0: "N", 3: "D"}}),
        "Sr. Beatrice Moraa":  ("MAT_WARD", {0: {1: "D", 4: "D", 5: "N"}, 1: {0: "D", 1: "D", 2: "D", 3: "D"}}),
        "Sr. Lilian Achieng":  ("MED_WARD", {0: {0: "D", 2: "D", 4: "N"}, 1: {0: "D", 2: "D", 4: "D"}}),
        "Sr. Agnes Mutiso":    ("MED_WARD", {0: {1: "D", 3: "D", 5: "D"}, 1: {1: "D", 3: "D", 5: "D"}}),
        "Peter Ouma":          ("MED_WARD", {0: {0: "N", 2: "N", 5: "D"}, 1: {0: "N", 2: "N", 5: "D"}}),
        "Sr. Naomi Jeptoo":    ("MED_WARD", {0: {1: "N", 3: "N", 6: "D"}, 1: {1: "N", 3: "N", 6: "D"}}),
        "Hassan Abdullahi":    ("MED_WARD", {0: {5: "N", 6: "N"}, 1: {}}),
        "Sr. Wairimu Gitau":   ("CAS",      {0: {0: "D", 3: "D", 5: "N"}, 1: {0: "D", 3: "D", 5: "N"}}),
        "Sr. Jackline Nekesa": ("CAS",      {0: {1: "D", 4: "D", 6: "N"}, 1: {1: "D", 4: "D", 6: "N"}}),
        "Joseph Mwangi":       ("CAS",      {0: {0: "D", 2: "D", 4: "D"}, 1: {0: "D", 2: "D", 4: "D"}}),
        "Mercy Chepkoech":     ("CAS",      {0: {1: "D", 3: "D", 5: "D"}, 1: {1: "D", 3: "D", 5: "D"}}),
        "Dr Ali Hassan":       ("CAS",      {0: {0: "D", 2: "N", 4: "D"}, 1: {0: "D", 3: "D"}}),
        "Dr Kevin Kiprono":    ("CAS",      {0: {1: "D", 3: "D", 5: "N"}, 1: {1: "D", 3: "D", 5: "D"}}),
    }
    for name, (service, weeks) in patterns.items():
        for w, days in weeks.items():
            for wd, kind in days.items():
                start = ts((prev if w == 0 else week_start) + timedelta(days=wd), 19 if kind == "N" else 7)
                status, reason = "scheduled", None
                if name == "Sr. Mary Wanjiku" and start == ts(day, 19):
                    status, reason = "absent", "Called in sick at 14:20"
                if name == "Dr Kevin Kiprono" and start == ts(d(1), 7):
                    status, reason = "absent", "Approved leave"
                shift(name, service, start, 9 if kind == "S" else 12, status, reason)
    # Outpatient doctors: Monday to Friday, 08:00 to 17:00
    for name, service in [("Dr Daniel Otieno", "GEN"), ("Dr Esther Wambui", "GEN"), ("Dr Simran Kaur", "PAED"), ("Dr Nelson Mutua", "IMG")]:
        for w in (prev, week_start):
            for wd in range(5):
                shift(name, service, ts(w + timedelta(days=wd), 8), 9)
    # Locum availability
    for name, start, hours in [("Sr. Gurpreet Sandhu", ts(day, 18), 14), ("Sr. Gurpreet Sandhu", ts(d(3), 18), 14),
                               ("Sr. Gurpreet Sandhu", ts(d(5), 7), 25), ("Dr Omar Abdi", ts(d(1), 6), 14),
                               ("Dr Omar Abdi", ts(d(4), 6), 14), ("Hassan Abdullahi", ts(d(2), 18), 14)]:
        D.availability.append(dict(id=uid("avail", name, start.isoformat()), staff_id=S(name), starts_at=start,
                                   ends_at=start + timedelta(hours=hours)))

    # ===== Demo cast =====
    moh = add_patient("GN-004512", "Mohammed", "Ahmed", "M", date(1978, 3, 12), phone="0712345678",
                      allergies=["sulfa drugs"], national_id="23456789", created=ts(date(2024, 2, 15), 9, 30))
    mo2 = add_patient("GN-009871", "Mohamed", "Ahmed", "M", date(1978, 3, 12), phone="0712345678",
                      allergies=["penicillin"], national_id=None, source="migrated", consent=False,
                      created=ts(date(2019, 4, 8), 10))
    fat = add_patient("GN-009872", "Fatuma", "Ahmed", "F", date(1984, 8, 2), phone="0733908112", lang="sw",
                      created=ts(date(2024, 2, 15), 9, 40))
    ami = add_patient("GN-011203", "Amina", "Ahmed", "F", date(2019, 6, 4), lang="sw", national_id=None,
                      created=ts(date(2024, 3, 1), 11))
    yus = add_patient("GN-011587", "Yusuf", "Ahmed", "M", date(2023, 1, 9), lang="sw", national_id=None,
                      created=ts(date(2026, 10, 20), 15))
    moh["consent_at"] = ts(day, 8, 58)  # given at the front desk on the demo day (wireframe 03)
    add_guardian(ami, "Fatuma Ahmed", "mother", "0733908112", 1, fat)
    add_guardian(ami, "Mohammed Ahmed", "father", "0712345678", 2, moh)
    add_guardian(yus, "Fatuma Ahmed", "mother", "0733908112", 1, fat)

    ann = add_patient(None, "Ann", "Muthoni", "F", date(1997, 4, 18), phone=new_phone(), key="ann")
    lucy = add_patient(None, "Lucy", "Odhiambo", "F", date(1974, 7, 2), phone=new_phone(), key="lucy")
    brian = add_patient(None, "Brian", "Wekesa", "M", date(1990, 1, 23), phone=new_phone(), key="brian")
    baraka = add_patient(None, "Baraka", "Wekesa", "M", date(2021, 9, 14), national_id=None, key="baraka")
    add_guardian(baraka, "Brian Wekesa", "father", brian["phone"], 1, brian)
    add_guardian(baraka, "Mary Nafula", "mother", new_phone(), 2)
    # Board and queue people (wireframe 02)
    kariuki = add_patient(None, "John", "Kariuki", "M", date(1987, 5, 30), phone=new_phone(), key="kariuki")
    patel = add_patient(None, "Kiran", "Patel", "F", date(1982, 11, 3), phone=new_phone(), key="patel")
    njeri = add_patient(None, "Peninah", "Njeri", "F", date(1995, 2, 17), phone=new_phone(), key="njeri")
    singh = add_patient(None, "Sukhdev", "Singh", "M", date(1959, 6, 9), phone=new_phone(), key="singh")
    achieng = add_patient(None, "Mary", "Achieng", "F", date(1985, 10, 12), phone=new_phone(), key="m_achieng")
    dkamau = add_patient(None, "David", "Kamau", "M", date(1998, 3, 4), phone=new_phone(), key="d_kamau")
    imani = add_patient(None, "Imani", "Chebet", "F", date(2022, 4, 27), national_id=None, key="imani")
    add_guardian(imani, "Sharon Chebet", "mother", new_phone(), 1)
    # Medical ward patients (wireframe 08)
    ward = [("Grace", "Atieno", "F", date(1968, 5, 11), 3, "Diabetes, foot ulcer", True),
            ("Peter", "Kamau", "M", date(1955, 2, 20), 1, "Pneumonia", True),
            ("Halima", "Yusuf", "F", date(1992, 8, 15), 2, "Malaria", True),
            ("Simon", "Kiptoo", "M", date(1981, 4, 2), 5, "Post-op, appendicectomy", True),
            ("Rose", "Njoki", "F", date(1960, 9, 9), 4, "Heart failure", False),
            ("Joseph", "Kiplagat", "M", date(1964, 12, 1), 2, "COPD flare", True)]
    ward_patients = []
    for i, (fn, ln, sex, dob, days_in, reason, consent) in enumerate(ward):
        bed_no = i + 1 if i < 5 else 7
        p = add_patient(None, fn, ln, sex, dob, phone=new_phone(), consent=consent, key=f"ward{bed_no}")
        ward_patients.append((p, bed_no, days_in, reason))

    # ===== Planted duplicates (10) and look-alikes that are NOT duplicates =====
    def planted(kind, a, b):
        D.planted.append(dict(a=a["hospital_number"], b=b["hospital_number"], names=[full(a), full(b)], kind=kind))

    planted("spelling variant, same DOB and phone, different allergy (demo)", moh, mo2)

    def pair(first_a, first_b, last_a, last_b, sex, dob, kind, same_phone=True, dob_b=None, child=False, allergy_b=None):
        phone = None if child else new_phone()
        a = add_patient(None, first_a, last_a, sex, dob, phone=phone, key=f"dupA-{first_a}-{last_a}")
        b = add_patient(None, first_b, last_b, sex, dob_b or dob, phone=phone if same_phone else (None if child else new_phone()),
                        source="migrated", national_id=None, allergies=[allergy_b] if allergy_b else [],
                        key=f"dupB-{first_b}-{last_b}")
        planted(kind, a, b)
        return a, b

    pair("Wanjiku", "Wanjiru", "Mwangi", "Mwangi", "F", date(1990, 6, 21), "spelling variant (Wanjiku/Wanjiru), same DOB and phone")
    pair("Brian", "Bryan", "Ochieng", "Ochieng", "M", date(1988, 9, 2), "spelling variant, same DOB and phone")
    pair("Catherine", "Katherine", "Wanjala", "Wanjala", "F", date(1979, 1, 30), "spelling variant, same DOB and phone", allergy_b="aspirin")
    pair("Abdirahman", "Abdirahman", "Hassan", "Hasan", "M", date(1983, 12, 5), "surname spelling, same DOB and phone")
    pair("Mwanaisha", "Mwanaisha", "Salim", "Saleem", "F", date(1993, 3, 14), "surname spelling, same DOB and phone")
    pair("Kipchumba", "Kipchumba", "Kiprotich", "Kiprotch", "M", date(1976, 7, 19), "typing error, same DOB and phone")
    pair("Harpreet", "Harprit", "Kaur", "Kaur", "F", date(1986, 10, 8), "spelling variant, same DOB, new phone number", same_phone=False)
    pair("Mwende", "Mwende", "Musyoka", "Musyoka", "F", date(1991, 4, 7), "same name and phone, DOB day and month swapped",
         dob_b=date(1991, 7, 4))
    na, nb = pair("Neema", "Neema", "Wafula", "Wafula", "F", date(2020, 2, 11), "child registered twice under the same guardian", child=True)
    nafula_phone = new_phone()
    add_guardian(na, "Ruth Nafula", "mother", nafula_phone, 1)
    add_guardian(nb, "Ruth Nafula", "mother", nafula_phone, 1)

    def not_dup(kind, a, b):
        D.not_duplicates.append(dict(a=a["hospital_number"], b=b["hospital_number"], names=[full(a), full(b)], kind=kind))

    sis_phone = new_phone()
    s1 = add_patient(None, "Achieng", "Odera", "F", date(1994, 5, 3), phone=sis_phone, key="sisA")
    s2 = add_patient(None, "Akinyi", "Odera", "F", date(1997, 11, 21), phone=sis_phone, key="sisB")
    not_dup("sisters sharing a phone (Achieng/Akinyi)", s1, s2)
    j1 = add_patient(None, "John", "Kamau", "M", date(1985, 8, 14), phone=new_phone(), key="johnA")
    j2 = add_patient(None, "John", "Kamau", "M", date(1962, 1, 6), phone=new_phone(), key="johnB")
    not_dup("same common name, different people", j1, j2)
    twin_phone = new_phone()
    tw_mum = add_patient(None, "Esther", "Mutuku", "F", date(1989, 3, 25), phone=twin_phone, key="twinmum")
    t1 = add_patient(None, "Peter", "Mutuku", "M", date(2018, 7, 7), national_id=None, key="twinA")
    t2 = add_patient(None, "Paul", "Mutuku", "M", date(2018, 7, 7), national_id=None, key="twinB")
    for t in (t1, t2):
        add_guardian(t, "Esther Mutuku", "mother", twin_phone, 1, tw_mum)
    not_dup("twins, same DOB and guardian", t1, t2)

    # ===== Random patients up to 150, 40 children, about 30 shared-phone families =====
    is_child = lambda p: (date(2026, 11, 30) - p["date_of_birth"]).days < 18 * 365  # noqa: E731
    shared = 2  # sisters, twin family already share phones
    while len(D.patients) < 150:
        children_now = sum(1 for p in D.patients if is_child(p))
        room = 150 - len(D.patients)
        comm = pick_community()
        lang = "sw" if rng.random() < 0.35 else "en"
        sex = rng.choice("FM")
        first, middle, last = make_name(comm, sex)
        dob = date(rng.randint(1945, 2004), rng.randint(1, 12), rng.randint(1, 28))
        source = "migrated" if rng.random() < 0.3 else "new"
        allergies = [rng.choice(ALLERGIES)] if rng.random() < 0.12 else []
        phone = new_phone()
        a = add_patient(None, first, last, sex, dob, middle=middle, phone=phone, lang=lang, allergies=allergies,
                        consent=rng.random() < 0.7, source=source)
        b = None
        if shared < 30 and room >= 2:  # second adult on the same phone: spouse or parent
            shared += 1
            sex_b = "M" if sex == "F" else "F"
            fb, mb, _ = make_name(comm, sex_b)
            lb = last if comm != "asian" else make_name(comm, sex_b)[2]
            b = add_patient(None, fb, lb, sex_b, date(dob.year + rng.randint(-6, 6), rng.randint(1, 12), rng.randint(1, 28)),
                            middle=mb, phone=phone, lang=lang, consent=rng.random() < 0.7, source=source)
        kids = rng.randint(1, 3) if rng.random() < 0.6 else 0
        for _ in range(kids):
            if children_now >= 40 or len(D.patients) >= 150:
                break
            ks = rng.choice("FM")
            kf, km, _ = make_name(comm, ks)
            kl = last if comm != "asian" else make_name(comm, ks)[2]
            kid = add_patient(None, kf, kl, ks, date(rng.randint(2011, 2025), rng.randint(1, 12), rng.randint(1, 28)),
                              middle=km, lang=lang, national_id=None, consent=rng.random() < 0.7)
            children_now += 1
            mum, dad = (a, b) if a["sex"] == "F" else (b, a)
            first_g = mum or dad
            add_guardian(kid, full(first_g), "mother" if first_g["sex"] == "F" else "father", first_g["phone"], 1, first_g)
            second = dad if first_g is mum else None
            if second:
                add_guardian(kid, full(second), "father", second["phone"], 2, second)
            elif rng.random() < 0.4:
                add_guardian(kid, " ".join(make_name(comm, "F")[::2]), "grandmother", new_phone(), 2)

    # ===== History: past visits with approved notes =====
    def past_visit(p, service, staff, when, vitals, note, orders=()):
        v = add_visit(p, svc[service], staff, when, vitals)
        add_note(v, "typed", "approved", final=note, approved_by=staff, approved_at=when + timedelta(minutes=20))
        for kind, detail, status in orders:
            add_order(v, kind, detail, status, when + timedelta(minutes=15))
        return v

    past_visit(moh, "GEN", OT, ts(date(2024, 2, 15), 10), {"bp": "152/96", "pulse": 80, "temp": 36.6, "weight": 86},
               short_note("Registration and blood pressure follow-up.", "Hypertension, known since 2021.", "Continue amlodipine 5 mg daily."),
               [("prescription", "Amlodipine 5 mg daily", "done")])
    v = past_visit(moh, "GEN", OT, ts(date(2026, 3, 10), 9, 30), {"bp": "146/92", "pulse": 78, "temp": 36.7, "weight": 85},
                   short_note("Routine review.", "Hypertension, fair control.", "Check kidney function. Continue amlodipine."),
                   [("lab", "U&E", "resulted")])
    D.results.append(dict(id=uid("result", "moh-ue-2026-03"), order_id=D.orders[-1]["id"], patient_id=moh["id"],
                          report={"test": "U&E", "summary": "Normal", "values": [
                              {"name": "Sodium", "value": 140, "unit": "mmol/L", "range": "135-145"},
                              {"name": "Potassium", "value": 4.1, "unit": "mmol/L", "range": "3.5-5.1"},
                              {"name": "Urea", "value": 5.2, "unit": "mmol/L", "range": "2.5-7.8"},
                              {"name": "Creatinine", "value": 88, "unit": "umol/L", "range": "62-106"}]},
                          abnormal=False, reported_by="Moses Kiprotich, Laboratory", reported_at=ts(date(2026, 3, 10), 14),
                          seen_by=OT, seen_at=ts(date(2026, 3, 11), 9)))
    past_visit(moh, "GEN", OT, ts(date(2026, 5, 14), 11), {"bp": "158/98", "pulse": 84, "temp": 36.8, "weight": 85},
               short_note("Headache.", "Tension headache. Hypertension.", "Paracetamol as needed. Review BP in 3 months."))
    past_visit(moh, "GEN", KA, ts(date(2026, 9, 2), 10, 30), {"bp": "150/94", "pulse": 82, "temp": 36.6, "weight": 84},
               short_note("Hypertension review.", "Hypertension.", "Continue amlodipine 5 mg daily."),
               [("prescription", "Amlodipine 5 mg daily", "ordered")])
    past_visit(mo2, "GEN", WA, ts(date(2019, 4, 8), 10), {"bp": "138/88", "pulse": 76},
               short_note("Sore throat.", "Tonsillitis. Rash after penicillin in the past.", "Azithromycin. Penicillin allergy recorded."))
    past_visit(mo2, "GEN", WA, ts(date(2019, 6, 3), 10), {"bp": "140/90", "pulse": 78},
               short_note("Follow-up.", "Recovered.", "No further action."))
    past_visit(fat, "MAT", WA, ts(date(2026, 11, 12), 10), {"bp": "118/76", "pulse": 80, "weight": 68},
               short_note("Antenatal check.", "Routine antenatal visit.", "Next visit in 4 weeks."))
    past_visit(ami, "PAED", KA, ts(date(2026, 11, 21), 9), {"temp": 37.9, "pulse": 110, "weight": 19},
               short_note("Cough and fever for 2 days.", "Upper respiratory tract infection.", "Paracetamol. Return if worse."))
    past_visit(lucy, "GEN", OT, ts(date(2026, 10, 26), 9), {"bp": "162/100", "pulse": 76, "weight": 79},
               short_note("BP review.", "Hypertension, not controlled.", "Add hydrochlorothiazide. Review in 4 weeks."),
               [("prescription", "Hydrochlorothiazide 25 mg daily", "ordered")])
    ann_visit = past_visit(ann, "GEN", OT, ts(d(-2), 10), {"bp": "112/72", "pulse": 92, "temp": 37.8, "weight": 61},
                           short_note("Burning on passing urine for 3 days.", "Urinary tract infection.",
                                      "Urine culture. Start ciprofloxacin. Review with result."),
                           [("lab", "Urine culture and sensitivity", "resulted"),
                            ("prescription", "Ciprofloxacin 500 mg twice daily for 3 days", "ordered")])
    culture_order = D.orders[-2]
    D.results.append(dict(id=uid("result", "ann-culture"), order_id=culture_order["id"], patient_id=ann["id"],
                          report={"specimen": "Urine", "status": "Final", "organism": "Escherichia coli",
                                  "cfu": "more than 100,000 CFU/mL", "sensitivities": [
                                      {"drug": "Nitrofurantoin", "result": "Sensitive"},
                                      {"drug": "Fosfomycin", "result": "Sensitive"},
                                      {"drug": "Gentamicin", "result": "Sensitive"},
                                      {"drug": "Ampicillin", "result": "Resistant"},
                                      {"drug": "Ciprofloxacin", "result": "Resistant"}]},
                          abnormal=True, reported_by="Moses Kiprotich, Laboratory", reported_at=ts(day, 7, 40)))
    # Random patients: about 60 past visits so "last visit" is filled in
    doctors = {"GEN": [OT, WA], "PAED": [KA], "MAT": [WA]}
    complaints = [("Cough for a week.", "Upper respiratory tract infection.", "Supportive care."),
                  ("Joint pains.", "Osteoarthritis.", "Paracetamol, exercise advice."),
                  ("Fever and headache.", "Malaria, test positive.", "Artemether-lumefantrine."),
                  ("Diabetes review.", "Type 2 diabetes.", "Continue metformin."),
                  ("Abdominal pain.", "Gastritis.", "Omeprazole for 2 weeks.")]
    for p in rng.sample(D.patients[40:], 60):
        service = "PAED" if is_child(p) else ("MAT" if p["sex"] == "F" and rng.random() < 0.2 else "GEN")
        when = ts(date(2026, rng.randint(1, 11), rng.randint(1, 25)), rng.randint(8, 16))
        c = rng.choice(complaints)
        past_visit(p, service, rng.choice(doctors[service]), when,
                   {"bp": f"{rng.randint(105, 150)}/{rng.randint(65, 95)}", "pulse": rng.randint(62, 100),
                    "temp": round(rng.uniform(36.2, 38.4), 1)}, short_note(*c))

    # ===== Today's appointments (wireframes 01, 02, 07) =====
    G, P, M_, C_, L, I = svc["GEN"], svc["PAED"], svc["MAT"], svc["CAS"], svc["LAB"], svc["IMG"]
    a_ann = add_appt(ann, G, OT, ts(day, 8), status="checked_in", checked_in=ts(day, 8, 50))
    a_lucy = add_appt(lucy, G, OT, ts(day, 8, 30), status="checked_in", checked_in=ts(day, 8, 39))
    a_moh = add_appt(moh, G, OT, ts(day, 9), status="in_service", channel="phone", checked_in=ts(day, 9, 2))
    a_brian = add_appt(brian, G, OT, ts(day, 9, 2), minutes=15, status="checked_in", channel="walk_in", checked_in=ts(day, 9, 2))
    add_appt(achieng, G, OT, ts(day, 10))
    add_appt(ami, P, KA, ts(day, 9), channel="whatsapp")
    add_appt(imani, P, KA, ts(day, 9, 30), status="requested")
    a_bar = add_appt(baraka, P, KA, ts(day, 10, 30), channel="whatsapp")
    add_appt(singh, I, None, ts(day, 9, 30), status="checked_in", channel="online", checked_in=ts(day, 9, 20))
    add_appt(njeri, L, None, ts(day, 9))
    add_appt(dkamau, L, None, ts(day, 10), status="no_show")
    add_appt(patel, L, None, ts(day, 8, 55), minutes=15, status="checked_in", channel="walk_in", checked_in=ts(day, 8, 55))
    add_appt(kariuki, C_, S("Dr Ali Hassan"), ts(day, 9, 18), minutes=60, status="checked_in", channel="walk_in",
             priority="emergency", checked_in=ts(day, 9, 18))
    # Fill the rest of the day; keep Otieno 9:30 and 10:30, Wambui 14:00, Kaur tomorrow 9:30,
    # Otieno tomorrow 8:00 and Wambui Wednesday 9:00 free (wireframes 01 and 02).
    keep_free = {(OT, ts(day, 9, 30)), (OT, ts(day, 10, 30)), (WA, ts(day, 14)), (KA, ts(d(1), 9, 30)),
                 (OT, ts(d(1), 8)), (WA, ts(d(2), 9))}
    adults = [p for p in D.patients[40:] if not is_child(p)]
    kids = [p for p in D.patients[40:] if is_child(p)]
    statuses_today = ["checked_in", "checked_in", "confirmed", "confirmed", "confirmed"]
    taken = {(a["staff_id"], a["starts_at"]) for a in D.appointments}
    for doc, service, pool, slots in [
        (WA, G, adults, [(day, 9), (day, 9, 30), (day, 10), (day, 11), (day, 11, 30), (day, 14, 30), (day, 15)]),
        (OT, G, adults, [(day, 11), (day, 11, 30), (day, 14), (day, 15)]),
        (KA, P, kids, [(day, 10), (day, 11), (day, 14), (d(1), 9), (d(1), 10)]),
        (WA, M_, [p for p in adults if p["sex"] == "F"], [(day, 12), (day, 16), (d(1), 11)]),
        (OT, G, adults, [(d(1), 8, 30), (d(1), 9), (d(2), 10), (d(3), 9)]),
        (WA, G, adults, [(d(2), 9, 30), (d(2), 11), (d(4), 10)]),
    ]:
        for s in slots:
            start = ts(*s)
            if (doc, start) in keep_free or (doc, start) in taken:
                continue
            taken.add((doc, start))
            early = start.date() == day and start.hour < 10
            status = rng.choice(statuses_today) if early else "confirmed"
            add_appt(rng.choice(pool), service, doc, start, status=status,
                     channel=rng.choice(["phone", "whatsapp", "online", "walk_in"]),
                     checked_in=start - timedelta(minutes=rng.randint(0, 15)) if status == "checked_in" else None)

    # ===== Booking requests (5): 3 Kiswahili, 2 English =====
    def request(minutes_ago_day, hh, mm, channel, lang, text, phone, parsed=None, patient=None, slot=None,
                status="new", handled=None, appt=None):
        D.requests.append(dict(id=uid("request", text), received_at=ts(day + timedelta(days=minutes_ago_day), hh, mm),
                               channel=channel, language=lang, raw_text=text, from_phone=phone, parsed=parsed,
                               matched_patient=patient["id"] if patient else None, suggested_slot=slot,
                               status=status, handled_by=handled, appointment_id=appt))

    request(0, 8, 12, "whatsapp", "sw", "Habari, nataka kumleta mtoto wangu kwa daktari wa watoto kesho asubuhi.",
            "0733908112", {"service": "PAED", "when": "tomorrow morning", "for": "child"}, ami, ts(d(1), 9, 30))
    request(0, 7, 55, "phone", "en", "Grace Atieno, diabetes clinic follow-up, any day this week. From the health camp list, not yet called back.",
            new_phone(), {"service": "GEN", "when": "any day this week", "for": "self", "note": "diabetes clinic follow-up"})
    request(0, 8, 30, "whatsapp", "sw", "Habari daktari, mama yangu ana kisukari na anahitaji kumwona daktari Jumatano mchana.",
            new_phone())
    request(0, 8, 47, "phone", "sw", "Naomba miadi ya kliniki ya wajawazito wiki hii. Nina mimba ya miezi sita.", new_phone())
    request(-2, 16, 5, "whatsapp", "en", "Hi, can I book my son Baraka for a check-up on Monday morning? He has a cough.",
            brian["phone"], {"service": "PAED", "when": "Monday morning", "for": "child"}, baraka, ts(day, 10, 30),
            status="confirmed", handled=WK, appt=a_bar["id"])

    # ===== Today's visits with triage vitals =====
    moh_visit = add_visit(moh, G, OT, ts(day, 9, 14), {"bp": "188/118", "pulse": 88, "temp": 36.8, "weight": 84,
                                                       "taken_by": "Sr. Lilian Achieng", "taken_at": ts(day, 9, 14).isoformat()},
                          appointment=a_moh["id"])
    for p, appt, vit in [(lucy, a_lucy, {"bp": "158/98", "pulse": 74, "temp": 36.5, "weight": 78}),
                         (brian, a_brian, {"bp": "124/80", "pulse": 96, "temp": 38.1, "weight": 72}),
                         (ann, a_ann, {"bp": "110/70", "pulse": 88, "temp": 37.4, "weight": 61})]:
        add_visit(p, G, OT, appt["checked_in_at"] + timedelta(minutes=8), dict(vit, taken_by="Sr. Lilian Achieng"), appointment=appt["id"])
    brian_visit = D.visits[-2]
    add_order(brian_visit, "lab", "Full blood count", "in_progress", ts(day, 9, 20))

    # ===== Medical ward: 7 of 8 beds (bed 6 filled by Mohammed later) =====
    med_bed = {b["label"]: b["id"] for b in beds if b["ward"] == "MED_WARD"}
    ward_docs = [OT, WA, OT, S("Dr Ali Hassan"), WA, OT]
    for i, (p, bed_no, days_in, reason) in enumerate(ward_patients):
        admitted = ts(d(1 - days_in), 15) if days_in > 1 else ts(d(-1), 22)
        v = add_visit(p, svc["MED_WARD"], ward_docs[i], admitted, {"bp": "130/84", "pulse": 86, "temp": 37.2})
        D.admissions.append(dict(id=uid("admission", p["id"]), patient_id=p["id"], visit_id=v["id"], ward_id=svc["MED_WARD"],
                                 bed_id=med_bed[f"Bed {bed_no}"], admitted_by=ward_docs[i], admitted_at=admitted,
                                 reason=reason, discharged_at=None))
        # Ward round visit by Sr. Achieng this morning
        if bed_no == 1:
            rv = add_visit(p, svc["MED_WARD"], ACH, ts(day, 7, 41), {"bp": "136/82", "pulse": 84, "temp": 37.0, "glucose": 9.8})
            note = dict(complaint="Ward round, day 3.", history="Type 2 diabetes with left foot ulcer.",
                        examination="Ulcer clean, less redness. Glucose 9.8.", assessment="Improving.",
                        plan="Continue dressing daily and IV antibiotics. Glucose before meals.", orders=[], gaps=[],
                        language_detected="en")
            add_note(rv, "audio", "approved", draft=note, final=note, transcript="(ward round recording, fictional)",
                     approved_by=ACH, approved_at=ts(day, 7, 48))
        elif bed_no == 2:
            rv = add_visit(p, svc["MED_WARD"], ACH, ts(day, 7, 52), {"bp": "128/78", "temp": 38.2, "spo2": 92})
            add_note(rv, "audio", "draft", transcript="(ward round recording, fictional)",
                     draft=dict(complaint="Ward round, day 1.", history="Admitted last night with pneumonia.",
                                examination="Temperature 38.2. Oxygen saturation 92% on air. Crackles right base.",
                                assessment="Community-acquired pneumonia, still febrile.",
                                plan="Continue IV ceftriaxone. Oxygen if saturation below 92%.",
                                orders=[], gaps=["Pulse not mentioned", "Respiratory rate not mentioned"],
                                language_detected="en"))
        elif bed_no == 3:
            add_visit(p, svc["MED_WARD"], S("Peter Ouma"), ts(day, 2), {"temp": 38.9, "pulse": 104, "bp": "110/68",
                                                                        "taken_at": ts(day, 2).isoformat()})
        elif bed_no == 4:
            pass  # for discharge today; no round yet
    # Maternity ward: three mothers admitted
    mat_bed = {b["label"]: b["id"] for b in beds if b["ward"] == "MAT_WARD"}
    mums = [p for p in adults if p["sex"] == "F" and 1985 <= p["date_of_birth"].year <= 2004][:3]
    for i, p in enumerate(mums):
        admitted = ts(d(-i), 6 + i * 3)
        v = add_visit(p, svc["MAT_WARD"], WA, admitted, {"bp": "120/78", "pulse": 84})
        D.admissions.append(dict(id=uid("admission", p["id"]), patient_id=p["id"], visit_id=v["id"], ward_id=svc["MAT_WARD"],
                                 bed_id=mat_bed[f"Bed {i + 1}"], admitted_by=WA, admitted_at=admitted,
                                 reason=["In labour", "Post-delivery care", "Raised blood pressure in pregnancy"][i],
                                 discharged_at=None))

    D.audit.append(dict(at=ts(day, 8, 40), staff_id=WK, action="view", table_name="patients", record_id=ami["id"],
                        detail="Viewed record GN-011203"))

    # ===== Afternoon: the rest of Mohammed's story =====
    if stage == "afternoon":
        a_moh["status"] = "done"
        transcript = ("Doctor: Habari Mohammed, I will record our talk so I can write the note. Is that okay?\n"
                      "Patient: Sawa, ni sawa.\n"
                      "Doctor: What brings you in today?\n"
                      "Patient: Kichwa kinauma tangu wiki iliyopita, especially mornings.\n"
                      "Doctor: Are you still taking the amlodipine every day?\n"
                      "Patient: Hapana, the tablets finished last week and I did not go back for more.\n"
                      "Doctor: Your blood pressure today is 188 over 118. That is very high.\n"
                      "Doctor: I want to admit you to the medical ward to watch your pressure, do a CT scan of the head to "
                      "rule out bleeding, restart the amlodipine and check your kidneys.\n"
                      "Patient: Sawa daktari.")
        draft = dict(complaint="Headache for one week, worse in the mornings.",
                     history="Known hypertension on amlodipine 5 mg daily. Missed doses last week after running out.",
                     examination="BP 188/118.",
                     assessment="Severe hypertension (188/118) with headache, after missed doses.",
                     plan="Admit to medical ward for BP monitoring. CT head to rule out bleeding. Restart amlodipine. Lab: kidney function.",
                     orders=[{"kind": "admission", "detail": "Medical ward"},
                             {"kind": "imaging", "detail": "CT head without contrast"},
                             {"kind": "lab", "detail": "U&E"}],
                     gaps=["Pulse not mentioned in recording"], language_detected="mixed")
        add_note(moh_visit, "audio", "approved", draft=draft, final=draft, transcript=transcript,
                 approved_by=OT, approved_at=ts(day, 11, 5))
        add_order(moh_visit, "admission", "Medical ward", "done", ts(day, 11, 5))
        ct = add_order(moh_visit, "imaging", "CT head without contrast", "resulted", ts(day, 11, 5))
        ue = add_order(moh_visit, "lab", "U&E", "resulted", ts(day, 11, 5))
        add_order(moh_visit, "prescription", "Amlodipine 5 mg daily (restart)", "ordered", ts(day, 11, 5))
        D.results.append(dict(id=uid("result", "moh-ct"), order_id=ct["id"], patient_id=moh["id"], abnormal=False,
                              reported_by="Dr Nelson Mutua, Radiologist", reported_at=ts(day, 11, 20), report={
                                  "exam": "CT head without contrast",
                                  "reason": "Headache for one week, BP 188/118. Requested by Dr Otieno.",
                                  "technique": "Axial slices from skull base to vertex, with coronal and sagittal reformats. No contrast.",
                                  "comparison": "None available.",
                                  "findings": "No bleeding inside the skull. No mass, no midline shift. Ventricles normal for age. "
                                              "Skull intact. Mild mucosal thickening in both maxillary sinuses.",
                                  "impression": "No acute abnormality inside the skull. Mild sinus changes, which may explain part of the headache."}))
        D.results.append(dict(id=uid("result", "moh-ue"), order_id=ue["id"], patient_id=moh["id"], abnormal=False,
                              reported_by="Moses Kiprotich, Laboratory", reported_at=ts(day, 11, 50), report={
                                  "test": "U&E", "summary": "Normal", "values": [
                                      {"name": "Sodium", "value": 139, "unit": "mmol/L", "range": "135-145"},
                                      {"name": "Potassium", "value": 4.3, "unit": "mmol/L", "range": "3.5-5.1"},
                                      {"name": "Urea", "value": 6.1, "unit": "mmol/L", "range": "2.5-7.8"},
                                      {"name": "Creatinine", "value": 96, "unit": "umol/L", "range": "62-106"}]}))
        D.admissions.append(dict(id=uid("admission", moh["id"], day.isoformat()), patient_id=moh["id"], visit_id=moh_visit["id"],
                                 ward_id=svc["MED_WARD"], bed_id=med_bed["Bed 6"], admitted_by=OT, admitted_at=ts(day, 12, 10),
                                 reason="Severe hypertension. BP checks every 2 hours.", discharged_at=None))
        add_audit(ts(day, 9, 4), WK, "link_duplicate", "possible_duplicates", None, "Linked GN-004512 and GN-009871")
        add_audit(ts(day, 11, 5), OT, "approve_note", "visit_notes", None, "Approved visit note for GN-004512")
        add_audit(ts(day, 12, 10), OT, "create", "admissions", None, "Admitted GN-004512 to Medical ward, bed 6")


def insert(cur, table, rows):
    if not rows:
        return
    cols = list(dict.fromkeys(c for r in rows for c in r))
    values = [tuple(Json(r.get(c)) if isinstance(r.get(c), dict) else r.get(c) for c in cols) for r in rows]
    execute_values(cur, f"insert into {table} ({', '.join(cols)}) values %s", values)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--day", default="2026-11-30", help="demo day (default Monday 30 Nov 2026, as in the wireframes)")
    ap.add_argument("--stage", choices=["morning", "afternoon"], default="afternoon")
    args = ap.parse_args()
    day = date.fromisoformat(args.day)

    conn = connect()
    with conn:
        with conn.cursor() as cur:
            cur.execute("select code, id from services")
            services = dict(cur.fetchall())
            cur.execute("select name, id from roles")
            roles = dict(cur.fetchall())
            cur.execute("select b.id, b.label, s.code from beds b join services s on s.id = b.ward_id")
            beds = [dict(id=i, label=l, ward=w) for i, l, w in cur.fetchall()]
            if len(services) < 9 or len(roles) < 6:
                raise SystemExit("Reference data missing: apply 002_seed_reference.sql first")

            build(day, args.stage, dict(services=services, roles=roles, beds=beds))

            # Keep staff logins across re-runs
            cur.execute("select id, full_name, user_id from staff where user_id is not null")
            logins = cur.fetchall()
            cur.execute(f"truncate {', '.join(SEEDED_TABLES)} restart identity cascade")

            insert(cur, "staff", D.staff)
            for sid, name, user in logins:
                cur.execute("update staff set user_id = %s where id = %s or (full_name = %s and user_id is null)",
                            (user, sid, name))
            insert(cur, "patients", D.patients)
            insert(cur, "guardians", D.guardians)
            insert(cur, "appointments", D.appointments)
            insert(cur, "booking_requests", D.requests)
            insert(cur, "visits", D.visits)
            insert(cur, "visit_notes", D.notes)
            insert(cur, "orders", D.orders)
            insert(cur, "results", D.results)
            insert(cur, "admissions", D.admissions)
            insert(cur, "shifts", D.shifts)
            insert(cur, "availability", D.availability)
            insert(cur, "audit_log", D.audit)

            # Mohammed and his old record: flagged at check-in 09:02, linked at 09:04 in the afternoon stage
            moh, mo2 = D.by_hn["GN-004512"]["id"], D.by_hn["GN-009871"]["id"]
            cur.execute("select score, reason from find_possible_duplicates(%s) where other_id = %s", (moh, mo2))
            score, reason = cur.fetchone()
            linked = args.stage == "afternoon"
            cur.execute("""insert into possible_duplicates (id, patient_a, patient_b, score, reason, status, decided_by, decided_at, decision_note)
                           values (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                        (uid("dup", "moh"), moh, mo2, score, reason, "same_person" if linked else "open",
                         D.staff_by_name["Wanjiru Kamau"]["id"] if linked else None,
                         ts(day, 9, 4) if linked else None,
                         "Patient confirmed his old file number GN-009871 and his 2019 visits." if linked else None))
            if linked:
                cur.execute("update audit_log set record_id = %s where action = 'link_duplicate'", (uid("dup", "moh"),))

    conn.close()
    (ROOT / "scripts" / "planted_duplicates.json").write_text(json.dumps(
        {"note": "Fictional test data. Pairs are hospital numbers.", "planted": D.planted,
         "not_duplicates": D.not_duplicates}, indent=2) + "\n")
    print(f"Seeded {len(D.patients)} patients, {len(D.staff)} staff, {len(D.shifts)} shifts "
          f"(stage {args.stage}, day {day}). Planted pairs saved to scripts/planted_duplicates.json")


if __name__ == "__main__":
    main()
