import { getTranslations } from "next-intl/server";
import type { Cell, Column } from "@/lib/front-desk/board";
import { formatTime } from "@/lib/front-desk/format";

export async function BoardGrid({
  rows,
  columns,
  cells,
  locale,
}: {
  rows: Date[];
  columns: Column[];
  cells: Cell[][];
  locale: string;
}) {
  const t = await getTranslations("frontDesk.board");
  const header = (c: Column) => (c.doctorName ? `${c.serviceName} · ${c.doctorName}` : c.serviceName);
  return (
    <div className="w-full overflow-x-auto border border-border bg-surface">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="sr-only">{t("gridCaption")}</caption>
        <thead>
          <tr className="text-left">
            <th scope="col" className="w-20 border-b border-border px-3 py-2.5 font-medium text-muted-foreground">
              {t("time")}
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className="border-b border-border px-3 py-2.5 font-medium text-muted-foreground">
                {header(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => {
            const time = formatTime(row, locale);
            return (
              <tr key={row.toISOString()} className="border-b border-border-subtle align-top last:border-0">
                <th scope="row" className="px-3 py-2 text-left font-medium">
                  {time}
                </th>
                {columns.map((c, ci) => {
                  const cell = cells[r][ci];
                  return (
                    <td key={c.key} className="px-2 py-1.5">
                      {cell.kind === "appointments" &&
                        cell.items.map((a) => (
                          <div key={a.id} className={a.emergency ? "font-semibold text-danger" : ""}>
                            {a.patientName} · {t(`status.${a.status}`)}
                            {a.emergency ? ` · ${t("emergency")}` : ""}
                          </div>
                        ))}
                      {cell.kind === "busy" && <span className="text-muted-foreground">{t("busy")}</span>}
                      {cell.kind === "free" &&
                        (cell.bookable ? (
                          <a
                            href={`/front-desk?${new URLSearchParams({ service: cell.serviceId, slot: cell.slot }).toString()}`}
                            aria-label={t("bookFree", { time, doctor: c.doctorName ?? c.serviceName })}
                            className="flex min-h-11 items-center border border-dashed border-input px-2 font-medium"
                          >
                            {t("free")}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">{t("free")}</span>
                        ))}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
