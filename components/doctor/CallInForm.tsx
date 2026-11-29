"use client";

import { useFormStatus } from "react-dom";
import { callIn } from "@/app/doctor/actions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Submit({ label, className }: { label: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(buttonVariants(), className)}>
      {label}
    </button>
  );
}

export function CallInForm({ appointmentId, label, className }: { appointmentId: string; label: string; className?: string }) {
  return (
    <form action={callIn}>
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <Submit label={label} className={className} />
    </form>
  );
}
