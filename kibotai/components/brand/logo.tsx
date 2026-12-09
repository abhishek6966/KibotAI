import Image from "next/image";
import { brand } from "@/lib/brand";

export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <span className={`relative inline-block shrink-0 ${className}`} aria-hidden>
      <Image src="/brand-logo.png" alt="" fill sizes="40px" className="object-contain" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 768 768" aria-hidden>
        <defs>
          <radialGradient id="brand-eye-socket" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#050c1c" stopOpacity=".98" />
            <stop offset="72%" stopColor="#050c1c" stopOpacity=".96" />
            <stop offset="100%" stopColor="#050c1c" stopOpacity="0" />
          </radialGradient>
          <filter id="brand-eye-glow" x="-70%" y="-80%" width="240%" height="260%">
            <feGaussianBlur stdDeviation="9" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <ellipse cx="276" cy="397" rx="91" ry="70" fill="url(#brand-eye-socket)" />
        <ellipse cx="492" cy="397" rx="91" ry="70" fill="url(#brand-eye-socket)" />
        <g className="brand-eye-glance">
          <g className="brand-eye-blink" filter="url(#brand-eye-glow)" fill="#fff">
            <path d="M222 356c5-8 13-9 24-3l75 43c11 6 16 17 13 28-3 12-13 19-24 20-11 1-19-5-31-10l-33-14c-10-4-16-12-21-26l-7-25c-2-5 0-10 4-13Z" />
            <path d="M546 356c-5-8-13-9-24-3l-75 43c-11 6-16 17-13 28 3 12 13 19 24 20 11 1 19-5 31-10l33-14c10-4 16-12 21-26l7-25c2-5 0-10-4-13Z" />
          </g>
        </g>
      </svg>
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      {compact ? null : <span className="text-[15px] font-semibold tracking-tight">{brand.name}</span>}
    </span>
  );
}
