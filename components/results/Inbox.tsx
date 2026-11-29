import Link from "next/link";
import type { PendingItem, ResultItem } from "@/app/doctor/results/results";
import { formatTime } from "@/lib/front-desk/format";
import { cn } from "@/lib/utils";
import type { Copy } from "./copy";

export function statusLabel(item: ResultItem, copy: Copy): string {
  return item.report.status ?? (item.kind === "imaging" ? copy.reported : copy.final);
}

export function Inbox({
  results,
  pending,
  selectedId,
  locale,
  copy,
}: {
  results: ResultItem[];
  pending: PendingItem[];
  selectedId: string | null;
  locale: string;
  copy: Copy;
}) {
  const unseen = results.filter((r) => !r.seen);
  const seen = results.filter((r) => r.seen);

  const row = (item: ResultItem) => {
    const selected = item.id === selectedId;
    const flag = [item.abnormal ? copy.abnormal : copy.normal, item.seen ? copy.seen : copy.isNew].join(" · ");
    return (
      <Link
        key={item.id}
        href={`/doctor/results?result=${item.id}`}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex min-h-11 flex-col gap-0.5 p-2.5 text-foreground no-underline hover:border-primary",
          item.abnormal && !item.seen ? "border-2 border-danger" : selected ? "border border-primary" : "border border-border",
          selected ? "bg-tint" : "bg-surface",
          item.seen && "text-muted-foreground"
        )}
      >
        <strong className="text-foreground">{item.patient ? `${item.patient.first_name} ${item.patient.last_name}` : ""}</strong>
        <span>
          {item.test} · {statusLabel(item, copy)}
        </span>
        <span className={cn(item.abnormal && !item.seen && "font-semibold text-danger")}>{flag}</span>
      </Link>
    );
  };

  return (
    <aside aria-label={copy.inbox} className="flex min-w-0 flex-[1_1_240px] flex-col gap-2 text-[13px]">
      <h2 className="text-base font-semibold">{copy.inbox}</h2>
      {results.length === 0 && pending.length === 0 && <p className="text-muted-foreground">{copy.empty}</p>}
      {unseen.map(row)}
      {pending.map((p) => (
        <div key={p.orderId} className="flex flex-col gap-0.5 border border-border bg-surface p-2.5 text-muted-foreground">
          <strong className="text-foreground">{p.patientName}</strong>
          <span>{p.test}</span>
          <span>
            {p.kind === "lab" ? copy.inLab : copy.waitingReport} · {copy.ordered(formatTime(new Date(p.orderedAt), locale))}
          </span>
        </div>
      ))}
      {seen.map(row)}
    </aside>
  );
}
