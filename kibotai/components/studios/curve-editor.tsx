"use client";

import { useRef } from "react";
import { normalizePoints, sampleCurve, type CurveChannel, type CurvePoint } from "@/lib/image/curves";

const SIZE = 256;

export function CurveEditor({ channel, points, onChange }: { channel: CurveChannel; points: CurvePoint[]; onChange: (points: CurvePoint[]) => void }) {
  const board = useRef<SVGSVGElement>(null);
  const curve = normalizePoints(points);
  const samples = Array.from({ length: 65 }, (_, index) => {
    const x = (index / 64) * 255;
    return `${x},${SIZE - sampleCurve(curve, x)}`;
  }).join(" ");

  function at(event: React.PointerEvent) {
    const rect = board.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((event.clientX - rect.left) / rect.width) * 255,
      y: 255 - ((event.clientY - rect.top) / rect.height) * 255,
    };
  }

  function drag(index: number, event: React.PointerEvent) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = (pointer: PointerEvent) => {
      const rect = board.current?.getBoundingClientRect();
      if (!rect) return;
      const x = ((pointer.clientX - rect.left) / rect.width) * 255;
      const y = 255 - ((pointer.clientY - rect.top) / rect.height) * 255;
      const next = curve.map((point, pointIndex) => {
        if (pointIndex !== index) return point;
        const left = pointIndex === 0 ? 0 : curve[pointIndex - 1].x + 4;
        const right = pointIndex === curve.length - 1 ? 255 : curve[pointIndex + 1].x - 4;
        const locked = pointIndex === 0 || pointIndex === curve.length - 1;
        return { x: locked ? point.x : Math.max(left, Math.min(right, x)), y };
      });
      onChange(normalizePoints(next));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }

  return (
    <svg ref={board} viewBox={`0 0 ${SIZE} ${SIZE}`} className="mt-2 h-52 w-full touch-none rounded-xl border border-line bg-white" role="application" aria-label={`${channel} curve`}>
      <rect
        x="0"
        y="0"
        width={SIZE}
        height={SIZE}
        fill="transparent"
        onPointerDown={(event) => {
          if ((event.target as Element).tagName.toLowerCase() === "circle") return;
          onChange(normalizePoints([...curve, at(event)]));
        }}
      />
      {[64, 128, 192].map((line) => <path key={line} d={`M ${line} 0 V ${SIZE} M 0 ${line} H ${SIZE}`} stroke="#e5e7eb" pointerEvents="none" />)}
      <path d={`M 0 ${SIZE} L ${SIZE} 0`} stroke="#d1d5db" pointerEvents="none" />
      <polyline points={samples} fill="none" stroke={channel === "r" ? "#e11d48" : channel === "g" ? "#059669" : channel === "b" ? "#2563eb" : "#111827"} strokeWidth="2" pointerEvents="none" />
      {curve.map((point, index) => (
        <circle
          key={`${point.x}-${index}`}
          cx={point.x}
          cy={SIZE - point.y}
          r="7"
          fill="white"
          stroke="#111827"
          strokeWidth="2"
          onPointerDown={(event) => drag(index, event)}
          onDoubleClick={() => {
            if (index === 0 || index === curve.length - 1) return;
            onChange(curve.filter((_, pointIndex) => pointIndex !== index));
          }}
        >
          <title>{index === 0 || index === curve.length - 1 ? "Endpoint" : "Double-click to remove"}</title>
        </circle>
      ))}
    </svg>
  );
}
