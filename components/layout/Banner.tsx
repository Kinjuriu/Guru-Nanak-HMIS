import type * as React from "react";
import { cn } from "@/lib/utils";

const variants = {
  warning: "border-warning-border bg-warning-bg text-warning",
  success: "border-success bg-surface text-success",
};

export function Banner({
  variant = "warning",
  className,
  ...props
}: React.ComponentProps<"div"> & { variant?: keyof typeof variants }) {
  return (
    <div
      role="note"
      className={cn("border px-3 py-2.5 text-sm", variants[variant], className)}
      {...props}
    />
  );
}
