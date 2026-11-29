"use client";

import { useState } from "react";
import { Banner } from "@/components/layout/Banner";
import { Button } from "@/components/ui/button";
import { nurseCopy } from "./copy";
import { HANDOVER_ERRORS, type Handover, type HandoverError } from "./handover";

const isError = (value: unknown): value is HandoverError => (HANDOVER_ERRORS as readonly unknown[]).includes(value);

// F8 "Draft handover": Claude summarises today's approved notes; the nurse checks the
// draft on screen. Nothing is saved.
export function HandoverPanel({ locale }: { locale: string }) {
  const copy = nurseCopy(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<HandoverError | null>(null);
  const [handover, setHandover] = useState<Handover | null>(null);

  async function draft() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/handover", { method: "POST" });
      const body = await response.json().catch(() => null);
      if (response.ok && body?.handover) setHandover(body.handover);
      else setError(isError(body?.error) ? body.error : "failed");
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="handover-title" className="flex flex-col gap-3 border border-border bg-surface p-3 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <strong id="handover-title">{copy.handoverTitle}:</strong> {copy.handoverHint}
        </p>
        <Button variant="outline" onClick={draft} disabled={busy}>
          {busy ? copy.drafting : copy.draftHandover}
        </Button>
      </div>
      <div aria-live="polite" className="flex flex-col gap-3">
        {error && <Banner>{copy.errors[error]}</Banner>}
        {handover && !busy && (
          <>
            <Banner>{copy.handoverDraft}</Banner>
            {handover.ward_alerts.length > 0 && (
              <div className="flex flex-col gap-1 border border-danger p-3">
                <h3 className="font-semibold text-danger">{copy.wardAlerts}</h3>
                <ul className="list-disc pl-5">
                  {handover.ward_alerts.map((alert, i) => (
                    <li key={i}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}
            <ol className="flex flex-col gap-2">
              {handover.beds.map((bed, i) => (
                <li key={i} className="flex flex-col gap-1 border border-border p-3">
                  <strong>
                    {bed.bed} · {bed.patient}
                  </strong>
                  <p>{bed.summary}</p>
                  {bed.watch.length > 0 && (
                    <div>
                      <span className="font-semibold">{copy.watch}</span>
                      <ul className="list-disc pl-5">
                        {bed.watch.map((item, j) => (
                          <li key={j}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {bed.pending.length > 0 && (
                    <div>
                      <span className="font-semibold">{copy.pending}</span>
                      <ul className="list-disc pl-5">
                        {bed.pending.map((item, j) => (
                          <li key={j}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
