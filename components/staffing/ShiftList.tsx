import type { ShiftRow } from "@/app/staffing/cover/queries";
import { formatTime } from "@/lib/front-desk/format";
import { cn } from "@/lib/utils";
import { fill, type Copy } from "./copy";
import { shiftWhen } from "./time";

const HOUR = 3_600_000;
const URGENT_HOURS = 12;

function urgency(shift: ShiftRow, now: Date, locale: string, c: Copy): { text: string; urgent: boolean } | null {
  const start = new Date(shift.starts_at);
  const hours = (start.getTime() - now.getTime()) / HOUR;
  if (hours <= 0) return { text: fill(c.started, { time: formatTime(start, locale) }), urgent: true };
  if (hours < 1) return { text: c.startsSoon, urgent: true };
  if (hours <= 24) return { text: fill(c.startsIn, { hours: Math.floor(hours) }), urgent: hours <= URGENT_HOURS };
  return null;
}

export function ShiftList({
  shifts,
  selectedId,
  now,
  locale,
  c,
}: {
  shifts: ShiftRow[];
  selectedId: string | null;
  now: Date;
  locale: string;
  c: Copy;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {shifts.map((shift) => {
        const due = urgency(shift, now, locale, c);
        const service = locale === "sw" ? shift.serviceSw : shift.serviceEn;
        const selected = shift.id === selectedId;
        const reason = [shift.absentName, shift.absent_reason].filter(Boolean).join(" · ");
        return (
          <li key={shift.id}>
            <a
              href={`/staffing/cover?shift=${shift.id}`}
              aria-current={selected ? "true" : undefined}
              className={cn(
                "flex min-h-11 flex-col gap-1 bg-surface p-3.5 text-sm text-foreground no-underline hover:bg-tint",
                due?.urgent ? "border-2 border-danger" : "border border-border",
                selected && !due?.urgent && "border-2 border-primary",
                selected && "outline outline-2 outline-offset-2 outline-primary"
              )}
            >
              <strong className="text-[15px]">
                {service} · {c.cadre[shift.required_cadre] ?? shift.required_cadre}
              </strong>
              <span>{shiftWhen(shift.starts_at, shift.ends_at, now, locale, c)}</span>
              {reason && <span className="text-muted-foreground">{reason}</span>}
              {shift.status === "offered" && <span className="text-muted-foreground">{c.offered}</span>}
              {due && <span className={cn("font-semibold", due.urgent && "text-danger")}>{due.text}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
