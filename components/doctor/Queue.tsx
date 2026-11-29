import Link from "next/link";
import type { QueueItem } from "@/app/doctor/queue";
import { cn } from "@/lib/utils";
import type { Copy } from "./copy";

export function Queue({ items, selectedId, copy }: { items: QueueItem[]; selectedId: string | null; copy: Copy }) {
  return (
    <aside aria-label={copy.title} className="flex min-w-0 flex-[1_1_220px] flex-col gap-2 text-[13px]">
      <h2 className="text-base font-semibold">{copy.waitingCount(items.length)}</h2>
      {items.length === 0 && <p className="text-muted-foreground">{copy.emptyQueue}</p>}
      {items.map((item) => {
        const selected = item.appointmentId === selectedId;
        return (
          <Link
            key={item.appointmentId}
            href={`/doctor?appointment=${item.appointmentId}`}
            aria-current={selected ? "true" : undefined}
            className={cn(
              "flex min-h-11 flex-col gap-0.5 border p-2.5 text-foreground no-underline hover:border-primary",
              selected ? "border-primary bg-tint" : "border-border bg-surface"
            )}
          >
            <strong>{item.name}</strong>
            <span>{item.status === "in_service" ? copy.inService(item.waitMinutes) : copy.waiting(item.waitMinutes)}</span>
          </Link>
        );
      })}
    </aside>
  );
}
