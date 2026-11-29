"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { inputClass, labelClass } from "@/components/front-desk/styles";
import { cn } from "@/lib/utils";

export type OrderKind = "lab" | "imaging" | "prescription" | "admission" | "follow_up";
export interface OrderChip {
  kind: OrderKind;
  detail: string;
  checked: boolean;
}
export interface Ward {
  id: string;
  name: string;
  beds: { id: string; label: string }[]; // free beds only
}
export interface AdmitChoice {
  wardId: string;
  bedId: string;
}

const ADDABLE: OrderKind[] = ["lab", "imaging", "prescription", "follow_up", "admission"];

function Chip({ chip, onToggle, label }: { chip: OrderChip; onToggle: () => void; label: string }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2.5 border bg-surface px-3 py-2 text-[13px]",
        chip.checked ? "border-primary bg-tint font-medium" : "border-input",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
      )}
    >
      <input type="checkbox" checked={chip.checked} onChange={onToggle} className="size-5 shrink-0 accent-primary" />
      <span>{label}</span>
    </label>
  );
}

export function OrderChips({
  chips,
  setChips,
  wards,
  admit,
  setAdmit,
}: {
  chips: OrderChip[];
  setChips: (chips: OrderChip[]) => void;
  wards: Ward[];
  admit: AdmitChoice;
  setAdmit: (admit: AdmitChoice) => void;
}) {
  const t = useTranslations("notes.draft");
  const id = useId();
  const [newKind, setNewKind] = useState<OrderKind>("lab");
  const [newDetail, setNewDetail] = useState("");
  const ward = wards.find((w) => w.id === admit.wardId);
  const hasAdmission = chips.some((c) => c.kind === "admission");

  const toggle = (index: number) =>
    setChips(chips.map((c, i) => (i === index ? { ...c, checked: !c.checked } : c)));

  function add() {
    const detail = newDetail.trim();
    if (!detail) return;
    setChips([...chips, { kind: newKind, detail, checked: true }]);
    setNewDetail("");
    setNewKind("lab");
  }

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-2">
      <h2 id={`${id}-title`} className="text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
        {t("ordersTitle")}
      </h2>
      <p className="text-[13px] text-muted-foreground">{t("ordersHint")}</p>
      <div className="flex flex-col gap-1.5">
        {chips.map((chip, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Chip
              chip={chip}
              onToggle={() => toggle(i)}
              label={`${t(`kinds.${chip.kind}`)} · ${chip.kind === "admission" && ward ? `${ward.name}. ${chip.detail}` : chip.detail}`}
            />
            {chip.kind === "admission" && chip.checked && (
              <div className="grid grid-cols-2 gap-2 border border-t-0 border-input bg-surface p-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${id}-ward`} className={labelClass}>
                    {t("ward")}
                  </label>
                  <select
                    id={`${id}-ward`}
                    value={admit.wardId}
                    onChange={(e) => setAdmit({ wardId: e.target.value, bedId: "" })}
                    className={inputClass}
                  >
                    {wards.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${id}-bed`} className={labelClass}>
                    {t("bed")}
                  </label>
                  <select
                    id={`${id}-bed`}
                    value={admit.bedId}
                    onChange={(e) => setAdmit({ ...admit, bedId: e.target.value })}
                    disabled={!ward?.beds.length}
                    className={inputClass}
                  >
                    <option value="">{ward?.beds.length ? t("chooseBed") : t("noFreeBeds")}</option>
                    {ward?.beds.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <details className="border border-border bg-surface">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[13px] font-medium text-primary">
          {t("addOrder")}
        </summary>
        <div className="flex flex-col gap-2 p-3 pt-0">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-kind`} className={labelClass}>
              {t("orderKind")}
            </label>
            <select
              id={`${id}-kind`}
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as OrderKind)}
              className={inputClass}
            >
              {ADDABLE.filter((k) => k !== "admission" || !hasAdmission).map((k) => (
                <option key={k} value={k}>
                  {t(`kinds.${k}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-detail`} className={labelClass}>
              {t("orderDetail")}
            </label>
            <input
              id={`${id}-detail`}
              value={newDetail}
              onChange={(e) => setNewDetail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              className={inputClass}
            />
          </div>
          <Button type="button" variant="outline" onClick={add}>
            {t("add")}
          </Button>
        </div>
      </details>
    </section>
  );
}
