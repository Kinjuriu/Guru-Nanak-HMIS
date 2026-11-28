import type * as React from "react";
import { cn } from "@/lib/utils";

export function PageContainer({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-[1280px] flex-col gap-4 p-6",
        className
      )}
      {...props}
    />
  );
}
