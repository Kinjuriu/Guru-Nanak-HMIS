import type { Candidate, Hidden, Offer } from "@/app/staffing/cover/queries";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fill, type Copy } from "./copy";
import { CoverButton } from "./CoverButton";
import { pastLabel } from "./time";

const HIDDEN_NAMES = 6;
const capitalise = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export function CandidateTable({
  shiftId,
  candidates,
  offers,
  now,
  locale,
  c,
}: {
  shiftId: string;
  candidates: Candidate[];
  offers: Offer[];
  now: Date;
  locale: string;
  c: Copy;
}) {
  const asked = new Set(offers.map((o) => o.staffId));
  return (
    <div className="overflow-x-auto border border-border bg-surface">
      <Table className="min-w-[640px]">
        <TableHeader>
          <TableRow className="text-left">
            <TableHead>{c.name}</TableHead>
            <TableHead>{c.type}</TableHead>
            <TableHead>{c.qualification}</TableHead>
            <TableHead>{c.hours}</TableHead>
            <TableHead>{c.lastShift}</TableHead>
            <TableHead>
              <span className="sr-only">{c.action}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {candidates.map((p) => (
            <TableRow key={p.staffId}>
              <TableCell className="font-semibold">{p.fullName}</TableCell>
              <TableCell>{p.employmentType === "locum" ? c.locum : c.regular}</TableCell>
              <TableCell>{p.qualifications.map(capitalise).join(", ")}</TableCell>
              <TableCell>
                {p.employmentType === "locum"
                  ? c.available
                  : fill(c.hoursOf, { hours: p.hoursThisWeek, max: p.maxHours })}
              </TableCell>
              <TableCell>{p.lastShiftEnded ? pastLabel(p.lastShiftEnded, now, locale, c) : c.never}</TableCell>
              <TableCell>
                {asked.has(p.staffId) ? (
                  <span className="text-muted-foreground">{c.asked}</span>
                ) : (
                  <CoverButton
                    kind="ask"
                    shiftId={shiftId}
                    staffId={p.staffId}
                    label={c.ask}
                    variant={p.employmentType === "locum" ? "outline" : "default"}
                    errors={c.errors}
                    pendingLabel={c.pending}
                  />
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function HiddenLine({ hidden, c }: { hidden: Hidden[]; c: Copy }) {
  if (hidden.length === 0) return null;
  const reasons = {
    onShift: c.reasonOnShift,
    hours: c.reasonHours,
    licence: c.reasonLicence,
    locum: c.reasonLocum,
    other: c.reasonOther,
  };
  const names = hidden.slice(0, HIDDEN_NAMES).map((h) => `${h.fullName} (${reasons[h.reason]})`);
  if (hidden.length > HIDDEN_NAMES) names.push(`+${hidden.length - HIDDEN_NAMES}`);
  const list = names.join(", ");
  return (
    <p className="text-[13px] text-muted-foreground">
      {hidden.length === 1 ? fill(c.hiddenOne, { list }) : fill(c.hidden, { count: hidden.length, list })}
    </p>
  );
}

export function LicenceNote({ candidates, c }: { candidates: Candidate[]; c: Copy }) {
  // cover_candidates() already dropped expired licences; this states the earliest expiry year.
  const expiries = candidates.map((p) => p.licenceExpiry).filter((d): d is string => Boolean(d));
  if (candidates.length === 0) return null;
  return (
    <span className="text-[13px] text-muted-foreground">
      {expiries.length === candidates.length
        ? fill(c.licencesValid, { year: expiries.sort()[0].slice(0, 4) })
        : c.licencesChecked}
    </span>
  );
}
