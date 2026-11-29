import type { StaffGroup } from "@/app/admin/queries";
import { cn } from "@/lib/utils";
import { fill, type Copy } from "./copy";

export function StaffGroupNav({
  current,
  counts,
  c,
}: {
  current: StaffGroup;
  counts: Record<StaffGroup, number>;
  c: Copy;
}) {
  const groups = Object.keys(counts) as StaffGroup[];
  return (
    <nav aria-label={c.staffGroups}>
      <ul className="flex flex-wrap gap-2">
        {groups.map((g) => (
          <li key={g}>
            <a
              href={`/admin/staff/${g}`}
              aria-current={g === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center border px-3 text-sm no-underline pointer-fine:min-h-9",
                g === current
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "border-border bg-surface text-primary hover:bg-tint"
              )}
            >
              {fill(c.staffTitle, { group: c.links[g].title, count: counts[g] })}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
