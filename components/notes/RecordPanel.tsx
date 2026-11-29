"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { ErrorAlert } from "@/components/front-desk/ErrorAlert";
import { cn } from "@/lib/utils";
import { DraftingState } from "./DraftingState";

// Error codes returned by /api/visit-note/draft and /from-photo, plus the browser's own.
const SERVER_ERRORS = ["whisperDown", "notHeard", "declined", "claudeDown", "badPhoto", "noConsent", "failed"] as const;
export type ServerDraftError = (typeof SERVER_ERRORS)[number];
type DraftError = ServerDraftError | "micBlocked" | "notSupported";

const isServerError = (value: unknown): value is ServerDraftError =>
  (SERVER_ERRORS as readonly unknown[]).includes(value);

type Phase = "idle" | "recording" | "drafting";

const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
const PHOTO_MAX_SIDE = 2000;

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// Phone photos are often 4 to 8 MB. Shrink to a JPEG Claude accepts; this also turns
// iPhone HEIC into JPEG. If the browser cannot decode it, send the file as it is.
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.85)
    );
  } catch {
    return file;
  }
}

export function RecordPanel({ visitId, consent }: { visitId: string; consent: boolean }) {
  const t = useTranslations("notes");
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<DraftError | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);

  const stopTracks = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };

  // Release the microphone if the doctor leaves mid-recording.
  useEffect(() => stopTracks, []);

  async function send(url: string, body: FormData) {
    setPhase("drafting");
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", body });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data: { noteId?: string; error?: unknown } = await res.json().catch(() => ({}));
      if (res.ok && data.noteId) {
        router.push(`/visits/${visitId}/draft?note=${data.noteId}`);
        return;
      }
      setError(isServerError(data.error) ? data.error : "failed");
    } catch {
      setError("failed");
    }
    setPhase("idle");
  }

  async function start() {
    setError(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("notSupported");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("micBlocked");
      return;
    }
    const mimeType = AUDIO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      stopTracks();
      const audio = new Blob(chunks, { type: rec.mimeType });
      const body = new FormData();
      body.append("visitId", visitId);
      body.append("file", audio, rec.mimeType.includes("mp4") ? "visit.mp4" : "visit.webm");
      void send("/api/visit-note/draft", body);
    };
    recorder.current = rec;
    rec.start(1000);
    const startedAt = Date.now();
    setElapsed(0);
    timer.current = window.setInterval(() => setElapsed(Date.now() - startedAt), 500);
    setPhase("recording");
  }

  function stop() {
    recorder.current?.stop();
    recorder.current = null;
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const body = new FormData();
    body.append("visitId", visitId);
    body.append("file", await shrinkPhoto(file), "notes.jpg");
    void send("/api/visit-note/from-photo", body);
  }

  if (phase === "drafting") return <DraftingState />;

  const recording = phase === "recording";
  const photoInput = (
    <label className={cn(buttonVariants({ variant: "outline" }), "h-12 w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring")}>
      {consent ? t("record.photoAlt") : t("record.photo")}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onPhoto}
        className="sr-only"
      />
    </label>
  );

  return (
    <div className="flex flex-1 flex-col gap-3.5">
      {error && (
        <div className="flex flex-col gap-2">
          <ErrorAlert id="draft-error" message={t(error === "micBlocked" || error === "notSupported" ? `record.${error}` : `errors.${error}`)} />
          <a href={`/visits/${visitId}/draft`} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
            {t("record.typeInstead")}
          </a>
        </div>
      )}

      {consent && (
        <div className="flex flex-col items-center gap-3 py-5">
          <span
            role="timer"
            aria-label={t("record.timer")}
            className="text-[32px] font-medium tabular-nums"
          >
            {clock(elapsed)}
          </span>
          {recording && <span className="text-[13px] font-semibold text-danger">{t("record.recording")}</span>}
          <button
            type="button"
            onClick={recording ? stop : start}
            aria-label={recording ? t("record.stop") : t("record.start")}
            className={cn(
              "flex size-22 items-center justify-center rounded-full",
              recording ? "bg-danger" : "bg-primary hover:bg-primary-hover"
            )}
          >
            <span aria-hidden="true" className={cn("block size-7 bg-white", !recording && "rounded-full")} />
          </button>
          <span className="text-[13px] text-muted-foreground">
            {recording ? t("record.stopHint") : t("record.startHint")}
          </span>
        </div>
      )}

      {!recording && (
        <div className={cn("flex flex-col gap-2", consent && "mt-auto")}>
          {!consent && <p className="text-[13px] text-muted-foreground">{t("record.photoHint")}</p>}
          <p className="text-[13px] text-muted-foreground">{t("record.photoAi")}</p>
          {photoInput}
          {!consent && (
            <a href={`/visits/${visitId}/draft`} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
              {t("record.typeInstead")}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
