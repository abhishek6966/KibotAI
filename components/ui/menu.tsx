"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import * as Popover from "@radix-ui/react-popover";
import * as Tooltip from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";
import { menuItem, popSurface } from "@/components/ui/styles";

export const Menu = Dropdown.Root;
export const MenuTrigger = Dropdown.Trigger;
export function MenuContent({ className, sideOffset = 8, collisionPadding = 12, ...props }: React.ComponentProps<typeof Dropdown.Content>) {
  return (
    <Dropdown.Portal>
      <Dropdown.Content
        className={cn(popSurface, "z-[80] min-w-48 rounded-2xl p-1.5 text-sm", className)}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        avoidCollisions
        {...props}
      />
    </Dropdown.Portal>
  );
}
export function MenuItem({ className, ...props }: React.ComponentProps<typeof Dropdown.Item>) {
  return <Dropdown.Item className={cn(menuItem, className)} {...props} />;
}

export const Pop = Popover.Root;
export const PopTrigger = Popover.Trigger;
export function PopContent({ className, ...props }: React.ComponentProps<typeof Popover.Content>) {
  return (
    <Popover.Portal>
      <Popover.Content className={cn(popSurface, "z-[80] rounded-2xl p-3 text-sm", className)} sideOffset={8} collisionPadding={12} avoidCollisions {...props} />
    </Popover.Portal>
  );
}

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return <Tooltip.Provider delayDuration={250}>{children}</Tooltip.Provider>;
}
export const Tip = Tooltip.Root;
export const TipTrigger = Tooltip.Trigger;
export function TipContent({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip.Portal>
      <Tooltip.Content className="ui-pop z-[80] rounded-[var(--radius-nav)] bg-ink px-2 py-1 text-xs text-white shadow-[var(--shadow-pop)]" sideOffset={6} collisionPadding={12}>
        {children}
      </Tooltip.Content>
    </Tooltip.Portal>
  );
}
