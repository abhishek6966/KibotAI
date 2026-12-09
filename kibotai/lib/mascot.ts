export const MASCOT_BODIES = ["round", "blob", "pear", "square"] as const;
export const MASCOT_EARS = ["none", "round", "cat", "bunny", "bear"] as const;
export const MASCOT_HATS = ["none", "beanie", "cap", "bow"] as const;
export const MASCOT_ACCESSORIES = ["none", "glasses", "scarf", "star"] as const;
export const MASCOT_STATES = ["idle", "thinking", "working", "talking", "success", "error", "sleeping", "listening"] as const;

export type MascotConfig = {
  body: (typeof MASCOT_BODIES)[number];
  color: string;
  belly: string;
  ears: (typeof MASCOT_EARS)[number];
  antenna: boolean;
  hat: (typeof MASCOT_HATS)[number];
  accessory: (typeof MASCOT_ACCESSORIES)[number];
  cheeks: boolean;
};

export type MascotState = (typeof MASCOT_STATES)[number];

export const MASCOT_SWATCHES = ["#F43F5E", "#FB7185", "#F59E0B", "#10B981", "#14B8A6", "#3B82F6", "#6366F1", "#8B5CF6", "#111827", "#78716C"];

export function defaultMascot(seed = 0): MascotConfig {
  const colors = [
    ["#FB7185", "#FFE4E6"],
    ["#34D399", "#D1FAE5"],
    ["#60A5FA", "#DBEAFE"],
    ["#FBBF24", "#FEF3C7"],
    ["#A78BFA", "#EDE9FE"],
    ["#F97316", "#FFEDD5"],
  ];
  const pair = colors[Math.abs(seed) % colors.length];
  const bodies = MASCOT_BODIES;
  const ears = MASCOT_EARS;
  return {
    body: bodies[Math.abs(seed) % bodies.length],
    color: pair[0],
    belly: pair[1],
    ears: ears[Math.abs(seed + 1) % ears.length],
    antenna: seed % 2 === 0,
    hat: seed % 3 === 0 ? "beanie" : "none",
    accessory: seed % 4 === 0 ? "glasses" : "none",
    cheeks: true,
  };
}
