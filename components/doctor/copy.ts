// F7 strings. Kept here because this screen may not edit messages/*.json; move them
// into a "doctor" namespace there when convenient.
const en = {
  title: "My queue",
  demoNotice: "Demonstration mode has no patient data. Sign in with a staff account to use this screen.",
  waitingCount: (n: number) => `Waiting for me (${n})`,
  emptyQueue: "No patients are waiting for you.",
  inService: (m: number) => `In service · ${m} min`,
  waiting: (m: number) => `Waiting ${m} min`,
  noAllergies: "No known allergies",
  allergies: "Allergies",
  consent: (yes: boolean) => `Consent to record: ${yes ? "yes" : "no"}`,
  bp: "BP",
  pulse: "Pulse",
  temp: "Temp",
  weight: "Weight",
  vitalsBy: (who: string | null, at: string | null) =>
    `Vitals taken at triage${who ? ` by ${who}` : ""}${at ? `, ${at}` : ""}`,
  noVitals: "No triage vitals yet.",
  conditions: "Conditions",
  medicines: "Current medicines",
  pastVisits: "Past visits",
  none: "None recorded",
  noVisit: "Triage has not opened a visit for this patient yet, so there is no chart or note.",
  todaysNote: "Today's note",
  recordVisit: "Record visit",
  typeNote: "Type note",
  uploadPhoto: "Upload photo",
  noteHint: "Or record on your phone; the draft appears for review. Orders are added when you approve the note.",
  nextPatient: "Next patient",
  minimise: "Minimise",
  expand: "Show next patient",
  callIn: "Call in",
  callInError: "Could not call this patient in. They may already be in service or no longer checked in.",
  selectPatient: "Select a patient from the queue.",
};

type Copy = typeof en;

const sw: Copy = {
  title: "Foleni yangu",
  demoNotice: "Hali ya maonyesho haina data ya wagonjwa. Ingia kwa akaunti ya mfanyakazi kutumia skrini hii.",
  waitingCount: (n) => `Wananisubiri (${n})`,
  emptyQueue: "Hakuna mgonjwa anayekusubiri.",
  inService: (m) => `Anahudumiwa · dak ${m}`,
  waiting: (m) => `Anasubiri dak ${m}`,
  noAllergies: "Hakuna mzio unaojulikana",
  allergies: "Mzio",
  consent: (yes) => `Idhini ya kurekodi: ${yes ? "ndiyo" : "hapana"}`,
  bp: "BP",
  pulse: "Mapigo",
  temp: "Joto",
  weight: "Uzito",
  vitalsBy: (who, at) => `Vipimo vya awali${who ? ` na ${who}` : ""}${at ? `, ${at}` : ""}`,
  noVitals: "Bado hakuna vipimo vya awali.",
  conditions: "Magonjwa",
  medicines: "Dawa za sasa",
  pastVisits: "Ziara za awali",
  none: "Hakuna kilichorekodiwa",
  noVisit: "Ziara ya mgonjwa huyu bado haijafunguliwa, kwa hivyo hakuna chati wala maelezo.",
  todaysNote: "Maelezo ya leo",
  recordVisit: "Rekodi ziara",
  typeNote: "Andika maelezo",
  uploadPhoto: "Pakia picha",
  noteHint: "Au rekodi kwa simu yako; rasimu itaonekana ikaguliwe. Maagizo huongezwa unapoidhinisha maelezo.",
  nextPatient: "Mgonjwa anayefuata",
  minimise: "Punguza",
  expand: "Onyesha mgonjwa anayefuata",
  callIn: "Mwite",
  callInError: "Imeshindikana kumwita mgonjwa huyu. Huenda tayari anahudumiwa au hayupo tena kwenye foleni.",
  selectPatient: "Chagua mgonjwa kwenye foleni.",
};

export function doctorCopy(locale: string): Copy {
  return locale === "sw" ? sw : en;
}
export type { Copy };
