"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { registerChild, type RegisterState, type RegisterValues } from "@/lib/front-desk/actions";
import { ErrorAlert } from "./ErrorAlert";
import { Field } from "./Field";
import { labelClass } from "./styles";

export interface Prefill {
  name: string;
  relationship: string;
  phone: string;
  patientId: string | null;
}

export function RegisterChildForm({ prefill, maxDate }: { prefill: Prefill | null; maxDate: string }) {
  const t = useTranslations("frontDesk");
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerChild, undefined);
  const error = !pending ? state?.error : undefined;
  const matches = !pending ? state?.matches : undefined;
  const v: RegisterValues = state?.values ?? {
    childName: "",
    dateOfBirth: "",
    sex: "",
    g1Name: prefill?.name ?? "",
    g1Relationship: prefill?.relationship ?? "",
    g1Phone: prefill?.phone ?? "",
    g1PatientId: prefill?.patientId ?? "",
    g2Name: "",
    g2Relationship: "",
    g2Phone: "",
  };
  const bad = (...keys: string[]) => (error && keys.includes(error) ? true : false);
  const errorId = "register-error";

  return (
    <form action={action} className="flex flex-col gap-4 border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold">{t("register.title")}</h2>
      {error && <ErrorAlert id={errorId} message={t(`errors.${error}`)} />}
      <input type="hidden" name="g1PatientId" value={v.g1PatientId} />
      <Field id="childName" name="childName" label={t("register.childName")} required defaultValue={v.childName} invalid={bad("nameInvalid")} describedBy={errorId} />
      <Field id="dateOfBirth" name="dateOfBirth" type="date" max={maxDate} label={t("register.dateOfBirth")} required defaultValue={v.dateOfBirth} invalid={bad("dobInvalid", "dobAdult")} describedBy={errorId} />
      <fieldset className="flex flex-wrap gap-4" aria-describedby={bad("sexRequired") ? errorId : undefined}>
        <legend className={labelClass}>{t("register.sex")}</legend>
        {(["F", "M"] as const).map((sex) => (
          <label key={sex} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="sex" value={sex} required defaultChecked={v.sex === sex} />
            {sex === "F" ? t("register.female") : t("register.male")}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-3 border border-border p-3">
        <legend className="px-1 font-semibold">{t("register.guardian1")}</legend>
        <Field id="g1Name" name="g1Name" label={t("register.gName")} required defaultValue={v.g1Name} invalid={bad("guardianInvalid")} describedBy={errorId} />
        <Field id="g1Relationship" name="g1Relationship" label={t("register.gRelationship")} required defaultValue={v.g1Relationship} invalid={bad("guardianInvalid")} describedBy={errorId} />
        <Field id="g1Phone" name="g1Phone" type="tel" inputMode="tel" label={t("register.gPhone")} required defaultValue={v.g1Phone} invalid={bad("guardianInvalid")} describedBy={errorId} />
      </fieldset>
      <fieldset className="flex flex-col gap-3 border border-border p-3">
        <legend className="px-1 font-semibold">{t("register.guardian2")}</legend>
        <Field id="g2Name" name="g2Name" label={t("register.gName")} defaultValue={v.g2Name} invalid={bad("guardian2Partial", "guardian2Invalid")} describedBy={errorId} />
        <Field id="g2Relationship" name="g2Relationship" label={t("register.gRelationship")} defaultValue={v.g2Relationship} invalid={bad("guardian2Partial", "guardian2Invalid")} describedBy={errorId} />
        <Field id="g2Phone" name="g2Phone" type="tel" inputMode="tel" label={t("register.gPhone")} defaultValue={v.g2Phone} invalid={bad("guardian2Partial", "guardian2Invalid")} describedBy={errorId} />
      </fieldset>
      <p className="text-[13px] text-muted-foreground">{t("register.check")}</p>
      {matches && matches.length > 0 && (
        <div className="flex flex-col gap-3 border border-warning-border bg-warning-bg p-3 text-sm text-warning">
          <p className="font-semibold">{t("register.found")}</p>
          <ul className="flex flex-col gap-2">
            {matches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3">
                <span>
                  {m.name} · {m.hospitalNumber} · {m.dateOfBirth}
                </span>
                <a
                  href={`/front-desk?${new URLSearchParams({ phone: v.g1Phone, patient: m.id }).toString()}`}
                  className="font-semibold underline"
                  aria-label={t("children.openFor", { name: m.name })}
                >
                  {t("register.openExisting")}
                </a>
              </li>
            ))}
          </ul>
          <Field id="overrideNote" name="overrideNote" label={t("register.differentNote")} maxLength={500} invalid={bad("noteRequired")} describedBy={errorId} />
          <Button type="submit" name="override" value="1" variant="outline" disabled={pending}>
            {t("register.anyway")}
          </Button>
        </div>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? t("register.pending") : t("register.submit")}
      </Button>
    </form>
  );
}
