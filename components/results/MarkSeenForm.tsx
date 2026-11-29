"use client";

import { useFormStatus } from "react-dom";
import { markSeen } from "@/app/doctor/results/actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(buttonVariants(), "min-h-11 px-4 font-semibold")}>
      {label}
    </button>
  );
}

export function MarkSeenForm({ resultId, label }: { resultId: string; label: string }) {
  return (
    <form action={markSeen}>
      <input type="hidden" name="resultId" value={resultId} />
      <Submit label={label} />
    </form>
  );
}
