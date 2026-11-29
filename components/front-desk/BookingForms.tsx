"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { bookAppointment, checkInWalkIn, type FormState } from "@/lib/front-desk/actions";
import { ErrorAlert } from "./ErrorAlert";
import { inputClass, labelClass } from "./styles";

export interface SlotGroup {
  doctorId: string;
  name: string;
  slots: { value: string; label: string }[];
}

interface Context {
  patientId: string;
  phone: string;
  serviceId: string;
}

function Hidden({ patientId, phone, serviceId }: Context) {
  return (
    <>
      <input type="hidden" name="patient" value={patientId} />
      <input type="hidden" name="phone" value={phone} />
      <input type="hidden" name="service" value={serviceId} />
    </>
  );
}

export function BookingForm({
  context,
  groups,
  languageName,
  preselect,
}: {
  context: Context;
  groups: SlotGroup[];
  languageName: string;
  preselect?: string;
}) {
  const t = useTranslations("frontDesk");
  const [state, action, pending] = useActionState<FormState, FormData>(bookAppointment, undefined);
  const error = !pending ? state?.error : undefined;
  return (
    <form action={action} className="flex flex-col gap-3">
      <Hidden {...context} />
      {error && <ErrorAlert id="book-error" message={t(`errors.${error}`)} />}
      <fieldset className="flex flex-col gap-2" aria-describedby={error ? "book-error" : undefined}>
        <legend className={labelClass}>{t("booking.slots")}</legend>
        {groups.map((group) => (
          <div key={group.doctorId} className="flex flex-col gap-1.5 border border-border p-2.5">
            <strong>{group.name}</strong>
            <div className="flex flex-wrap gap-1.5">
              {group.slots.map((slot) => (
                <label key={slot.value} className="cursor-pointer">
                  <input
                    type="radio"
                    name="slot"
                    value={slot.value}
                    defaultChecked={slot.value === preselect}
                    required
                    className="peer sr-only"
                  />
                  <span className="inline-flex min-h-11 items-center border border-primary bg-surface px-3 text-sm text-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                    {slot.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      <Button type="submit" disabled={pending}>
        {pending ? t("booking.pending") : t("booking.book", { language: languageName })}
      </Button>
    </form>
  );
}

export function WalkInForm({ context, doctors }: { context: Context; doctors: { id: string; name: string }[] }) {
  const t = useTranslations("frontDesk");
  const [state, action, pending] = useActionState<FormState, FormData>(checkInWalkIn, undefined);
  const error = !pending ? state?.error : undefined;
  return (
    <form action={action} className="flex flex-col gap-2">
      <Hidden {...context} />
      {error && <ErrorAlert id="walkin-error" message={t(`errors.${error}`)} />}
      <label htmlFor="walkin-doctor" className={labelClass}>
        {t("booking.walkInDoctor")}
      </label>
      <select id="walkin-doctor" name="doctor" className={inputClass} defaultValue="">
        <option value="">{t("booking.unassigned")}</option>
        {doctors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? t("booking.pending") : t("booking.walkIn")}
      </Button>
    </form>
  );
}
