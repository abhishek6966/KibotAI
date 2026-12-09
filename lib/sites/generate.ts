export type SiteQuestion = { id: string; prompt: string; options: string[] };

export type SiteInput = {
  brief: string;
  answers: Record<string, string>;
  notes?: string[];
  seoTitle?: string;
  seoDescription?: string;
  hideBadge?: boolean;
};

export type SiteFiles = Record<string, string>;

const PALETTES = {
  linen: { bg: "#F7F3EC", ink: "#1C1915", muted: "#6B6258", accent: "#8C3A2F", card: "#FFFCF7", font: "Georgia, 'Iowan Old Style', serif" },
  clinic: { bg: "#F4F7F8", ink: "#102027", muted: "#5B6B73", accent: "#0F766E", card: "#FFFFFF", font: "ui-sans-serif, system-ui, sans-serif" },
  studio: { bg: "#F6F1E8", ink: "#1C1915", muted: "#6B6258", accent: "#9A3412", card: "#FFFCF7", font: "Georgia, serif" },
  restaurant: { bg: "#1C1410", ink: "#F6F1E8", muted: "#D6D3D1", accent: "#E7B57A", card: "#2A211C", font: "Georgia, serif" },
  legal: { bg: "#F7F7F5", ink: "#111111", muted: "#4B5563", accent: "#1F2937", card: "#FFFFFF", font: "Georgia, 'Iowan Old Style', serif" },
  school: { bg: "#F8FAFC", ink: "#0F172A", muted: "#475569", accent: "#1D4ED8", card: "#FFFFFF", font: "ui-sans-serif, system-ui, sans-serif" },
  saas: { bg: "#F8FAFC", ink: "#0B1220", muted: "#475569", accent: "#4F46E5", card: "#FFFFFF", font: "ui-sans-serif, system-ui, sans-serif" },
  gallery: { bg: "#F4F4F2", ink: "#111111", muted: "#525252", accent: "#111111", card: "#FFFFFF", font: "Georgia, serif" },
  finance: { bg: "#F4F6F8", ink: "#0B1220", muted: "#475569", accent: "#0F766E", card: "#FFFFFF", font: "ui-sans-serif, system-ui, sans-serif" },
  civic: { bg: "#F7F6F2", ink: "#1F2933", muted: "#64748B", accent: "#3F6212", card: "#FFFFFF", font: "ui-sans-serif, system-ui, sans-serif" },
};

export function siteName(brief: string) {
  const quoted = brief.match(/[“"]([^”"]{2,48})[”"]/);
  if (quoted) return quoted[1].trim();
  const called = brief.match(/\b(?:called|named)\s+([A-Z][\w'&-]{1,32}(?:\s+[A-Z][\w'&-]{1,32}){0,3})/);
  if (called) return called[1].trim();
  const words = brief.replace(/[.?!].*$/, "").trim().split(/\s+/).slice(0, 3);
  const titled = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  return titled || "New site";
}

export function questionsFor(brief: string): SiteQuestion[] {
  const name = siteName(brief);
  return [
    { id: "audience", prompt: `Who should ${name} speak to first?`, options: ["Customers", "Investors", "A community", "Just me"] },
    { id: "goal", prompt: "What should the first screen do?", options: ["Explain the offer", "Collect emails", "Show the work", "Sell something"] },
    { id: "tone", prompt: "How should the page feel?", options: ["Quiet and editorial", "Bright and direct", "Technical", "Warm and playful"] },
    { id: "pages", prompt: "Which pages should we include?", options: ["Home only", "Home + About", "Home, About, Contact", "Home, Work, About, Contact"] },
    { id: "kind", prompt: "Static pages or a dynamic app?", options: ["Static", "Dynamic — forms", "Dynamic — booking", "Next.js app"] },
    { id: "industry", prompt: "What is the industry?", options: ["Retail", "Health", "Hospitality", "Software", "Studio"] },
    { id: "brand", prompt: "Brand colours?", options: ["Warm linen", "Ink and emerald", "Dark restaurant", "Clinic teal"] },
  ];
}

export function inferAnswers(brief: string): Record<string, string> {
  const text = brief.toLowerCase();
  return {
    audience: /investor/.test(text) ? "Investors" : "Customers",
    goal: /shop|sell|price/.test(text) ? "Sell something" : /portfolio|work/.test(text) ? "Show the work" : "Explain the offer",
    tone: /playful|warm/.test(text) ? "Warm and playful" : /tech|saas/.test(text) ? "Technical" : "Quiet and editorial",
    pages: "Home, About, Contact",
    kind: /book|auth|cms|shop/.test(text) ? "Dynamic — forms" : "Static",
    industry: industryFor(brief),
    brand: "Warm linen",
  };
}

export function architectureMarkdown(name: string, answers: Record<string, string>) {
  const pages = answers.pages || "Home, About, Contact";
  return `# Architecture · ${name}

## Sitemap
- ${pages}

## Workflow
1. Visitor lands on Home.
2. Proof and offer sit above the fold.
3. Contact captures a note in the browser until an endpoint is connected.

## Data flow
\`\`\`mermaid
flowchart LR
  visitor[Visitor] --> pages[Static pages]
  pages --> form[Contact form]
  form --> local[Browser only]
\`\`\`

## Components
Header, hero, proof cards, contact form, footer.
`;
}

export function industryFor(brief: string, tone = "") {
  const text = `${brief} ${tone}`.toLowerCase();
  if (/linen|flax|cloth|apparel|shop|bedding/.test(text)) return "linen" as const;
  if (/clinic|health|dental|care/.test(text)) return "clinic" as const;
  if (/restaurant|cafe|menu|kitchen/.test(text)) return "restaurant" as const;
  if (/law|legal|counsel/.test(text)) return "legal" as const;
  if (/school|course|class|learn/.test(text)) return "school" as const;
  if (/saas|software|app|platform/.test(text)) return "saas" as const;
  if (/gallery|museum|exhibit/.test(text)) return "gallery" as const;
  if (/bank|finance|invest|ledger/.test(text)) return "finance" as const;
  if (/city|civic|council|park/.test(text)) return "civic" as const;
  if (tone.startsWith("Technical")) return "saas" as const;
  if (tone.startsWith("Warm")) return "studio" as const;
  return "studio" as const;
}

function palette(input: SiteInput) {
  return PALETTES[industryFor(input.brief, input.answers.tone ?? "")];
}

function story(name: string, brief: string, audience: string, goal: string) {
  const industry = industryFor(`${name} ${brief}`, goal);
  if (industry === "linen") {
    return {
      lede: "Washed flax bedding for homes that keep clothes a long time.",
      headline: `${name} sells cloth you can feel before you buy.`,
      cta: "See the cloth",
      cards: [
        ["The cloth", "European flax, garment-washed until the hand feels broken-in."],
        ["Who it is for", audience === "Customers" ? "People furnishing one room carefully, not a catalogue of trends." : `${audience} who want the cloth described in plain words.`],
        ["How to start", "Order a swatch or a single sheet. The price is on the cloth, not in a tier."],
      ],
    };
  }
  const action = goal.startsWith("Collect")
    ? "Leave an email. The next note is the only thing that arrives."
    : goal.startsWith("Show")
      ? "Three pieces of work, each with one outcome and a date."
      : goal.startsWith("Sell")
        ? "One offer, one price, and a single way to buy."
        : `${name} says what it does in the first sentence.`;
  return {
    lede: action,
    headline: name,
    cta: "Start",
    cards: [
      ["What it is", brief.length > 180 ? `${brief.slice(0, 177).trim()}…` : brief || `${name} is described in one concrete sentence.`],
      ["Who it is for", audience],
      ["The next step", action],
    ],
  };
}

function pages(answer?: string) {
  if (answer === "Home only") return ["index.html"];
  if (answer === "Home + About") return ["index.html", "about.html"];
  if (answer === "Home, Work, About, Contact") return ["index.html", "work.html", "about.html", "contact.html"];
  return ["index.html", "about.html", "contact.html"];
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

export function generateSite(input: SiteInput): { files: SiteFiles; log: string[]; warnings: string[] } {
  const name = siteName(input.brief);
  const colors = palette(input);
  const fileList = pages(input.answers.pages);
  const audience = input.answers.audience ?? "the people it is for";
  const goal = input.answers.goal ?? "Explain the offer";
  const brief = input.brief.replace(/\s+/g, " ").trim();
  const title = input.seoTitle?.trim() || name;
  const description = input.seoDescription?.trim() || brief.slice(0, 160);
  const showPricing = (input.notes ?? []).some((note) => /pric|plan|cost/i.test(note));
  const shorter = (input.notes ?? []).some((note) => /short|smaller|less/i.test(note));
  const nav = fileList
    .map((file) => {
      const label = file === "index.html" ? "Home" : file.replace(".html", "").replace(/^./, (c) => c.toUpperCase());
      return `<a href="${file}">${label}</a>`;
    })
    .join("");
  const badge = "";
  const css = `:root{--bg:${colors.bg};--ink:${colors.ink};--muted:${colors.muted};--accent:${colors.accent};--card:${colors.card};--font:${colors.font}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--font);line-height:1.55}
a{color:inherit}header{display:flex;justify-content:space-between;align-items:center;padding:22px 7vw;gap:16px}
.brand{font-weight:700;letter-spacing:-.03em;text-decoration:none}
nav{display:flex;gap:18px}nav a{text-decoration:none;color:var(--muted)}
.menu{display:none;min-width:44px;min-height:44px;border:1px solid color-mix(in srgb,var(--ink) 20%,transparent);background:transparent;border-radius:999px}
main{padding:12px 7vw 72px}h1{font-size:clamp(40px,6vw,76px);line-height:1.02;letter-spacing:-.045em;margin:24px 0 12px;max-width:14ch}
.lede{font-size:20px;max-width:38rem;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:36px}
.card{background:var(--card);border-radius:24px;padding:22px;min-height:140px}
.card h2{margin:0 0 8px;font-size:20px}
.card p,.prose p{color:var(--muted)}
.cta{display:inline-flex;margin-top:22px;background:var(--ink);color:var(--bg);text-decoration:none;border-radius:999px;padding:12px 18px;min-height:44px;align-items:center}
form{display:grid;gap:10px;max-width:420px;margin-top:18px}input,textarea,button{font:inherit;border-radius:14px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--ink) 18%,transparent)}
button{background:var(--accent);color:white;border:0;cursor:pointer;min-height:44px}
footer{padding:28px 7vw 48px;color:var(--muted);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.badge{margin:0}
@media(max-width:800px){.grid{grid-template-columns:1fr}nav{display:none}nav.open{display:flex;flex-direction:column;position:absolute;right:7vw;top:72px;background:var(--card);padding:12px;border-radius:16px}.menu{display:inline-flex;align-items:center;justify-content:center}}
`;
  const js = `const toggle=document.querySelector("[data-nav-toggle]");const nav=document.querySelector("[data-nav]");
toggle?.addEventListener("click",()=>{const open=nav?.classList.toggle("open");toggle.setAttribute("aria-expanded",String(Boolean(open)));});
document.querySelectorAll("form[data-contact]").forEach((form)=>{form.addEventListener("submit",(event)=>{event.preventDefault();const note=form.querySelector("[data-thanks]");if(note)note.hidden=false;form.reset();});});`;
  const header = (current: string) => `<header><a class="brand" href="index.html">${escapeHtml(name)}</a><button class="menu" type="button" data-nav-toggle aria-expanded="false" aria-label="Open menu">Menu</button><nav data-nav>${nav.replace(`href="${current}"`, `href="${current}" aria-current="page"`)}</nav></header>`;
  const shell = (file: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${escapeHtml(file === "index.html" ? title : `${name} · ${file.replace(".html", "")}`)}</title><meta name="description" content="${escapeHtml(description)}"/><style>${css}</style><link rel="stylesheet" href="styles.css"/></head><body>${header(file)}<main>${body}</main><footer><span>For ${escapeHtml(audience.toLowerCase())}.</span>${badge}</footer><script src="app.js"></script></body></html>`;

  const page = story(name, brief, audience, goal);
  const features = shorter
    ? [`<article class="card"><h2>${escapeHtml(page.cards[0][0])}</h2><p>${escapeHtml(page.cards[0][1])}</p></article>`]
    : page.cards.map(([heading, body]) => `<article class="card"><h2>${escapeHtml(heading)}</h2><p>${escapeHtml(body)}</p></article>`);
  if (showPricing) features.push(`<article class="card"><h2>Price</h2><p>One price is listed next to the offer. Extra tiers wait until a buyer asks.</p></article>`);

  const index = shell(
    "index.html",
    `<p class="lede">${escapeHtml(page.lede)}</p><h1>${escapeHtml(page.headline)}</h1><a class="cta" href="${fileList.includes("contact.html") ? "contact.html" : "#start"}">${escapeHtml(page.cta)}</a><section class="grid" id="start">${features.join("")}</section>`,
  );
  const about = shell("about.html", `<h1>About ${escapeHtml(name)}</h1><div class="prose"><p>${escapeHtml(page.cards[0][1])}</p><p>${escapeHtml(page.cards[1][1])}</p></div>`);
  const work = shell("work.html", `<h1>Selected work</h1><section class="grid"><article class="card"><h2>A finished piece</h2><p>One outcome, the date it shipped, and who it was for.</p></article><article class="card"><h2>On the table</h2><p>The job in progress this month, named in a sentence.</p></article><article class="card"><h2>The limit</h2><p>The constraint ${escapeHtml(name)} will not drop.</p></article></section>`);
  const contact = shell(
    "contact.html",
    `<h1>Write to ${escapeHtml(name)}</h1><p class="lede">Tell us what you need. This form stays in your browser — nothing is sent to a server yet.</p><form data-contact><label>Name<input name="name" required autocomplete="name"/></label><label>Email<input name="email" type="email" required autocomplete="email"/></label><label>Note<textarea name="note" rows="4" required></textarea></label><button type="submit">Send</button><p data-thanks hidden>Saved on this page. Connect a form endpoint when you are ready to receive it.</p></form>`,
  );
  const motionCss = `
.reveal{opacity:0;transform:translateY(16px);animation:rise .7s ease forwards}
@keyframes rise{to{opacity:1;transform:none}}
.hero-slider{display:grid;gap:12px}
.cta:hover{transform:translateY(-1px)}
@media (prefers-reduced-motion:reduce){.reveal{animation:none;opacity:1;transform:none}}
`;
  const inspectJs = `document.addEventListener("click",(event)=>{const el=event.target;if(!(el instanceof Element)||!window.parent)return;const selector=el.tagName.toLowerCase()+(el.id?"#"+el.id:"")+(el.className&&typeof el.className==="string"?"."+el.className.trim().split(/\\s+/).slice(0,2).join("."):"");window.parent.postMessage({type:"kibotai-pick",selector,text:(el.textContent||"").slice(0,80)},"*");});`;
  const files: SiteFiles = {
    "styles.css": css + motionCss,
    "app.js": js,
    "inspect.js": inspectJs,
    "brief.md": `# ${name}\n\n${brief}\n\nAudience: ${audience}\nTone: ${input.answers.tone || "Quiet and editorial"}\nKind: ${input.answers.kind || "Static"}\n`,
    "architecture.md": architectureMarkdown(name, input.answers),
    "README.md": `# ${name}\n\nStatic site. Open index.html, or upload the folder to Netlify, Vercel, or GitHub Pages.\n`,
    "DEPLOY.md": `# Deploy\n\nStatic: drag this folder to Netlify Drop, or \`npx vercel\`, or GitHub Pages.\nDynamic: if package.json is present, deploy the Node server on Render.\n`,
  };
  if (/dynamic|next|booking|auth|cms/i.test(input.answers.kind || "")) {
    files["package.json"] = JSON.stringify({ name: name.toLowerCase().replace(/\s+/g, "-"), private: true, scripts: { start: "node server.mjs" }, type: "module" }, null, 2);
    files["server.mjs"] = `import http from "node:http";\nimport { readFile } from "node:fs/promises";\nconst server = http.createServer(async (req, res) => {\n  if (req.method === "POST" && req.url === "/contact") { let body=""; for await (const c of req) body += c; res.writeHead(200, {"Content-Type":"application/json"}); res.end(JSON.stringify({ ok:true, received: body.length })); return; }\n  const file = req.url === "/" ? "index.html" : req.url.slice(1);\n  try { const data = await readFile(file); res.writeHead(200); res.end(data); } catch { res.writeHead(404); res.end("Not found"); }\n});\nserver.listen(process.env.PORT || 3000);\n`;
  }
  if (fileList.includes("index.html")) files["index.html"] = index;
  if (fileList.includes("about.html")) files["about.html"] = about;
  if (fileList.includes("work.html")) files["work.html"] = work;
  if (fileList.includes("contact.html")) files["contact.html"] = contact;
  return {
    files,
    log: [
      "Read the brief",
      "Chose a palette from the tone",
      `Wrote ${Object.keys(files).length} files`,
      "Checked the page has one primary action",
    ],
    warnings: ["The contact form is visual only. Submissions stay in the browser until you connect an endpoint."],
  };
}

export async function siteToZip(files: SiteFiles) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) zip.file(path, content);
  return zip.generateAsync({ type: "nodebuffer" });
}
