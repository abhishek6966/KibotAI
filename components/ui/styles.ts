/** Shared interaction classes. Components import these so radius, focus, and motion stay in one place. */
export const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
export const motion = "transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-[var(--motion)] ease-[var(--ease)]";
export const popSurface = "ui-pop z-50 border border-line bg-surface text-ink shadow-[var(--shadow-pop)]";
export const menuItem = "flex cursor-pointer select-none items-center gap-2 rounded-[var(--radius-nav)] px-3 py-2 text-sm text-ink outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-sidebar";
export const fieldControl = `h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-base text-ink outline-none placeholder:text-muted focus:outline-none focus-visible:outline-none ${motion}`;
export const composerShell = `rounded-[28px] border border-line bg-surface shadow-[var(--shadow)] ${motion} focus-within:border-emerald/30 focus-within:shadow-[0_0_0_4px_rgba(16,185,129,0.16)]`;
