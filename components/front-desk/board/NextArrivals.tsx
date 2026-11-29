"use client";

import { useState, useSyncExternalStore } from "react";

const QUERY = "(max-width: 639px)";
const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

export function NextArrivals({
  title,
  lines,
  minimiseLabel,
  restoreLabel,
}: {
  title: string;
  lines: { key: string; text: string; strong?: string }[];
  minimiseLabel: string;
  restoreLabel: string;
}) {
  const small = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const minimised = choice ?? small;

  return (
    <section
      aria-label={title}
      className="fixed right-4 bottom-4 z-10 w-[min(20rem,calc(100vw-2rem))] border border-primary bg-surface text-sm"
    >
      <div className="flex items-center justify-between gap-2 bg-primary px-3 py-1.5 text-primary-foreground">
        <h2 className="font-semibold">{title}</h2>
        <button
          type="button"
          aria-expanded={!minimised}
          onClick={() => setChoice(!minimised)}
          className="min-h-11 min-w-11 px-2 font-semibold"
        >
          {minimised ? restoreLabel : minimiseLabel}
        </button>
      </div>
      {!minimised && (
        <ul className="flex flex-col gap-1.5 p-3">
          {lines.map((l) => (
            <li key={l.key}>
              {l.strong && <strong>{l.strong} </strong>}
              {l.text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
