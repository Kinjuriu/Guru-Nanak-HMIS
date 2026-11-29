import { fill, type Copy } from "./copy";

export interface ManageLink {
  key: string;
  href: string;
  count?: number;
  external?: boolean;
}

export function ManageLinks({ links, c }: { links: ManageLink[]; c: Copy }) {
  return (
    <nav aria-labelledby="manage-heading" className="flex flex-col gap-2">
      <h2 id="manage-heading" className="text-lg font-semibold">
        {c.manageTitle}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
        {links.map((l) => {
          const text = c.links[l.key];
          return (
            <li key={l.key}>
              <a
                href={l.href}
                {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="flex min-h-11 h-full flex-col gap-0.5 border border-border bg-surface px-3 py-2.5 no-underline hover:border-primary hover:bg-tint"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-2 font-semibold text-primary">
                  {text.title}
                  {l.count !== undefined && (
                    <span className="text-[13px] font-normal text-muted-foreground">
                      {fill(c.manageCount, { count: l.count })}
                    </span>
                  )}
                </span>
                <span className="text-[13px] text-muted-foreground">{text.help}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
