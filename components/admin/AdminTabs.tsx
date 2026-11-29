import { cn } from "@/lib/utils";
import type { Copy } from "./copy";

export function AdminTabs({ current, c }: { current: "users" | "staff" | "patients" | "roles"; c: Copy }) {
  const tabs = [
    { key: "users", href: "/admin", label: c.tabUsers },
    { key: "staff", href: "/admin/staff/all", label: c.tabStaff },
    { key: "patients", href: "/admin/patients", label: c.tabPatients },
    { key: "roles", href: "/admin/roles", label: c.tabRoles },
  ] as const;
  return (
    <nav aria-label={c.tabs} className="flex flex-wrap gap-1 border-b border-border">
      {tabs.map((t) => (
        <a
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-medium no-underline",
            t.key === current
              ? "border-primary font-semibold text-foreground"
              : "border-transparent text-primary hover:border-border"
          )}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}
