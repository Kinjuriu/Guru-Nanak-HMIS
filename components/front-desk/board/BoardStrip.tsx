import { getTranslations } from "next-intl/server";
import type { StripItem } from "@/lib/front-desk/board";

export async function BoardStrip({
  active,
  waiting,
  avgWait,
  list,
}: {
  active: number;
  waiting: number;
  avgWait: number | null;
  list: StripItem[];
}) {
  const t = await getTranslations("frontDesk.board");
  return (
    <section aria-label={t("stripLabel")} className="flex flex-col gap-3 border border-border bg-surface p-4">
      <dl className="flex flex-wrap gap-6">
        <div>
          <dt className="text-sm text-muted-foreground">{t("active")}</dt>
          <dd className="text-2xl font-semibold">{active}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("waiting")}</dt>
          <dd className="text-2xl font-semibold">{waiting}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{t("averageWait")}</dt>
          <dd className="text-2xl font-semibold">{avgWait === null ? "-" : t("minutes", { count: avgWait })}</dd>
        </div>
      </dl>
      {list.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {list.map((i) => (
            <li
              key={i.id}
              className={i.state === "emergency" ? "bg-warning-bg px-2.5 py-1.5 font-semibold text-danger" : "bg-tint px-2.5 py-1.5"}
            >
              {i.name} · {i.serviceName} · {t(`state.${i.state}`)}
              {i.minutes !== null ? ` · ${t("minutes", { count: i.minutes })}` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
