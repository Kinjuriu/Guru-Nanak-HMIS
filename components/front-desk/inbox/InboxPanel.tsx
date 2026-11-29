import { getTranslations } from "next-intl/server";
import { demoNow } from "@/lib/demo-clock";
import { formatDate, formatTime, nairobiDay } from "@/lib/front-desk/format";
import type { InboxRequest } from "@/lib/front-desk/requests-data";
import { CloseForm, ConfirmForm, ReadForm } from "./InboxForms";

export async function InboxPanel({ items, locale, serviceLabels }: { items: InboxRequest[]; locale: string; serviceLabels: Map<string, string> }) {
  const t = await getTranslations("frontDesk.inbox");
  const now = demoNow();
  const timeLabel = (value: string) =>
    /^\d{2}:\d{2}$/.test(value) ? t("atTime", { time: value }) : t(`time.${value as "morning" | "afternoon" | "evening" | "any"}`);

  return (
    <section aria-labelledby="inbox-heading" className="flex flex-col gap-3">
      <h2 id="inbox-heading" className="text-lg font-semibold">
        {t("title", { count: items.length })}
      </h2>
      {items.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}
      {items.map((r) => {
        const received = new Date(r.receivedAt);
        const when = nairobiDay(received) === nairobiDay(now) ? formatTime(received, locale) : `${formatDate(received, locale)} ${formatTime(received, locale)}`;
        const reading = r.reading;
        return (
          <article key={r.id} aria-labelledby={`req-${r.id}`} className="flex flex-col gap-2.5 border border-border bg-surface p-4 text-sm">
            <h3 id={`req-${r.id}`} className="font-semibold">
              {t(`channel.${r.channel as "phone" | "whatsapp" | "online"}`)} · {when} · {t(`language.${r.language}`)}
            </h3>
            {reading?.urgent && (
              <p role="alert" className="border border-danger bg-warning-bg px-3 py-2 font-semibold text-danger">
                {t("urgent")}
              </p>
            )}
            <blockquote className="border-l-4 border-border pl-3 whitespace-pre-line">{r.rawText}</blockquote>
            {r.fromPhone && <p className="text-muted-foreground">{t("from", { phone: r.fromPhone })}</p>}
            {!reading ? (
              <ReadForm requestId={r.id} />
            ) : (
              <>
                <div className="bg-tint px-3 py-2">
                  <strong>{t("readAs")}</strong>{" "}
                  {[
                    reading.service_code === "UNKNOWN" ? t("unknownService") : (serviceLabels.get(reading.service_code) ?? reading.service_code),
                    reading.preferred_day ? formatDate(reading.preferred_day, locale) : t("noDay"),
                    timeLabel(reading.preferred_time),
                    t(`forWhom.${reading.for_whom}`),
                    reading.patient_name,
                    reading.reason,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </div>
                {reading.confidence < 0.6 && <p className="text-warning">{t("unsure")}</p>}
                {r.candidates.length === 0 ? (
                  <p className="text-muted-foreground">{t("noMatch")}</p>
                ) : r.bookingNote ? (
                  <p className="text-muted-foreground">{t(`note.${r.bookingNote}`)}</p>
                ) : (
                  <ConfirmForm
                    requestId={r.id}
                    patients={r.candidates.map((c) => ({
                      id: c.id,
                      label: `${c.name} · ${c.hospitalNumber} · ${c.ownPhone ? t("ownNumber") : t("guardian", { relationship: c.relationship ?? "" })}${c.isChild ? ` · ${t("child")}` : ""}`,
                    }))}
                    preselectPatient={r.preselectPatient}
                    groups={r.slotGroups}
                    suggested={r.suggested}
                  />
                )}
              </>
            )}
            <CloseForm requestId={r.id} />
          </article>
        );
      })}
    </section>
  );
}
