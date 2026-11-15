import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve("public/studio");
mkdirSync(path.join(root, "slides"), { recursive: true });
mkdirSync(path.join(root, "sites"), { recursive: true });
mkdirSync(path.join(root, "docs"), { recursive: true });
mkdirSync(path.join(root, "sheets"), { recursive: true });

const themes = {
  None: ["F8F5F1", "1C1917", "9A3412"],
  Ink: ["111827", "F9FAFB", "F59E0B"],
  Harbor: ["F4F7F8", "102027", "0F766E"],
  Meadow: ["F7F6F2", "1F2933", "3F6212"],
  Night: ["0B1020", "E5E7EB", "93C5FD"],
  Linen: ["F7F3EC", "1C1915", "8C3A2F"],
  Clinic: ["F4F7F8", "102027", "0F766E"],
  Gallery: ["F4F4F2", "111111", "111111"],
  Ledger: ["F4F6F8", "0B1220", "0F766E"],
  Court: ["F7F7F5", "111111", "1F2937"],
  Classroom: ["F8FAFC", "0F172A", "1D4ED8"],
  Signal: ["F8FAFC", "0B1220", "4F46E5"],
  Hearth: ["1C1410", "F6F1E8", "E7B57A"],
  Civic: ["F7F6F2", "1F2933", "3F6212"],
  Dune: ["F6F1E8", "3F1D12", "C2410C"],
};

function slide(name, [bg, ink, accent], title, points) {
  const bullets = points.map((point, index) => `<text x="72" y="${250 + index * 54}" fill="#${ink}" font-family="Inter, sans-serif" font-size="28">${point}</text>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#${bg}"/>
  <rect x="0" y="0" width="18" height="720" fill="#${accent}"/>
  <text x="72" y="150" fill="#${ink}" font-family="Inter, sans-serif" font-size="64" font-weight="650">${title}</text>
  <text x="72" y="200" fill="#${accent}" font-family="Inter, sans-serif" font-size="22">${name}</text>
  ${bullets}
  <rect x="900" y="160" width="280" height="160" rx="16" fill="#${accent}" opacity="0.18"/>
  <rect x="920" y="420" width="70" height="180" fill="#${accent}"/>
  <rect x="1010" y="500" width="70" height="100" fill="#${accent}" opacity="0.7"/>
  <rect x="1100" y="360" width="70" height="240" fill="#${ink}" opacity="0.85"/>
</svg>`;
}

const templates = [
  ["Investor pitch", "Harbor Goods", ["One decision this room.", "Washed flax, one price.", "Ninety days, three milestones."]],
  ["Product launch", "The cloth", ["Ships Friday.", "Swatch, sheet, napkin.", "The first screen shows the hand."]],
  ["Team offsite", "What we keep", ["One constraint.", "Who owns the next step.", "What we will not add."]],
  ["Quarterly review", "The quarter", ["Orders, returns, repeats.", "One number, one date.", "The cost of waiting."]],
  ["Customer story", "A bedroom", ["They bought one sheet.", "It got softer after wash.", "They came back for napkins."]],
];

for (const [name, colors] of Object.entries(themes)) {
  writeFileSync(path.join(root, "slides", `${name.toLowerCase()}.svg`), slide(name, colors, name === "Linen" ? "Harbor Goods" : name, ["A specific claim.", "One proof.", "The next step."]));
}
templates.forEach(([title, headline, points], index) => {
  const theme = Object.entries(themes)[index % Object.keys(themes).length];
  writeFileSync(path.join(root, "slides", `template-${index}.svg`), slide(theme[0], theme[1], headline, points));
});

const sites = [
  ["linen", "#F7F3EC", "#1C1915", "#8C3A2F", "Harbor Goods", "Washed flax you can feel before you buy."],
  ["clinic", "#F4F7F8", "#102027", "#0F766E", "North Clinic", "Same-week visits. One doctor, one plan."],
  ["saas", "#F8FAFC", "#0B1220", "#4F46E5", "Northstar", "Route each task to the model that fits."],
];
for (const [id, bg, ink, accent, title, lede] of sites) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:${bg};color:${ink};font-family:Georgia,serif}
    header{display:flex;justify-content:space-between;padding:28px 48px;font-family:Inter,sans-serif}
    h1{font-size:64px;line-height:1;letter-spacing:-.04em;max-width:12ch;margin:24px 48px}
    p{font-size:22px;max-width:34rem;margin:0 48px;opacity:.75}
    .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding:36px 48px}
    article{background:#fff;border-radius:20px;padding:20px;min-height:120px}
    a{display:inline-block;margin:24px 48px;background:${ink};color:${bg};text-decoration:none;border-radius:999px;padding:12px 18px}
    .bar{height:8px;background:${accent}}
  </style></head><body><div class="bar"></div><header><strong>${title}</strong><span>Home · About · Contact</span></header>
  <h1>${title}</h1><p>${lede}</p><a>Start</a><section class="cards"><article><h2>The offer</h2><p>${lede}</p></article><article><h2>Who</h2><p>People who want one clear next step.</p></article><article><h2>Proof</h2><p>A date, a number, a name.</p></article></section></body></html>`;
  writeFileSync(path.join(root, "sites", `${id}.html`), html);
}

writeFileSync(path.join(root, "docs", "brief.html"), `<!doctype html><html><body style="margin:0;background:#eef2ff;font-family:Georgia,serif">
<div style="width:680px;margin:40px auto;background:#fff;min-height:880px;padding:64px 72px;box-shadow:0 20px 50px rgba(15,23,42,.12)">
<p style="letter-spacing:.16em;font-size:12px;font-family:Inter,sans-serif">HARBOR GOODS · BRIEF</p>
<h1 style="font-size:42px;line-height:1.1">The spring linen drop</h1>
<p style="font-size:18px;line-height:1.6;color:#334155">Lead with the wash, not the thread count. The first paragraph names the cloth, the buyer, and the Friday ship date.</p>
<p style="font-size:18px;line-height:1.6;color:#334155">European flax, garment-washed. One sheet, one price. Swatches go out before the catalogue.</p>
<h2 style="font-size:22px">Decision</h2>
<p style="font-size:18px;line-height:1.6">Approve the Friday ship. Owner: Maya. Review on the 12th.</p>
</div></body></html>`);

writeFileSync(path.join(root, "sheets", "grid.html"), `<!doctype html><html><body style="margin:0;background:#ecfdf5;font-family:Inter,sans-serif">
<table style="border-collapse:collapse;width:100%;background:#fff;font-size:16px">
<tr style="background:#065f46;color:#fff"><th style="padding:10px">Item</th><th>Qty</th><th>Price</th><th>Line</th></tr>
<tr><td style="padding:10px;border:1px solid #d1fae5">Linen sheet</td><td style="border:1px solid #d1fae5">120</td><td style="border:1px solid #d1fae5">48</td><td style="border:1px solid #d1fae5">5760</td></tr>
<tr><td style="padding:10px;border:1px solid #d1fae5">Napkin set</td><td style="border:1px solid #d1fae5">80</td><td style="border:1px solid #d1fae5">12</td><td style="border:1px solid #d1fae5">960</td></tr>
<tr><td style="padding:10px;border:1px solid #d1fae5">Swatch</td><td style="border:1px solid #d1fae5">40</td><td style="border:1px solid #d1fae5">6</td><td style="border:1px solid #d1fae5">240</td></tr>
</table>
<svg viewBox="0 0 640 220" width="640" height="220">
  <rect x="40" y="40" width="70" height="140" fill="#10b981"/>
  <rect x="140" y="120" width="70" height="60" fill="#059669"/>
  <rect x="240" y="150" width="70" height="30" fill="#047857"/>
  <text x="40" y="30" font-family="Inter" font-size="16" fill="#064e3b">Orders this month</text>
</svg>
</body></html>`);

console.log("assets written");
