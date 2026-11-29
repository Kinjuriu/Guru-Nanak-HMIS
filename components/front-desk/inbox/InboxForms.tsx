"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  closeBookingRequest,
  confirmBookingRequest,
  readBookingRequest,
  type InboxState,
} from "@/lib/front-desk/request-actions";
import { ErrorAlert } from "../ErrorAlert";
import { labelClass } from "../styles";

export function ReadForm({ requestId }: { requestId: string }) {
  const t = useTranslations("frontDesk.inbox");
  const [state, action, pending] = useActionState<InboxState, FormData>(readBookingRequest, undefined);
  const error = !pending ? state?.error : undefined;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="request" value={requestId} />
      {error && <ErrorAlert id={`read-${requestId}`} message={t(`errors.${error}`)} />}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? t("reading") : t("read")}
      </Button>
    </form>
  );
}

export interface PatientChoice {
  id: string;
  label: string;
}

export interface SlotChoice {
  doctorId: string;
  name: string;
  slots: { value: string; label: string }[];
}

export function ConfirmForm({
  requestId,
  patients,
  preselectPatient,
  groups,
  suggested,
}: {
  requestId: string;
  patients: PatientChoice[];
  preselectPatient: string | null;
  groups: SlotChoice[];
  suggested: string | null;
}) {
  const t = useTranslations("frontDesk.inbox");
  const [state, action, pending] = useActionState<InboxState, FormData>(confirmBookingRequest, undefined);
  const error = !pending ? state?.error : undefined;
  const errorId = `confirm-${requestId}`;
  const radio = "peer sr-only";
  const chip =
    "inline-flex min-h-11 items-center border border-primary bg-surface px-3 text-sm text-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring";
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="request" value={requestId} />
      {error && <ErrorAlert id={errorId} message={t(`errors.${error}`)} />}
      <fieldset className="flex flex-col gap-1.5" aria-describedby={error ? errorId : undefined}>
        <legend className={labelClass}>{t("whichPatient")}</legend>
        {patients.map((p) => (
          <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="patient" value={p.id} required defaultChecked={p.id === preselectPatient} />
            {p.label}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-2" aria-describedby={error ? errorId : undefined}>
        <legend className={labelClass}>{t("whichSlot")}</legend>
        {groups.map((g) => (
          <div key={g.doctorId} className="flex flex-col gap-1">
            <strong className="text-sm">{g.name}</strong>
            <div className="flex flex-wrap gap-1.5">
              {g.slots.map((s) => (
                <label key={s.value} className="cursor-pointer">
                  <input type="radio" name="slot" value={s.value} required defaultChecked={s.value === suggested} className={radio} />
                  <span className={chip}>
                    {s.label}
                    {s.value === suggested ? ` · ${t("suggested")}` : ""}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </fieldset>
      <Button type="submit" disabled={pending}>
        {pending ? t("saving") : t("confirm")}
      </Button>
    </form>
  );
}

export function CloseForm({ requestId }: { requestId: string }) {
  const t = useTranslations("frontDesk.inbox");
  const [state, action, pending] = useActionState<InboxState, FormData>(closeBookingRequest, undefined);
  const error = !pending ? state?.error : undefined;
  const errorId = `close-${requestId}`;
  return (
    <form action={action} className="flex flex-col gap-2 border-t border-border-subtle pt-3">
      <input type="hidden" name="request" value={requestId} />
      {error && <ErrorAlert id={errorId} message={t(`errors.${error}`)} />}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="sure" value="yes" aria-describedby={error ? errorId : undefined} />
        {t("closeSure")}
      </label>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {t("close")}
      </Button>
    </form>
  );
}
