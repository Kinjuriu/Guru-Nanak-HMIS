"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/front-desk/ErrorAlert";
import { cn } from "@/lib/utils";
import { APPROVE_REFUSALS, SECTIONS, type ApproveBody, type ApproveError, type Section } from "./note";
import { OrderChips, type AdmitChoice, type OrderChip, type Ward } from "./OrderChips";

// Text Claude writes when a section had nothing to go on (visit-note.md rules 6 and 9).
const EMPTY_MARKERS = ["Not discussed.", "Not stated by clinician."];

type FormError = ApproveError | "needSections" | "needBed";

export function DraftEditor({
  visitId,
  noteId,
  initial,
  gaps,
  orders,
  transcript,
  wards,
  defaultWardId,
  doneHref,
}: {
  visitId: string;
  noteId: string | null;
  initial: Record<Section, string>;
  gaps: string[];
  orders: OrderChip[];
  transcript: string | null;
  wards: Ward[];
  defaultWardId: string;
  doneHref: string | null;
}) {
  const t = useTranslations("notes.draft");
  const router = useRouter();
  const id = useId();
  const [sections, setSections] = useState(initial);
  const [chips, setChips] = useState(orders);
  const [admit, setAdmit] = useState<AdmitChoice>({ wardId: defaultWardId, bedId: "" });
  const [showTranscript, setShowTranscript] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  async function approve() {
    setError(null);
    if (!sections.complaint.trim() || !sections.assessment.trim()) {
      setError("needSections");
      return;
    }
    const ticked = chips.filter((c) => c.checked);
    const admission = ticked.find((c) => c.kind === "admission");
    if (admission && !admit.bedId) {
      setError("needBed");
      return;
    }
    const body: ApproveBody = {
      visitId,
      noteId,
      final: sections,
      orders: ticked.filter((c) => c.kind !== "admission").map(({ kind, detail }) => ({ kind, detail })),
      admission: admission ? { wardId: admit.wardId, bedId: admit.bedId, reason: admission.detail } : null,
    };
    setSaving(true);
    try {
      const res = await fetch("/api/visit-note/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data: { noteId?: string; error?: unknown } = await res.json().catch(() => ({}));
      if (res.ok && data.noteId) {
        router.replace(doneHref ?? `/visits/${visitId}/draft?note=${data.noteId}`);
        router.refresh();
        return;
      }
      const known = APPROVE_REFUSALS.find((r) => r === data.error);
      setError(known ?? "failed");
    } catch {
      setError("failed");
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-2.5 text-[13px]">
      {gaps.length > 0 && (
        <section aria-labelledby={`${id}-gaps`} className="border border-warning-border bg-warning-bg p-3">
          <h2 id={`${id}-gaps`} className="text-[12px] font-semibold tracking-wide text-warning uppercase">
            {t("checkTitle")}
          </h2>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-4">
            {gaps.map((gap) => (
              <li key={gap} className={gap.startsWith("Allergy clash:") ? "font-semibold text-danger" : "text-warning"}>
                {gap}
              </li>
            ))}
          </ul>
        </section>
      )}

      {SECTIONS.map((section) => {
        const value = sections[section];
        const flagged = !value.trim() || EMPTY_MARKERS.includes(value.trim());
        return (
          <div
            key={section}
            className={cn(
              "flex flex-col gap-1 border bg-surface px-3 py-2.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
              flagged ? "border-warning-border" : "border-border"
            )}
          >
            <label
              htmlFor={`${id}-${section}`}
              className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase"
            >
              {t(`sections.${section}`)}
            </label>
            <textarea
              id={`${id}-${section}`}
              value={value}
              rows={section === "complaint" ? 2 : 3}
              onChange={(e) => setSections({ ...sections, [section]: e.target.value })}
              className="field-sizing-content min-h-11 w-full resize-none bg-transparent text-[15px] leading-snug outline-none"
            />
          </div>
        );
      })}

      <OrderChips chips={chips} setChips={setChips} wards={wards} admit={admit} setAdmit={setAdmit} />

      {transcript && showTranscript && (
        <section aria-labelledby={`${id}-transcript`} className="border border-border bg-surface p-3">
          <h2 id={`${id}-transcript`} className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
            {t("transcript")}
          </h2>
          <p className="mt-1 whitespace-pre-wrap">{transcript}</p>
        </section>
      )}

      {error && (
        <ErrorAlert
          id={`${id}-error`}
          message={t(error === "needSections" || error === "needBed" ? error : `errors.${error}`)}
        />
      )}

      <div className="mt-2 flex flex-col gap-2">
        <Button type="button" onClick={approve} disabled={saving} className="h-12">
          {saving ? t("approving") : t("approve")}
        </Button>
        {transcript && (
          <Button
            type="button"
            variant="outline"
            aria-expanded={showTranscript}
            onClick={() => setShowTranscript(!showTranscript)}
          >
            {showTranscript ? t("hideTranscript") : t("showTranscript")}
          </Button>
        )}
      </div>
    </div>
  );
}
