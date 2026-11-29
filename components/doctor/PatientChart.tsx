import type { ReactNode } from "react";
import type { PatientContext } from "@/app/api/visit-note/_lib/context";
import type { VisitExtras } from "@/app/doctor/queue";
import type { VisitSummary } from "@/app/visits/[visitId]/visit";
import { ageYears, formatDate, formatTime } from "@/lib/front-desk/format";
import type { Copy } from "./copy";

interface Props {
  visit: VisitSummary;
  context: PatientContext;
  extras: VisitExtras;
  locale: string;
  copy: Copy;
  action?: ReactNode;
}

function Vital({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="border border-border bg-surface p-2.5">
      <span className="text-muted-foreground">{label}</span>
      <br />
      <strong className="text-[17px]">{value ?? "–"}</strong>
    </div>
  );
}

export function PatientChart({ visit, context, extras, locale, copy, action }: Props) {
  const { patient } = visit;
  const vitals = context.triage_vitals;
  const reading = (key: string, unit = "") => {
    const value = vitals?.[key];
    return value === undefined || value === null || value === "" ? null : `${value}${unit}`;
  };
  const name = (n: { name_en: string; name_sw: string } | null) => (n ? (locale === "sw" ? n.name_sw : n.name_en) : "");

  return (
    <section aria-label={`${patient.first_name} ${patient.last_name}`} className="flex min-w-0 flex-[999_1_520px] flex-col gap-3">
      <div className="flex flex-wrap justify-between gap-2 border border-border bg-surface p-3.5">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold">
            {patient.first_name} {patient.last_name}
          </h1>
          <span className="text-[13px] text-muted-foreground">
            {patient.sex}, {ageYears(patient.date_of_birth, new Date(visit.startedAt))} · {patient.hospital_number} ·{" "}
            {copy.consent(patient.consent_recording)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {context.allergies.length > 0 ? (
            <span role="alert" className="border-2 border-danger px-2 py-1 text-[13px] font-semibold text-danger">
              {copy.allergies}: {context.allergies.join(", ")}
            </span>
          ) : (
            <span className="border border-border px-2 py-1 text-[13px] text-muted-foreground">{copy.noAllergies}</span>
          )}
          {action}
        </div>
      </div>

      {vitals ? (
        <>
          <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
            <Vital label={copy.bp} value={reading("bp")} />
            <Vital label={copy.pulse} value={reading("pulse")} />
            <Vital label={copy.temp} value={reading("temp", " °C")} />
            <Vital label={copy.weight} value={reading("weight", " kg")} />
          </div>
          <p className="text-xs text-muted-foreground">
            {copy.vitalsBy(extras.takenBy, extras.takenAt ? formatTime(new Date(extras.takenAt), locale) : null)}
          </p>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">{copy.noVitals}</p>
      )}

      <div className="grid gap-3 text-[13px] sm:grid-cols-2">
        <div className="flex flex-col gap-1 border border-border bg-surface p-3">
          <h2 className="font-semibold">{copy.conditions}</h2>
          {context.conditions.length ? context.conditions.map((c) => <span key={c}>{c}</span>) : <span className="text-muted-foreground">{copy.none}</span>}
          <h2 className="mt-1.5 font-semibold">{copy.medicines}</h2>
          {context.current_medicines.length ? (
            context.current_medicines.map((m) => <span key={m}>{m}</span>)
          ) : (
            <span className="text-muted-foreground">{copy.none}</span>
          )}
        </div>
        <div className="flex flex-col gap-1 border border-border bg-surface p-3">
          <h2 className="font-semibold">{copy.pastVisits}</h2>
          {extras.pastVisits.length ? (
            extras.pastVisits.map((v) => (
              <span key={v.id}>
                {[formatDate(v.startedAt, locale), v.summary ?? name(v.service), v.doctor].filter(Boolean).join(" · ")}
              </span>
            ))
          ) : (
            <span className="text-muted-foreground">{copy.none}</span>
          )}
        </div>
      </div>
    </section>
  );
}
