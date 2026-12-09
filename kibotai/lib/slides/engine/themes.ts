export const ENGINE_THEMES = {
  linen: { label: "Linen", bg: "#F7F3EC", ink: "#1C1915", muted: "#6B6258", accent: "#8C3A2F", card: "#FFFFFF", font: "Georgia, 'Iowan Old Style', serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#E7B57A", texture: "paper" },
  ink: { label: "Ink", bg: "#111827", ink: "#F9FAFB", muted: "#D1D5DB", accent: "#F59E0B", card: "#1F2937", font: "Inter, ui-sans-serif, sans-serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#F59E0B", texture: "grid" },
  harbor: { label: "Harbor", bg: "#F4F7F8", ink: "#102027", muted: "#5B6B73", accent: "#0F766E", card: "#FFFFFF", font: "Georgia, serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#99F6E4", texture: "waves" },
  meadow: { label: "Meadow", bg: "#F7F6F2", ink: "#1F2933", muted: "#64748B", accent: "#3F6212", card: "#FFFFFF", font: "Georgia, serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#BEF264", texture: "bloom" },
  signal: { label: "Signal", bg: "#F8FAFC", ink: "#0B1220", muted: "#475569", accent: "#4F46E5", card: "#FFFFFF", font: "Inter, ui-sans-serif, sans-serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#C7D2FE", texture: "diagonal" },
  gallery: { label: "Gallery", bg: "#F4F4F2", ink: "#111111", muted: "#525252", accent: "#111111", card: "#FFFFFF", font: "Georgia, serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#E5E5E5", texture: "plain" },
  ledger: { label: "Ledger", bg: "#F4F6F8", ink: "#0B1220", muted: "#475569", accent: "#0F766E", card: "#FFFFFF", font: "Inter, ui-sans-serif, sans-serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#99F6E4", texture: "ruled" },
  dune: { label: "Dune", bg: "#F6F1E8", ink: "#3F1D12", muted: "#7C5B4A", accent: "#C2410C", card: "#FFFFFF", font: "Georgia, serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#FDBA74", texture: "organic" },
  clinic: { label: "Clinic", bg: "#F4F7F8", ink: "#102027", muted: "#5B6B73", accent: "#0F766E", card: "#FFFFFF", font: "Inter, ui-sans-serif, sans-serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#A7F3D0", texture: "clean" },
  court: { label: "Court", bg: "#F7F7F5", ink: "#111111", muted: "#4B5563", accent: "#1F2937", card: "#FFFFFF", font: "Georgia, serif", body: "Inter, ui-sans-serif, sans-serif", glow: "#D6D3D1", texture: "plain" },
} as const;

export type EngineThemeId = keyof typeof ENGINE_THEMES;
export type EngineTheme = (typeof ENGINE_THEMES)[EngineThemeId];

export function themeById(id: string | null | undefined): EngineTheme {
  return ENGINE_THEMES[themeIdFromName(id)];
}

export function themeIdFromName(id: string | null | undefined): EngineThemeId {
  if (id) {
    const normalized = id.trim().toLowerCase();
    const entry = Object.entries(ENGINE_THEMES).find(([key, theme]) => key === normalized || theme.label.toLowerCase() === normalized);
    if (entry) return entry[0] as EngineThemeId;
  }
  return "linen";
}
