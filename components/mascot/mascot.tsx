"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { MascotConfig, MascotState } from "@/lib/mascot";

export function Mascot({ config, state = "idle", size = 72, label, level = 0 }: { config: MascotConfig; state?: MascotState; size?: number; label?: string; level?: number }) {
  const reduce = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(1);
  useEffect(() => {
    if (reduce) return;
    const onMove = (event: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const dx = (event.clientX - (box.left + box.width / 2)) / box.width;
      const dy = (event.clientY - (box.top + box.height / 2)) / box.height;
      setGaze({ x: Math.max(-3, Math.min(3, dx * 8)), y: Math.max(-2, Math.min(2, dy * 5)) });
    };
    window.addEventListener("pointermove", onMove);
    const timer = window.setInterval(() => {
      setBlink(0.12);
      window.setTimeout(() => setBlink(1), 130);
    }, 3400);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.clearInterval(timer);
    };
  }, [reduce]);
  const bob = reduce ? undefined : state === "error" ? { rotate: [0, -8, 6, 0] } : state === "success" ? { y: [0, -12, 0] } : state === "sleeping" ? { y: [0, 3, 0] } : state === "working" ? { y: [0, -3, 0] } : { y: [0, -2, 0] };
  const eyesOpen = state !== "sleeping";
  const mouth = state === "error" ? "M46 86 q14  -8 28 0" : state === "listening" ? "M48 84 q12 4 24 0" : state === "talking" ? "M48 82 q12 14 24 0 q-12 6 -24 0" : state === "success" ? "M44 80 q16 16 32 0" : state === "thinking" ? "M52 86 q8 2 16 0" : "M50 84 q10 8 20 0";
  const tilt = state === "listening" ? -8 : state === "thinking" ? 10 : state === "error" ? -6 : 0;
  return (
    <div style={{ perspective: 600, width: size, height: size }} aria-hidden={label === ""}>
    <motion.svg
      style={{ transform: `rotateY(${tilt}deg) rotateX(${state === "working" ? 8 : 0}deg)`, transformStyle: "preserve-3d" }}
      ref={svg}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={label ?? `${state} mascot`}
      animate={bob}
      transition={reduce ? undefined : { duration: state === "working" ? 0.6 : 2.8, repeat: Infinity, ease: "easeInOut" }}
    >
      {config.antenna ? <line x1="60" y1="28" x2="60" y2="12" stroke={config.color} strokeWidth="3" strokeLinecap="round" /> : null}
      {config.antenna ? <circle cx="60" cy="10" r="4" fill={config.color} /> : null}
      {config.ears === "bunny" ? (
        <>
          <ellipse cx="38" cy="30" rx="8" ry="18" fill={config.color} />
          <ellipse cx="82" cy="30" rx="8" ry="18" fill={config.color} />
        </>
      ) : null}
      {config.ears === "cat" ? (
        <>
          <path d="M34 48 L28 22 L52 40 Z" fill={config.color} />
          <path d="M86 48 L92 22 L68 40 Z" fill={config.color} />
        </>
      ) : null}
      {config.ears === "bear" || config.ears === "round" ? (
        <>
          <circle cx="32" cy="42" r="12" fill={config.color} />
          <circle cx="88" cy="42" r="12" fill={config.color} />
        </>
      ) : null}
      {config.hat === "beanie" ? <path d="M38 46c2-22 42-22 44 0v6H38z" fill="#111827" /> : null}
      {config.hat === "cap" ? <path d="M36 50c6-16 42-16 48 0H36z M30 50h62c-8 8-20 8-28 4" fill="#111827" /> : null}
      {config.hat === "bow" ? <path d="M60 40 l-16-8 4 12 12-4 12 4 4-12z" fill={config.color} /> : null}
      {config.body === "square" ? <rect x="28" y="40" width="64" height="62" rx="22" fill={config.color} /> : null}
      {config.body === "round" ? <ellipse cx="60" cy="74" rx="36" ry="34" fill={config.color} /> : null}
      {config.body === "pear" ? <path d="M60 36c22 0 34 18 32 40-2 22-16 32-32 32S28 98 28 76C26 54 38 36 60 36z" fill={config.color} /> : null}
      {config.body === "blob" ? <path d="M60 38c18 0 30 10 32 26 4 16-4 28-14 34-8 8-18 10-26 6-16-4-28-16-26-34C28 50 40 38 60 38z" fill={config.color} /> : null}
      <ellipse cx="60" cy="80" rx="18" ry="14" fill={config.belly} opacity="0.95" />
      {config.cheeks ? (
        <>
          <circle cx="40" cy="78" r="5" fill="#fb7185" opacity="0.45" />
          <circle cx="80" cy="78" r="5" fill="#fb7185" opacity="0.45" />
        </>
      ) : null}
      <g transform={`translate(${gaze.x} ${gaze.y}) scale(1 ${eyesOpen ? blink : 0.15})`} style={{ transformOrigin: "60px 70px" }}>
        <ellipse cx="46" cy="70" rx="5" ry="6" fill="#111827" />
        <ellipse cx="74" cy="70" rx="5" ry="6" fill="#111827" />
      </g>
      {state === "thinking" ? <circle cx="86" cy="58" r="2" fill="#111827" /> : null}
      {state === "talking" ? <motion.ellipse cx="60" cy="86" rx={8 + level * 6} fill="#111827" animate={reduce ? undefined : { ry: [2 + level * 4, 8 + level * 10, 3, 7 + level * 6] }} transition={{ repeat: Infinity, duration: 0.35 }} /> : <path d={mouth} fill="none" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />}
      {config.accessory === "glasses" ? <path d="M36 70 h18 v0 a8 8 0 1 0 0 .2 M66 70 h18 a8 8 0 1 0-18 0" fill="none" stroke="#111827" strokeWidth="2" /> : null}
      {config.accessory === "scarf" ? <path d="M40 92 h40 l6 16 h-10 l-4-10 -4 10 H42z" fill="#111827" /> : null}
      {config.accessory === "star" ? <path d="M92 78 l3 7 7 .5 -5.5 4.5 2 7 -6.5-4 -6.5 4 2-7 -5.5-4.5 7-.5z" fill="#F59E0B" /> : null}
      {state === "sleeping" ? (
        <text x="88" y="36" fontSize="12" fill="#64748b">
          z
        </text>
      ) : null}
    </motion.svg>
    </div>
  );
}
