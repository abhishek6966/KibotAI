"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { focusRing, menuItem, motion, popSurface } from "@/components/ui/styles";

export type SelectOption = { value: string; label: string };

export function Select({
  label,
  value,
  onValueChange,
  options,
  name,
  shape = "field",
  className,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  name?: string;
  shape?: "field" | "pill";
  className?: string;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <SelectPrimitive.Trigger
        aria-label={label}
        className={cn(
          "inline-flex items-center justify-between gap-2 text-sm text-ink",
          focusRing,
          motion,
          shape === "pill" ? "h-10 rounded-full bg-sidebar px-3" : "h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3",
          className,
        )}
      >
        <SelectPrimitive.Value />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content className={cn(popSurface, "z-[80] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-2xl p-1.5")} position="popper" sideOffset={6} collisionPadding={12}>
          <SelectPrimitive.Viewport>
            {options.map((option) => (
              <SelectPrimitive.Item key={option.value} value={option.value} className={menuItem}>
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="ml-auto">
                  <Check className="h-4 w-4" aria-hidden />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
