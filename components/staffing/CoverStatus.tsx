import type { Candidate, Offer, ShiftRow } from "@/app/staffing/cover/queries";
import { formatTime } from "@/lib/front-desk/format";
import { copyFor, fill, type Copy } from "./copy";
import { CoverButton } from "./CoverButton";
import { dayLabel } from "./time";

// Offers come from cover_offers, so the status survives a reload. No SMS gateway is
// wired up: the message is shown on screen as it would be sent.
export function CoverStatus({
  shift,
  offers,
  candidates,
  names,
  now,
  locale,
  c,
}: {
  shift: ShiftRow;
  offers: Offer[];
  candidates: Candidate[];
  names: Map<string, string>;
  now: Date;
  locale: string;
  c: Copy;
}) {
  if (offers.length === 0) {
    return (
      <div className="border border-border bg-surface p-3 text-[13px]">
        <strong>{c.statusTitle}</strong> {c.statusNone}
      </div>
    );
  }

  const byId = new Map(candidates.map((p) => [p.staffId, p]));
  const last = offers.at(-1)!;
  const time = formatTime(new Date(last.sentAt), locale);
  const nameOf = (id: string) => byId.get(id)?.fullName ?? names.get(id) ?? "";
  const start = new Date(shift.starts_at);
  // The SMS goes to staff in English, the hospital's working language.
  const sms = fill(c.smsText, {
    service: shift.serviceEn,
    day: dayLabel(start, now, "en", copyFor("en")).toLowerCase(),
    start: formatTime(start, "en"),
    end: formatTime(new Date(shift.ends_at), "en"),
  });
  const open = offers.filter((o) => o.response !== "declined");

  return (
    <section aria-labelledby="cover-status" className="flex flex-col gap-3 border border-border bg-surface p-3 text-[13px]">
      <p id="cover-status" role="status">
        <strong>{c.statusTitle}</strong>{" "}
        {offers.length === 1
          ? fill(c.statusSent, { name: nameOf(last.staffId), time })
          : fill(c.statusSentAll, { count: offers.length, time })}
      </p>
      <div className="flex flex-col gap-1 border-l-4 border-primary bg-background p-3">
        <h3 className="font-semibold">{c.smsHeading}</h3>
        <ul className="flex flex-col gap-0.5 text-muted-foreground">
          {offers.map((o) => {
            const phone = byId.get(o.staffId)?.phone;
            return (
              <li key={o.id}>
                {phone ? fill(c.smsTo, { name: nameOf(o.staffId), phone }) : fill(c.smsNoPhone, { name: nameOf(o.staffId) })}
              </li>
            );
          })}
        </ul>
        <p>{sms}</p>
      </div>
      {open.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground">{c.confirmHelp}</p>
          <ul className="flex flex-col gap-2">
            {open.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3">
                <span className="min-w-48 font-semibold">{nameOf(o.staffId)}</span>
                <CoverButton
                  kind="confirm"
                  shiftId={shift.id}
                  staffId={o.staffId}
                  label={c.confirm}
                  errors={c.errors}
                  pendingLabel={c.pending}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

