import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { demoNow } from "@/lib/demo-clock";
import { ageYears, formatDate } from "@/lib/front-desk/format";
import { fullName, type ResultRow } from "@/lib/front-desk/types";

export async function ResultsTable({
  rows,
  phone,
  locale,
  linked,
  extra = {},
}: {
  rows: ResultRow[];
  phone: string;
  locale: string;
  linked: Map<string, string>;
  extra?: Record<string, string>;
}) {
  const t = await getTranslations("frontDesk.results");
  const now = demoNow();
  return (
    <Table className="min-w-[640px]">
      <TableHeader>
        <TableRow className="text-left">
          <TableHead>{t("name")}</TableHead>
          <TableHead>{t("number")}</TableHead>
          <TableHead>{t("sexBorn")}</TableHead>
          <TableHead>{t("link")}</TableHead>
          <TableHead>{t("lastVisit")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("open")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ patient, link, lastVisit }) => {
          const name = fullName(patient);
          const child = ageYears(patient.date_of_birth, now) < 18;
          const service = lastVisit ? (locale === "sw" ? lastVisit.serviceSw : lastVisit.serviceEn) : "";
          const note = linked.get(patient.id);
          return (
            <TableRow key={patient.id}>
              <TableCell className="font-semibold">
                {name}
                {note && <div className="text-xs font-normal text-muted-foreground">{t("linked", { number: note })}</div>}
              </TableCell>
              <TableCell>{patient.hospital_number}</TableCell>
              <TableCell>
                {patient.sex === "F" ? t("sexF") : t("sexM")}, {formatDate(patient.date_of_birth, locale)}
                {child ? ` (${t("child")})` : ""}
              </TableCell>
              <TableCell>
                {link.kind === "own" ? t("own") : t("guardian", { relationship: link.relationship })}
              </TableCell>
              <TableCell>
                {lastVisit ? `${formatDate(lastVisit.startsAt, locale)}, ${service}` : t("neverSeen")}
              </TableCell>
              <TableCell>
                <a
                  href={`/front-desk?${new URLSearchParams({ phone, patient: patient.id, ...extra }).toString()}`}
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
