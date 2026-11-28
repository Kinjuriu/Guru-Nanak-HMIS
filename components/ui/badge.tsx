import { cva, type VariantProps } from "class-variance-authority"
import type * as React from "react"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex w-fit items-center border px-2 py-0.5 text-sm font-semibold whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-tint text-primary",
        warning: "border-warning-border bg-warning-bg text-warning",
        danger: "border-transparent text-danger",
        success: "border-transparent text-success",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
