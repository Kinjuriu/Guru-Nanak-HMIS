import { getTranslations } from "next-intl/server";
import { formatDate, maskNationalId } from "@/lib/front-desk/format";
import { fullName, type PatientDetailRow } from "@/lib/front-desk/types";

export async function DuplicateCompare({
  records,
  locale,
}: {
  records: { patient: PatientDetailRow; visits: number }[];
  locale: string;
}) {
  const t = await getTranslations("frontDesk.compare");
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {records.map(({ patient, visits }) => {
        const masked = maskNationalId(patient.national_id);
        const origin =
          patient.source === "migrated"
            ? t("imported")
            : t("registered", { year: new Date(patient.created_at).getUTCFullYear() });
        return (
          <section key={patient.id} aria-labelledby={`rec-${patient.id}`} className="flex flex-col gap-2 border border-border bg-surface p-4 text-sm">
            <h2 id={`rec-${patient.id}`} className="text-lg font-semibold">
              {fullName(patient)}
            </h2>
            <p className="text-muted-foreground">
              {patient.hospital_number} · {origin}
            </p>
            <dl className="flex flex-col gap-1">
              <div>
                <dt className="inline font-medium">{t("born")}: </dt>
                <dd className="inline">
                  {formatDate(patient.date_of_birth, locale)} · {patient.sex === "F" ? t("female") : t("male")}
                </dd>
              </div>
              <div>
                <dt className="inline font-medium">{t("phone")}: </dt>
                <dd className="inline">{patient.phone ?? t("notRecorded")}</dd>
              </div>
              <div>
                <dt className="inline font-medium">{t("nationalId")}: </dt>
                <dd className="inline">{masked ?? t("notRecorded")}</dd>
              </div>
              <div>
                <dt className="inline font-medium">{t("allergies")}: </dt>
                <dd className="inline font-semibold text-danger">
                  {patient.allergies.length > 0 ? patient.allergies.join(", ") : t("noAllergies")}
                </dd>
              </div>
            </dl>
            <p className="text-muted-foreground">{t("visits", { count: visits })}</p>
          </section>
        );
      })}
    </div>
  );
}
