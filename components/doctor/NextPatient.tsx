"use client";

import { useState } from "react";
import { CallInForm } from "./CallInForm";

interface Props {
  appointmentId: string;
  name: string;
  detail: string;
  labels: { nextPatient: string; minimise: string; expand: string; callIn: string };
}

// Floating window for the longest-waiting patient, so the doctor can call them in
// without scrolling back to the queue.
export function NextPatient({ appointmentId, name, detail, labels }: Props) {
  const [open, setOpen] = useState(true);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={labels.expand}
        className="fixed right-6 bottom-6 z-20 min-h-11 border border-primary bg-surface px-3.5 text-[13px] font-semibold text-primary shadow-[0_4px_16px_rgba(27,36,48,0.18)] hover:bg-tint"
      >
        {labels.nextPatient}: {name}
      </button>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-6 bottom-6 z-20 flex w-[260px] flex-col gap-1.5 border border-primary bg-surface px-3.5 py-3 text-[13px] shadow-[0_4px_16px_rgba(27,36,48,0.18)]"
    >
      <div className="flex items-center justify-between text-muted-foreground">
        <span>{labels.nextPatient}</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={labels.minimise}
          className="-mr-2 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <span aria-hidden="true">_</span>
        </button>
      </div>
      <strong className="text-[15px]">{name}</strong>
      <span>{detail}</span>
      <CallInForm appointmentId={appointmentId} label={labels.callIn} className="h-11 w-full" />
    </div>
  );
}
