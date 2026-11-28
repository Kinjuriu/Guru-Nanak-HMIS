import type * as React from "react";
import { inputClass, labelClass } from "./styles";

export function Field({
  id,
  label,
  invalid,
  describedBy,
  ...input
}: { id: string; label: string; invalid?: boolean; describedBy?: string } & Omit<
  React.ComponentProps<"input">,
  "id"
>) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? describedBy : undefined}
        className={inputClass}
        {...input}
      />
    </div>
  );
}
