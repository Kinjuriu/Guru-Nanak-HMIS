"use client";

import { useActionState } from "react";
import { askToCover, confirmCover, offerToAll, type CoverState } from "@/app/staffing/cover/actions";
import { ErrorAlert } from "@/components/front-desk/ErrorAlert";
import { Button } from "@/components/ui/button";
import type { Copy } from "./copy";

const ACTIONS = { ask: askToCover, all: offerToAll, confirm: confirmCover };

export function CoverButton({
  kind,
  shiftId,
  staffId,
  label,
  variant = "default",
  errors,
  pendingLabel,
}: {
  kind: keyof typeof ACTIONS;
  shiftId: string;
  staffId?: string;
  label: string;
  variant?: "default" | "outline";
  errors: Copy["errors"];
  pendingLabel: string;
}) {
  const [state, action, pending] = useActionState<CoverState, FormData>(ACTIONS[kind], undefined);
  const error = !pending ? state?.error : undefined;
  const errorId = `cover-error-${kind}-${staffId ?? "all"}`;
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <input type="hidden" name="shift" value={shiftId} />
      {staffId && <input type="hidden" name="staff" value={staffId} />}
      {error && <ErrorAlert id={errorId} message={errors[error]} />}
      <Button type="submit" variant={variant} disabled={pending} aria-describedby={error ? errorId : undefined}>
        {pending ? pendingLabel : label}
      </Button>
    </form>
  );
}
