import type { AuditEntry } from "@/app/admin/queries";
import { formatDate, formatTime, nairobiDay } from "@/lib/front-desk/format";
import type { Copy } from "./copy";

export function AuditList({ entries, now, locale, c }: { entries: AuditEntry[]; now: Date; locale: string; c: Copy }) {
  if (entries.length === 0) return <p className="text-muted-foreground">{c.auditEmpty}</p>;
  const today = nairobiDay(now);
  return (
    <ol className="flex flex-col">
      {entries.map((e) => {
        const at = new Date(e.at);
        const when = nairobiDay(at) === today ? formatTime(at, locale) : `${formatDate(at, locale)} ${formatTime(at, locale)}`;
        return (
          <li key={e.id} className="flex flex-col gap-0.5 border-b border-border-subtle py-2 last:border-0">
            <span className="text-muted-foreground">
              <time dateTime={e.at}>{when}</time> · {e.staffName ?? c.unknownStaff}
            </span>
            <span>{e.detail || `${e.action} ${e.table}`}</span>
          </li>
        );
      })}
    </ol>
  );
}
