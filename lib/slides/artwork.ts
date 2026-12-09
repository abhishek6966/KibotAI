/** SVG art used when a provider image is not available. The same string is a data URL for the slide and for PPTX. */
export function artworkSvg(input: { art: string; accent: string; ink: string; bg: string; title: string }) {
  const { art, accent, ink, bg, title } = input;
  const label = title.replace(/[<>&"]/g, "").slice(0, 42);
  const motif = art === "botanical"
    ? `<circle cx="180" cy="150" r="70" fill="${accent}" opacity="0.85"/><circle cx="250" cy="210" r="46" fill="${ink}" opacity="0.15"/><path d="M180 150 C180 40 40 80 70 160" fill="none" stroke="${ink}" stroke-width="8"/>`
    : art === "geometric"
      ? `<rect x="70" y="60" width="140" height="140" fill="${accent}"/><rect x="160" y="120" width="120" height="120" fill="none" stroke="${ink}" stroke-width="8"/>`
      : art === "technical"
        ? `<path d="M40 220 H320 M80 40 V260 M40 80 H320" stroke="${ink}" stroke-width="2" opacity="0.35"/><circle cx="180" cy="140" r="54" fill="none" stroke="${accent}" stroke-width="10"/>`
        : art === "ink"
          ? `<path d="M40 200 C120 40 200 260 320 80" fill="none" stroke="${ink}" stroke-width="14" stroke-linecap="round"/><circle cx="250" cy="90" r="28" fill="${accent}"/>`
          : art === "mosaic"
            ? `<rect x="50" y="50" width="70" height="70" fill="${accent}"/><rect x="130" y="50" width="70" height="70" fill="${ink}" opacity="0.2"/><rect x="210" y="50" width="70" height="70" fill="${accent}" opacity="0.55"/><rect x="90" y="130" width="70" height="70" fill="${ink}" opacity="0.35"/><rect x="170" y="130" width="70" height="70" fill="${accent}"/>`
            : `<rect x="48" y="70" width="8" height="160" fill="${accent}"/><text x="76" y="150" font-family="Georgia, serif" font-size="28" fill="${ink}">${label}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 280" role="img"><rect width="360" height="280" fill="${bg}"/>${motif}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
