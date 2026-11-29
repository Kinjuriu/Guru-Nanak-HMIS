import type * as React from "react";
import type { ResultItem } from "@/app/doctor/results/results";
import { ageYears, formatDate, formatTime } from "@/lib/front-desk/format";
import { cn } from "@/lib/utils";
import type { Copy } from "./copy";
import { statusLabel } from "./Inbox";
import { MarkSeenForm } from "./MarkSeenForm";

function Section({ label, children, highlight }: { label: string; children: React.ReactNode; highlight?: boolean }) {
  return (
    <div className={cn(highlight && "bg-tint px-3 py-2.5")}>
      <strong className="text-xs uppercase text-muted-foreground">{label}</strong>
      <br />
      {children}
    </div>
  );
}

// "No acute abnormality inside the skull. Mild sinus changes..." -> first sentence bold.
function Impression({ text }: { text: string }) {
  const end = text.indexOf(". ");
  if (end === -1) return <strong>{text}</strong>;
  return (
    <>
      <strong>{text.slice(0, end + 1)}</strong>
      {text.slice(end + 1)}
    </>
  );
}

const cellClass = "px-1 py-1.5";

export function ResultDetail({
  item,
  resisted,
  now,
  locale,
  copy,
}: {
  item: ResultItem;
  resisted: string[];
  now: Date;
  locale: string;
  copy: Copy;
}) {
  const r = item.report;
  const p = item.patient;
  const name = p ? `${p.first_name} ${p.last_name}` : "";
  const when = `${formatDate(item.reportedAt, locale)}, ${formatTime(new Date(item.reportedAt), locale)}`;
  const actions = !item.seen && (
    <div className="flex flex-wrap gap-2">
      <MarkSeenForm resultId={item.id} label={copy.markSeen} />
    </div>
  );
  const reportedBy = item.reportedBy && (
    <span className="text-xs text-muted-foreground">{copy.reportedBy(item.reportedBy)}</span>
  );

  if (item.kind === "imaging") {
    return (
      <section aria-label={item.test} className="flex min-w-0 flex-[999_1_460px] flex-col gap-2.5 border border-border bg-surface p-[18px] text-sm leading-normal">
        <div>
          <h1 className="text-lg font-semibold">{r.exam ?? item.test}</h1>
          <span className="text-[13px] text-muted-foreground">
            {[name, p?.hospital_number, when].filter(Boolean).join(" · ")}
          </span>
        </div>
        {r.reason && <Section label={copy.reason}>{r.reason}</Section>}
        {r.technique && <Section label={copy.technique}>{r.technique}</Section>}
        {r.comparison && <Section label={copy.comparison}>{r.comparison}</Section>}
        {r.findings && <Section label={copy.findings}>{r.findings}</Section>}
        {r.impression && (
          <Section label={copy.impression} highlight>
            <Impression text={r.impression} />
          </Section>
        )}
        {reportedBy}
        {actions}
      </section>
    );
  }

  const subtitle = [
    name,
    p ? `${p.sex}, ${ageYears(p.date_of_birth, now)}` : null,
    statusLabel(item, copy),
    formatDate(item.reportedAt, locale),
  ]
    .filter(Boolean)
    .join(" · ");

  if (item.kind === "culture") {
    return (
      <section aria-label={item.test} className="flex min-w-0 flex-[999_1_460px] flex-col gap-2 border border-border bg-surface p-4 text-[13px]">
        <h1 className="text-base font-semibold">{copy.cultureTitle(r.specimen)}</h1>
        <span className="text-muted-foreground">{subtitle}</span>
        <span>
          <strong>{copy.organism}:</strong>{" "}
          {r.organism ? (
            <>
              <em>{r.organism}</em>
              {r.cfu && `, ${r.cfu}`}
            </>
          ) : (
            copy.noGrowth
          )}
        </span>
        {r.sensitivities && r.sensitivities.length > 0 && (
          <table className="mt-1 w-full border-collapse">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className={cn(cellClass, "font-medium")}>{copy.antibiotic}</th>
                <th className={cn(cellClass, "font-medium")}>{copy.result}</th>
              </tr>
            </thead>
            <tbody>
              {r.sensitivities.map((s) => {
                const result = s.result.toLowerCase();
                return (
                  <tr key={s.drug} className="border-b border-border-subtle last:border-0">
                    <td className={cellClass}>{s.drug}</td>
                    <td
                      className={cn(
                        cellClass,
                        "font-semibold",
                        result === "sensitive" && "text-success",
                        result === "resistant" && "text-danger"
                      )}
                    >
                      {result === "sensitive" ? copy.sensitive : result === "resistant" ? copy.resistant : s.result}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {resisted.map((drug) => (
          <span key={drug} role="alert" className="bg-warning-bg p-2 text-warning">
            {copy.resistedAlert(drug.toLowerCase())}
          </span>
        ))}
        {reportedBy}
        {actions}
      </section>
    );
  }

  return (
    <section aria-label={item.test} className="flex min-w-0 flex-[999_1_460px] flex-col gap-2 border border-border bg-surface p-4 text-[13px]">
      <h1 className="text-base font-semibold">{r.test ?? item.test}</h1>
      <span className="text-muted-foreground">{subtitle}</span>
      {r.summary && (
        <span className={cn(item.abnormal && "font-semibold text-danger")}>
          {r.summary}
        </span>
      )}
      {r.values && r.values.length > 0 && (
        <table className="mt-1 w-full border-collapse">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className={cn(cellClass, "font-medium")}>{copy.test}</th>
              <th className={cn(cellClass, "font-medium")}>{copy.value}</th>
              <th className={cn(cellClass, "font-medium")}>{copy.range}</th>
            </tr>
          </thead>
          <tbody>
            {r.values.map((v) => (
              <tr key={v.name} className="border-b border-border-subtle last:border-0">
                <td className={cellClass}>{v.name}</td>
                <td className={cellClass}>
                  {v.value} {v.unit}
                </td>
                <td className={cn(cellClass, "text-muted-foreground")}>{v.range}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {reportedBy}
      {actions}
    </section>
  );
}
