import type * as React from "react";
import { cn } from "@/lib/utils";

export function Banner({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="note"
      className={cn(
        "border border-warning-border bg-warning-bg px-3 py-2.5 text-sm text-warning",
        className
      )}
      {...props}
    />
  );
}
