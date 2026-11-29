import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Copy } from "./copy";

// The note itself is drafted and approved on the F3 and F4 screens.
export function NotePanel({ visitId, copy }: { visitId: string | null; copy: Copy }) {
  return (
    <aside
      aria-label={copy.todaysNote}
      className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 self-start border border-border bg-surface p-3.5 text-[13px]"
    >
      <h2 className="text-base font-semibold">{copy.todaysNote}</h2>
      {visitId ? (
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
