import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ChildResult } from "@/lib/front-desk/children";
import { formatDate } from "@/lib/front-desk/format";
import { fullName } from "@/lib/front-desk/types";

export async function ChildResults({ items, phone, locale }: { items: ChildResult[]; phone: string; locale: string }) {
  const t = await getTranslations("frontDesk.children");
  return (
    <Table className="min-w-[560px]">
      <TableHeader>
        <TableRow className="text-left">
          <TableHead>{t("child")}</TableHead>
          <TableHead>{t("born")}</TableHead>
          <TableHead>{t("guardians")}</TableHead>
          <TableHead>{t("lastVisit")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("open")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map(({ child, guardians, lastVisit }) => {
          const name = fullName(child);
          const service = lastVisit ? (locale === "sw" ? lastVisit.serviceSw : lastVisit.serviceEn) : "";
          return (
            <TableRow key={child.id}>
              <TableCell className="font-semibold">{name}</TableCell>
              <TableCell>{formatDate(child.date_of_birth, locale)}</TableCell>
              <TableCell>
                {guardians.map((g) => (
                  <div key={g.position}>
                    {g.fullName} ({g.relationship})
                  </div>
                ))}
              </TableCell>
              <TableCell>{lastVisit ? `${formatDate(lastVisit.startsAt, locale)}, ${service}` : "-"}</TableCell>
              <TableCell>
                <a
                  href={`/front-desk?${new URLSearchParams({ phone, patient: child.id }).toString()}`}
                  aria-label={t("openFor", { name })}
                  className={buttonVariants({ size: "sm" })}
                >
                  {t("open")}
                </a>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
