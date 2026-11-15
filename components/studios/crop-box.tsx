"use client";

import { useRef } from "react";
import { resizeCrop, type Crop, type CropHandle } from "@/lib/image/crop";

const HANDLES: CropHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function CropBox({ crop, width, height, aspect, onChange }: { crop: Crop; width: number; height: number; aspect: number | null; onChange: (crop: Crop) => void }) {
  const frame = useRef<HTMLDivElement>(null);

  function drag(handle: CropHandle, event: React.PointerEvent) {
    event.preventDefault();
    event.stopPropagation();
    const rect = frame.current?.parentElement?.getBoundingClientRect();
    if (!rect || !width || !height) return;
    const origin = { x: event.clientX, y: event.clientY, crop };
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const move = (pointer: PointerEvent) => {
      onChange(resizeCrop(origin.crop, handle, (pointer.clientX - origin.x) * scaleX, (pointer.clientY - origin.y) * scaleY, { w: width, h: height }, aspect));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  }

  const style = {
    left: `${(crop.x / width) * 100}%`,
    top: `${(crop.y / height) * 100}%`,
    width: `${(crop.w / width) * 100}%`,
    height: `${(crop.h / height) * 100}%`,
  };

  return (
    <div ref={frame} className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(17,24,39,0.45)]" style={style} onPointerDown={(event) => drag("move", event)}>
      {HANDLES.map((handle) => (
        <button
          type="button"
          key={handle}
          aria-label={`Resize ${handle}`}
          className={`absolute h-4 w-4 rounded-sm border border-ink bg-white ${handle.includes("n") ? "-top-2" : handle.includes("s") ? "-bottom-2" : "top-1/2 -translate-y-1/2"} ${handle.includes("w") ? "-left-2" : handle.includes("e") ? "-right-2" : "left-1/2 -translate-x-1/2"}`}
          onPointerDown={(event) => drag(handle, event)}
        />
      ))}
    </div>
  );
}
