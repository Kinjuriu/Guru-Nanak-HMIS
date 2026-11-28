"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { decideDuplicate, type FormState } from "@/lib/front-desk/actions";
import { ErrorAlert } from "./ErrorAlert";
import { Field } from "./Field";

export function DecisionForm({ patientId, otherId }: { patientId: string; otherId: string }) {
  const t = useTranslations("frontDesk");
  const [state, action, pending] = useActionState<FormState, FormData>(decideDuplicate, undefined);
  const error = !pending ? state?.error : undefined;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="patient" value={patientId} />
      <input type="hidden" name="other" value={otherId} />
      {error && <ErrorAlert id="decision-error" message={t(`errors.${error}`)} />}
      <Field
        id="note"
        name="note"
        label={t("compare.confirmLabel")}
        required
        maxLength={500}
        invalid={error === "noteRequired"}
        describedBy="decision-error"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="same_person" disabled={pending}>
          {pending ? t("compare.pending") : t("compare.same")}
        </Button>
        <Button type="submit" name="decision" value="different_people" variant="outline" disabled={pending}>
          {t("compare.different")}
        </Button>
        <Button type="submit" name="decision" value="escalated" variant="outline" disabled={pending}>
          {t("compare.escalate")}
        </Button>
      </div>
      <p className="text-[13px] text-muted-foreground">{t("compare.keepNote")}</p>
    </form>
  );
}
