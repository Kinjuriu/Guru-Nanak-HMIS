import type { WardBed } from "@/app/nurse/ward";
import { formatDate, formatTime, nairobiDay } from "@/lib/front-desk/format";
import { cn } from "@/lib/utils";
import type { Copy } from "./copy";

const VITAL_LABELS: Record<string, string> = { bp: "BP", temp: "temp", pulse: "pulse", spo2: "SpO2", glucose: "glucose", weight: "weight" };

function vitalsSummary(values: Record<string, unknown>) {
  return Object.entries(values)
    .filter(([k]) => k !== "taken_by" && k !== "taken_at")
    .map(([k, v]) => `${VITAL_LABELS[k] ?? k} ${v}`)
    .join(", ");
}

// One bed on the ward round (wireframe 08). Occupied beds link to the F3 record screen
// for the admission's visit; empty beds are dashed.
export function BedCard({ bed, today, locale, copy }: { bed: WardBed; today: string; locale: string; copy: Copy }) {
  if (!bed.patient) {
    return (
      <div className="flex min-h-[92px] flex-col justify-center gap-1 border border-dashed border-input p-3 text-[13px] text-muted-foreground">
        <strong className="text-foreground">{bed.label}</strong>
        <span>{copy.empty}</span>
      </div>
    );
  }

  const { patient } = bed;
  const time = (iso: string) => formatTime(new Date(iso), locale);
  // Earlier days show the date too, so old readings never look like today's.
  const when = (iso: string) => (nairobiDay(new Date(iso)) === today ? time(iso) : `${formatDate(iso, locale)} ${time(iso)}`);
  const badge = bed.isNew ? (
    <span className="font-semibold">{copy.isNew}</span>
  ) : bed.status === "seen" ? (
    <span className="font-semibold text-success">{bed.seenAt ? copy.seenAt(time(bed.seenAt)) : copy.seen}</span>
  ) : bed.status === "draft" ? (
    <span className="font-semibold text-warning">{copy.draft}</span>
  ) : (
    <span className="text-muted-foreground">{copy.notSeen}</span>
  );

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <strong>
          {bed.label} · {patient.name}
        </strong>
        {badge}
      </div>
      <span>
        {patient.sex}, {patient.age} · {bed.isNew && bed.admittedAt ? copy.admittedAt(time(bed.admittedAt)) : copy.day(bed.dayOfStay!)}
        {bed.reason ? ` · ${bed.reason}` : ""}
      </span>
      {bed.isNew && bed.status !== "notSeen" && (
        <span className={bed.status === "seen" ? "text-success" : "text-warning"}>
          {bed.status === "seen" ? copy.seen : copy.draftDetail}
        </span>
      )}
      {!bed.isNew && bed.status === "draft" && <span className="text-warning">{copy.draftDetail}</span>}
      {bed.lastVitals && (
        <span className="text-muted-foreground">{copy.lastVitals(when(bed.lastVitals.at), vitalsSummary(bed.lastVitals.values))}</span>
      )}
      {!patient.consentRecording && <span className="text-muted-foreground">{copy.noConsent}</span>}
    </>
  );

  const box = cn(
    "flex min-h-[92px] flex-col gap-1 border p-3 text-[13px] text-foreground",
    bed.isNew ? "border-primary bg-tint" : "border-border bg-surface"
  );

  return bed.visitId ? (
    <a
      href={`/visits/${bed.visitId}/record`}
      className={cn(box, "no-underline hover:border-primary focus-visible:outline-2 focus-visible:outline-ring")}
    >
      {body}
    </a>
  ) : (
    <div className={box}>
      {body}
      <span className="text-muted-foreground">{copy.noVisit}</span>
    </div>
  );
}
