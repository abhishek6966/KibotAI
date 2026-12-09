"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { focusRing, motion } from "@/components/ui/styles";

export const buttonVariants = cva(
  `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium disabled:pointer-events-none disabled:opacity-40 ${focusRing} ${motion}`,
  {
    variants: {
      variant: {
        default: "bg-ink text-white hover:bg-ink/90 dark:bg-white dark:text-ink",
        secondary: "bg-sidebar text-ink hover:bg-line",
        ghost: "bg-transparent text-ink hover:bg-black/5 dark:hover:bg-white/10",
        outline: "border border-line bg-surface text-ink hover:bg-sidebar",
        emerald: "bg-emerald text-white hover:bg-emerald/90",
        danger: "bg-danger text-white hover:bg-danger/90",
      },
      size: {
        default: "h-11 px-4",
        sm: "h-9 px-3 text-[13px]",
        lg: "h-12 px-5",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild,
  type,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp type={asChild ? type : (type ?? "button")} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
