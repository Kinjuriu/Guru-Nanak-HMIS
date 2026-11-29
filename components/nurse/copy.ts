// F8 strings. Kept here because this screen may not edit messages/*.json; move them
// into a "nurse" namespace there when convenient.
const en = {
  title: "Ward round",
  demoNotice: "Demonstration mode has no patient data. Sign in with a staff account to use this screen.",
  occupancy: (ward: string, used: number, total: number) => `${ward} · ${used} of ${total} beds occupied`,
  seenCount: (n: number) => `${n} ${n === 1 ? "patient" : "patients"} seen today`,
  seen: "Seen today",
  seenAt: (time: string) => `Seen ${time}`,
  draft: "Draft waiting",
  draftDetail: "Draft note waiting for approval",
  notSeen: "Not seen",
  isNew: "New",
  day: (n: number) => `Day ${n}`,
  admittedAt: (time: string) => `Admitted ${time}`,
  noConsent: "Consent to record: no, use photo or typing",
  lastVitals: (time: string, values: string) => `Last vitals ${time}: ${values}`,
  empty: "Empty",
  noVisit: "No visit linked to this admission",
  handoverTitle: "Shift handover",
  handoverHint: "Claude can summarise every approved note from today's round into a handover list for the next nurse.",
  draftHandover: "Draft handover",
  drafting: "Drafting handover…",
  handoverDraft: "Draft for you to check. Read and correct it before you hand over.",
  watch: "Watch",
  pending: "Pending",
  wardAlerts: "Ward alerts",
  errors: {
    signIn: "Your session has ended. Sign in again.",
    noNotes: "There are no approved notes from today's round yet, so there is nothing to summarise.",
    declined: "Claude could not draft this handover. Please write it yourself.",
    claudeDown: "The handover service is not responding. Try again, or write the handover yourself.",
    failed: "Could not draft the handover. Try again, or write it yourself.",
  },
};

type Copy = typeof en;

const sw: Copy = {
  title: "Mzunguko wa wodi",
  demoNotice: "Hali ya maonyesho haina data ya wagonjwa. Ingia kwa akaunti ya mfanyakazi kutumia skrini hii.",
  occupancy: (ward, used, total) => `${ward} · vitanda ${used} kati ya ${total} vina wagonjwa`,
  seenCount: (n) => `Wagonjwa ${n} wameonwa leo`,
  seen: "Ameonwa leo",
  seenAt: (time) => `Ameonwa saa ${time}`,
  draft: "Rasimu inasubiri",
  draftDetail: "Rasimu ya maelezo inasubiri kuidhinishwa",
  notSeen: "Hajaonwa",
  isNew: "Mpya",
  day: (n) => `Siku ${n}`,
  admittedAt: (time) => `Amelazwa saa ${time}`,
  noConsent: "Idhini ya kurekodi: hapana, tumia picha au kuandika",
  lastVitals: (time, values) => `Vipimo vya mwisho saa ${time}: ${values}`,
  empty: "Wazi",
  noVisit: "Hakuna ziara iliyounganishwa na kulazwa huku",
  handoverTitle: "Makabidhiano ya zamu",
  handoverHint: "Claude anaweza kufupisha maelezo yote yaliyoidhinishwa leo kuwa orodha ya makabidhiano kwa muuguzi anayefuata.",
  draftHandover: "Andaa makabidhiano",
  drafting: "Inaandaa makabidhiano…",
  handoverDraft: "Rasimu ya kukagua. Isome na uirekebishe kabla ya kukabidhi.",
  watch: "Fuatilia",
  pending: "Yanasubiri",
  wardAlerts: "Tahadhari za wodi",
  errors: {
    signIn: "Muda wako umeisha. Ingia tena.",
    noNotes: "Bado hakuna maelezo yaliyoidhinishwa leo, kwa hivyo hakuna cha kufupisha.",
    declined: "Claude hakuweza kuandaa makabidhiano haya. Tafadhali yaandike mwenyewe.",
    claudeDown: "Huduma ya makabidhiano haijibu. Jaribu tena, au yaandike mwenyewe.",
    failed: "Imeshindikana kuandaa makabidhiano. Jaribu tena, au yaandike mwenyewe.",
  },
};

export function nurseCopy(locale: string): Copy {
  return locale === "sw" ? sw : en;
}
export type { Copy };
