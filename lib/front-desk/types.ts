export interface PatientRow {
  id: string;
  hospital_number: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  sex: "F" | "M";
  date_of_birth: string;
  source: "new" | "migrated";
  preferred_language: "en" | "sw";
  allergies: string[];
  phone: string | null;
}

export interface PatientDetailRow extends PatientRow {
  national_id: string | null;
  created_at: string;
}

export const PATIENT_COLUMNS =
  "id, hospital_number, first_name, middle_name, last_name, sex, date_of_birth, source, preferred_language, allergies, phone";
export const PATIENT_DETAIL_COLUMNS = `${PATIENT_COLUMNS}, national_id, created_at`;

export function fullName(p: Pick<PatientRow, "first_name" | "middle_name" | "last_name">): string {
  return [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(" ");
}

export type LinkKind = { kind: "own" } | { kind: "guardian"; relationship: string };

export interface LastVisit {
  startsAt: string;
  serviceEn: string;
  serviceSw: string;
}

export interface ResultRow {
  patient: PatientRow;
  link: LinkKind;
  lastVisit: LastVisit | null;
}
