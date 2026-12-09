"use client";

import { siCanva, siFigma, siGithub, siGmail, siGooglecalendar, siGoogledocs, siGoogledrive, siGooglesheets, siNotion, siSlack } from "simple-icons";
import Microsoft from "@lobehub/icons/es/Microsoft";

type Icon = { title: string; hex: string; path: string };

const ICONS: Record<string, Icon> = {
  gmail: siGmail,
  google: siGmail,
  gcal: siGooglecalendar,
  drive: siGoogledrive,
  gsheets: siGooglesheets,
  docs: siGoogledocs,
  notion: siNotion,
  slack: siSlack,
  github: siGithub,
  figma: siFigma,
  canva: siCanva,
};

export function BrandMark({ id, size = 28 }: { id: string; size?: number }) {
  if (id === "outlook" || id === "microsoft") {
    return <Microsoft size={size} />;
  }
  const icon = ICONS[id];
  if (!icon) return null;
  return (
    <svg role="img" aria-label={icon.title} width={size} height={size} viewBox="0 0 24 24">
      <path d={icon.path} fill={`#${icon.hex}`} />
    </svg>
  );
}
