import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import type { Availability } from "@/lib/front-desk/availability";
import { formatTime, formatWeekday, nairobiDay } from "@/lib/front-desk/format";
import { fullName, type PatientRow } from "@/lib/front-desk/types";
import { BookingForm, WalkInForm } from "./BookingForms";
import { inputClass, labelClass } from "./styles";

export interface ServiceOption {
  id: string;
  label: string;
}

export async function BookingPanel({
  patient,
  phone,
  services,
  serviceId,
  availability,
  unavailable,
  preselect,
  now,
  locale,
}: {
  patient: PatientRow;
  phone: string;
  services: ServiceOption[];
  serviceId: string;
  availability: Availability;
  unavailable: boolean;
  preselect?: string;
  now: Date;
  locale: string;
}) {
  const t = await getTranslations("frontDesk");
  const today = nairobiDay(now);
  const slotLabel = (d: Date) =>
    `${nairobiDay(d) === today ? t("booking.today") : formatWeekday(d, locale)} ${formatTime(d, locale)}`;
  const groups = availability.doctors
    .map((doctor) => ({
      doctorId: doctor.id,
      name: doctor.name,
      slots: (availability.slots.get(doctor.id) ?? []).map((s) => ({
        value: `${doctor.id}|${s.startsAt.toISOString()}`,
        label: slotLabel(s.startsAt),
      })),
    }))
    .filter((g) => g.slots.length > 0);
  const context = { patientId: patient.id, phone, serviceId };

  return (
    <aside aria-label={t("booking.title", { name: fullName(patient) })} className="flex flex-col gap-3 border border-border bg-surface p-5 text-sm">
      <h2 className="text-lg font-semibold">{t("booking.title", { name: fullName(patient) })}</h2>
      <form method="get" action="/front-desk" className="flex flex-col gap-2">
        {phone && <input type="hidden" name="phone" value={phone} />}
        <input type="hidden" name="patient" value={patient.id} />
        <label htmlFor="service" className={labelClass}>
          {t("booking.service")}
        </label>
        <div className="flex gap-2">
          <select id="service" name="service" defaultValue={serviceId} className={`${inputClass} flex-1`}>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline">
            {t("booking.showSlots")}
          </Button>
        </div>
      </form>
      {unavailable ? (
        <p className="border border-warning-border bg-warning-bg px-3 py-2.5 text-warning">{t("booking.unavailable")}</p>
      ) : availability.doctors.length === 0 ? (
        <p>{t("booking.noDoctors")}</p>
      ) : groups.length === 0 ? (
        <p>{t("booking.noSlots")}</p>
      ) : (
        <BookingForm
          context={context}
          groups={groups}
          languageName={t(`languages.${patient.preferred_language}`)}
          preselect={preselect}
        />
      )}
      <WalkInForm context={context} doctors={availability.doctors} />
    </aside>
  );
}
