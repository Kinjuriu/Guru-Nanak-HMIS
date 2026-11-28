"use client";

import { useEffect, useRef } from "react";

export function ErrorAlert({ id, message }: { id: string; message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [message]);
  return (
    <div
      ref={ref}
      id={id}
      role="alert"
      tabIndex={-1}
      className="border border-warning-border bg-warning-bg px-3 py-2.5 text-sm text-warning"
    >
      {message}
    </div>
  );
}
