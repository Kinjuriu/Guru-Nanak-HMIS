"use client";

import { useActionState } from "react";
import { saveSettings, type AdminState } from "@/app/admin/actions";
import { SLOT_MINUTES, WEEKDAYS, type Settings } from "@/app/admin/queries";
import { ErrorAlert } from "@/components/front-desk/ErrorAlert";
import { inputClass, labelClass } from "@/components/front-desk/styles";
import { Button } from "@/components/ui/button";
import { fill, type Copy } from "./copy";

export function SettingsForm({ settings: s, c }: { settings: Settings; c: Copy }) {
  const [state, action, pending] = useActionState<AdminState, FormData>(saveSettings, undefined);
  const error = !pending && state && "error" in state ? state.error : undefined;
  const ok = !pending && state && "ok" in state ? state.ok : undefined;
  return (
    <form action={action} className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-1">
        <label htmlFor="set-language" className={labelClass}>
          {c.language}
        </label>
        <select id="set-language" name="language" defaultValue={s.language} className={inputClass}>
          <option value="en">{c.languageEn}</option>
          <option value="sw">{c.languageSw}</option>
        </select>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={labelClass}>{c.hours}</legend>
        <div role="group" aria-label={c.days} className="flex flex-wrap gap-x-3 gap-y-1">
          {WEEKDAYS.map((d) => (
            <label key={d} className="inline-flex min-h-11 items-center gap-1.5 pointer-fine:min-h-8">
              <input type="checkbox" name="days" value={d} defaultChecked={s.days.includes(d)} className="size-4" />
              {c.weekdays[d]}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="set-open" className={labelClass}>
              {c.opens}
            </label>
            <input id="set-open" name="open" type="time" defaultValue={s.open} required className={inputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="set-close" className={labelClass}>
              {c.closes}
            </label>
            <input id="set-close" name="close" type="time" defaultValue={s.close} required className={inputClass} />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="set-slot" className={labelClass}>
          {c.slot}
        </label>
        <select
          id="set-slot"
          name="appointmentMinutes"
          defaultValue={String(s.appointmentMinutes)}
          className={inputClass}
        >
          {SLOT_MINUTES.map((m) => (
            <option key={m} value={m}>
              {fill(c.minutes, { count: m })}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="set-weekly" className={labelClass}>
          {c.weekly}
        </label>
        <input
          id="set-weekly"
          name="weeklyHoursLimit"
          type="number"
          inputMode="numeric"
          min={1}
          max={80}
          required
          defaultValue={s.weeklyHoursLimit}
          className={inputClass}
        />
      </div>

      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="aiDrafts" defaultChecked={s.aiDrafts} className="size-4" />
        {c.aiDrafts}
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="sms" defaultChecked={s.sms} className="size-4" />
        {c.sms}
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="recording" defaultChecked={s.recordingWithoutAsking} className="size-4" />
        {c.recording}
      </label>

      {error && <ErrorAlert id="settings-error" message={c.errors[error]} />}
      {ok && (
        <p role="status" className={ok === "saved" ? "text-success" : "text-muted-foreground"}>
          {ok === "saved" ? c.settingsSaved : c.settingsUnchanged}
        </p>
      )}
      <Button type="submit" disabled={pending} aria-describedby={error ? "settings-error" : undefined}>
        {pending ? c.pending : c.saveSettings}
      </Button>
    </form>
  );
}
