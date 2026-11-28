import { getTranslations } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import en from "@/messages/en.json";
import sw from "@/messages/sw.json";
import { formatDate, formatTime } from "@/lib/front-desk/format";

// The SMS goes to the patient, so it uses their language, not the staff UI language.
const SMS_TEMPLATES = { en: en.frontDesk.sms.confirmed, sw: sw.frontDesk.sms.confirmed };

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}

export interface ConfirmationData {
  kind: "booked" | "checkedIn";
  startsAt: string;
  serviceEn: string;
  serviceSw: string;
  doctor: string | null;
  patientLanguage: "en" | "sw";
  smsEnabled: boolean;
  smsPhone: string | null;
}

export async function Confirmation({ data, locale }: { data: ConfirmationData; locale: string }) {
  const t = await getTranslations("frontDesk.booked");
  const start = new Date(data.startsAt);
  const service = locale === "sw" ? data.serviceSw : data.serviceEn;

  if (data.kind === "checkedIn") {
    return <Banner variant="success">{t("checkedIn", { service })}</Banner>;
  }

  const text = fill(SMS_TEMPLATES[data.patientLanguage], {
    service: data.patientLanguage === "sw" ? data.serviceSw : data.serviceEn,
    doctor: data.doctor ?? "",
    date: formatDate(start, data.patientLanguage),
    time: formatTime(start, data.patientLanguage),
  });

  return (
    <div className="flex flex-col gap-3">
      <Banner variant="success">
        {t("confirmed", {
          service,
          doctor: data.doctor ?? "",
          date: formatDate(start, locale),
          time: formatTime(start, locale),
        })}
      </Banner>
      <section aria-labelledby="sms-heading" className="flex flex-col gap-1 border border-border bg-surface p-3 text-sm">
        <h3 id="sms-heading" className="font-semibold">
          {t("smsHeading")}
        </h3>
        {!data.smsEnabled ? (
          <p>{t("smsOff")}</p>
        ) : data.smsPhone ? (
          <>
            <p className="text-muted-foreground">{t("smsTo", { phone: data.smsPhone })}</p>
            <p>{text}</p>
          </>
        ) : (
          <p>{t("smsNoPhone")}</p>
        )}
      </section>
    </div>
  );
}
