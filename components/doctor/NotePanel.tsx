import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Copy } from "./copy";

export interface ApprovedSummary {
  href: string;
  time: string | null;
  assessment: string;
  orders: string[];
  admission: string | null;
}

// The note itself is drafted and approved on the F3 and F4 screens. Once approved,
// the panel shows what the note decided instead of the note actions.
export function NotePanel({
  visitId,
  approved,
  copy,
}: {
  visitId: string | null;
  approved: ApprovedSummary | null;
  copy: Copy;
}) {
  return (
    <aside
      aria-label={copy.todaysNote}
      className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 self-start border border-border bg-surface p-3.5 text-[13px]"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{copy.todaysNote}</h2>
        {visitId && approved && (
          <a href={approved.href} className="text-[12px] text-primary underline underline-offset-2">
            {copy.viewNote}
          </a>
        )}
      </div>
      {visitId && approved ? (
        <div className="flex flex-col gap-2">
          {approved.time && <p className="font-semibold text-success">{copy.noteApprovedAt(approved.time)}</p>}
          {approved.assessment && <p>{approved.assessment}</p>}
          {(approved.orders.length > 0 || approved.admission) && (
            <ul className="flex flex-col gap-1">
              {approved.orders.map((order, i) => (
                <li key={i} className="border border-border px-2.5 py-1.5">
                  {order}
                </li>
              ))}
              {approved.admission && <li className="border border-border px-2.5 py-1.5">{approved.admission}</li>}
            </ul>
          )}
        </div>
      ) : visitId ? (
        <>
          <div className="flex flex-col gap-2">
            <a href={`/visits/${visitId}/record`} className={cn(buttonVariants(), "w-full bg-danger hover:bg-danger/90")}>
              {copy.recordVisit}
            </a>
            <a href={`/visits/${visitId}/record`} className={cn(buttonVariants({ variant: "outline" }), "w-full font-normal")}>
              {copy.uploadPhoto}
            </a>
            <a href={`/visits/${visitId}/draft`} className={cn(buttonVariants({ variant: "outline" }), "w-full font-normal")}>
              {copy.typeNote}
            </a>
          </div>
          <p className="text-muted-foreground">{copy.noteHint}</p>
        </>
      ) : (
        <p className="text-muted-foreground">{copy.noVisit}</p>
      )}
    </aside>
  );
}
