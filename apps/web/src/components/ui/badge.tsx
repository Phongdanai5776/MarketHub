import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-bold whitespace-nowrap w-fit",
  {
    variants: {
      variant: {
        default: "bg-nav-2 text-white",
        fast: "bg-transparent text-link px-0",
        outline: "border text-foreground",
        success: "bg-success/10 text-success",
        muted: "bg-muted text-muted-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
