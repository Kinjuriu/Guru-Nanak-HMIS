import { Button } from "@/components/ui/button";
import { inputClass, labelClass } from "./styles";

export function PhoneSearchForm({
  action,
  label,
  submitLabel,
  value,
  error,
  hidden = {},
}: {
  action: string;
  label: string;
  submitLabel: string;
  value: string;
  error: string | null;
  hidden?: Record<string, string>;
}) {
  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden).map(([name, v]) => (
        <input key={name} type="hidden" name={name} value={v} />
      ))}
      <div className="flex min-w-[240px] flex-1 flex-col gap-1">
        <label htmlFor="phone" className={labelClass}>
          {label}
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          required
          defaultValue={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "phone-error" : undefined}
          className={inputClass}
        />
      </div>
      <Button type="submit">{submitLabel}</Button>
      {error && (
        <p id="phone-error" role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
