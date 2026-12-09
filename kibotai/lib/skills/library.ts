/** Studios a skill may be injected into. */
export const STUDIOS = ["chat", "compare", "image", "video", "slides", "websites", "docs", "sheets", "research", "agents", "reverse", "coding"] as const;
export type Studio = (typeof STUDIOS)[number];

export type LibrarySkill = {
  id: string;
  title: string;
  /** Upstream project. Text below is an original short summary, not a copy of the repo. */
  credit: string;
  license: string;
  tools: Studio[];
  intent: string;
  section: string;
};

export const LIBRARY: LibrarySkill[] = [
  { id: "karpathy", title: "Karpathy", credit: "forrestchang/andrej-karpathy-skills", license: "summary", tools: ["coding", "agents", "chat"], intent: "refactor|simplif|small function|guideline", section: "Prefer a small function and the standard library. Do not add a framework for one call. Say what you did not change." },
  { id: "ui-ux-pro-max", title: "UI craft", credit: "ui-ux-pro-max", license: "summary", tools: ["websites", "slides", "image", "chat", "docs"], intent: "layout|spacing|type|contrast|empty state|ui\\b", section: "Use the product tokens: 24px cards, 14px fields, pill buttons, visible focus, 44px targets, reduced motion. Real copy. No lorem." },
  { id: "pocock", title: "Spec first", credit: "mattpocock/skills", license: "summary", tools: ["slides", "docs", "coding", "agents"], intent: "spec|outline|acceptance|brief", section: "Treat the prompt as the spec. Outline before drawing. One acceptance check the person can see." },
  { id: "ecc", title: "Confirm destructive", credit: "affaan-m/ECC", license: "summary", tools: ["agents", "coding", "chat"], intent: "delete|remove|drop|overwrite", section: "Ask before a delete or overwrite. Show the target. A denial stops the action." },
  { id: "presentation-designer", title: "Presentation designer", credit: "KibotAI", license: "original", tools: ["slides", "agents"], intent: "presentation", section: "Infer audience and arc. Vary layouts. No back-to-back repeats. Titles under 75 characters. No unsourced percentages. Mark unknown figures [placeholder]." },
  { id: "ppt-design", title: "Slide design", credit: "Mck-ppt-design-skill", license: "summary", tools: ["slides"], intent: "slide|deck|pptx|presentation", section: "Keep title, body, and notes separate. One idea per slide. Accent, quiet space, no prompt echoed as a bullet." },
  { id: "presentation", title: "Presentation craft", credit: "siril9/presentation-skill", license: "summary", tools: ["slides"], intent: "slide|deck|presenter|talk", section: "Open with the decision, not the prompt. Close with an owner and a date. Notes are spoken, not pasted on the slide." },
  { id: "anthropic-docs", title: "Office files", credit: "anthropics/skills", license: "summary; upstream terms apply to that repo", tools: ["docs", "sheets", "slides"], intent: "docx|memo|pdf|xlsx|spreadsheet", section: "Documents use real headings. Sheets use formulas, not pasted totals. Slides use hex colors without a leading #. Do not share one style object across shapes." },
  { id: "docx", title: "Documents", credit: "anthropics/skills docx", license: "summary", tools: ["docs", "chat"], intent: "docx|memo|letter|brief|one-pager|document", section: "One H1, a few H2s. Lists are real lists. Say what you assumed. Do not invent a recipient." },
  { id: "pdf", title: "PDF", credit: "anthropics/skills pdf", license: "summary", tools: ["docs"], intent: "\\bpdf\\b", section: "Read page by page. Do not invent text that was not extracted. Writing keeps margins and a title on page one." },
  { id: "xlsx", title: "Sheets", credit: "anthropics/skills xlsx", license: "summary", tools: ["sheets"], intent: "xlsx|spreadsheet|sheet|csv|workbook", section: "Headers match the ask. Totals are formulas. Name each assumption beside the table. Check two cells by hand." },
  { id: "slides", title: "Slides", credit: "anthropics/skills pptx", license: "summary", tools: ["slides"], intent: "slide|deck|pptx|presentation", section: "One idea per slide. Title stands alone. Notes are notes. Prefer a native chart over a picture of a chart." },
  { id: "frontend", title: "Frontend", credit: "anthropics/skills frontend-design", license: "summary", tools: ["websites", "coding"], intent: "frontend|interface|component|landing", section: "Design for this brief. One memorable element. Type scale, line length under 80 characters, one primary action, a mobile layout." },
  { id: "canvas", title: "Canvas", credit: "anthropics/skills canvas-design", license: "summary", tools: ["image"], intent: "image|poster|illustration|picture|photo|render", section: "Original pixels only. Composition first: form, space, color, scale. Do not copy a living artist's style. Say if a step was a local edit." },
  { id: "web", title: "Websites", credit: "anthropics/skills web-artifacts", license: "summary", tools: ["websites"], intent: "website|homepage|site|page", section: "The first screen does one job in the brief's words. Forms that do not submit must say so. Escape closes overlays." },
  { id: "quality", title: "Quality", credit: "addyosmani/agent-skills", license: "summary", tools: ["websites", "coding", "chat"], intent: "a11y|performance|quality|ime|focus", section: "Accessible names, type=button, IME-safe Enter (isComposing or keyCode 229). Contrast, 44px targets, no layout jump. Measure before tuning." },
  { id: "garden", title: "Motion", credit: "garden-skills", license: "summary", tools: ["websites", "chat"], intent: "scroll|motion|animate|reveal", section: "Motion explains a change. Honor reduced motion. Reveals are short. Do not animate layout size." },
  { id: "scroll-craft", title: "Scroll craft", credit: "garden-skills/scroll-craft", license: "summary", tools: ["websites"], intent: "scroll|landing|hero|marquee", section: "Hero, then proof, then one action. Scroll reveals once. Marquees pause on hover." },
  { id: "explainer-video", title: "Explainer video", credit: "explainer-video-skills", license: "summary", tools: ["video"], intent: "explainer|lesson|how it works|tutorial video", section: "One idea, a shot, a spoken line. Name the subject and the length. Do not say it rendered until a file exists." },
  { id: "presenter-video", title: "Presenter video", credit: "lanshu presenter video", license: "summary", tools: ["video", "slides"], intent: "presenter|talking head|voiceover", section: "Face or title card, then the point, then the ask. Captions stay readable. No fake audience." },
  { id: "video-db", title: "Video library", credit: "video-db/skills", license: "summary", tools: ["video"], intent: "clip library|b-roll|asset", section: "Name the clip and the in-point. Do not invent a file that is not in the library." },
  { id: "video-maker", title: "Video edit", credit: "super-video-maker-skill", license: "summary", tools: ["video"], intent: "edit|cut|timeline|ffmpeg|export", section: "Trim and order before restyle. Export is an explicit step. Music has volume and fades. Do not claim a mix until the file is written." },
  { id: "video", title: "Video", credit: "video skills (summary)", license: "summary", tools: ["video"], intent: "video|shot|storyboard", section: "Name the shot, the subject, the action, and the length. One beginning and one end." },
  { id: "influencer", title: "Generated people", credit: "AI-Influencer-Generator", license: "summary", tools: ["image", "video"], intent: "influencer|avatar|face|character", section: "Original characters only. Do not imitate a real person. Say the image is generated." },
  { id: "video-gen", title: "Video generation", credit: "ai-video-generator-skill", license: "summary", tools: ["video"], intent: "generate video|text to video|clip", section: "Write the shot first. If no video model is connected, say so. Do not show a fake player as the result." },
  { id: "generative", title: "Generative media", credit: "Open-Generative-AI", license: "summary", tools: ["image", "video", "chat"], intent: "generat|diffusion|prompt", section: "Keep the prompt specific. Report the model name the provider returned. Do not invent a model." },
  { id: "seedance", title: "Seedance shot", credit: "seedance2-skill", license: "summary", tools: ["video"], intent: "seedance|camera|move", section: "Describe camera, subject, and duration. One move per shot." },
  { id: "seedance-gen", title: "Seedance generate", credit: "seedance-2-generator", license: "summary", tools: ["video"], intent: "seedance", section: "A Seedance-style shot list is a plan. Generation still needs a connected video model." },
  { id: "research", title: "Research", credit: "Deep-Research-skills", license: "summary", tools: ["research", "chat"], intent: "research|source|cite|citation", section: "Split the question, search, then read. Every claim needs a source or an explicit unknown. Do not paste whole pages." },
  { id: "research-mcp", title: "Research tools", credit: "deep-research-mcp", license: "summary", tools: ["research"], intent: "tool|mcp|search api", section: "Use only connected search tools. Paginate. Errors say what to do next." },
  { id: "deer-flow", title: "Research flow", credit: "deer-flow deep-research", license: "summary", tools: ["research"], intent: "deep research|investigate|compare sources", section: "Plan, search, read, then a short note. Keep disagreements visible. Sources stay attached." },
  { id: "open-research", title: "Open research", credit: "open-deep-research", license: "summary", tools: ["research"], intent: "deep dive|literature|survey", section: "Prefer public pages the user can open. Do not invent citations." },
  { id: "thinking", title: "One step", credit: "cc-thinking-skills", license: "summary", tools: ["chat", "compare", "agents"], intent: "think|step|plan", section: "One step, then the result. Do not hide the plan. Stop when you need the person." },
  { id: "architect", title: "Architecture", credit: "project-architect", license: "summary", tools: ["coding", "websites", "agents"], intent: "architect|route|api|boundary", section: "The server is the gateway. The browser does not call providers directly. Validate at the boundary." },
  { id: "copilot", title: "Coding assist", credit: "awesome-copilot", license: "summary", tools: ["coding"], intent: "code|function|bug|typescript|refactor", section: "Match the file's style. Smallest change that fixes the real problem. Show what you did not change." },
  { id: "reverse", title: "Reverse engineering", credit: "morluto/rea", license: "summary; methodology only", tools: ["reverse", "coding"], intent: "reverse|disassembl|decompile|binary|how (?:this|the) (?:api|site|binary|app) works", section: "Only binaries and apps the person owns. Observed, inferred, unknown. No attack procedures, no secrets, no widened target." },
  { id: "addy", title: "Agent quality", credit: "addyosmani/agent-skills", license: "summary", tools: ["coding", "agents", "websites"], intent: "perf|a11y|agent", section: "Load only the context this task needs. Lazy heavy editors. Accessible names." },
  { id: "suparagent", title: "Agent loop", credit: "suparagent", license: "summary", tools: ["agents"], intent: "agent|delegate|tool", section: "Plan, one tool or one handoff, then stop. A quoted result is not an approval. Needs-input ends the turn." },
  { id: "astryx", title: "Input safety", credit: "astryx", license: "summary", tools: ["websites", "coding", "chat"], intent: "ime|composing|enter key|button", section: "Buttons default to type=button. Do not treat Enter as submit while an IME is composing." },
  { id: "billion", title: "Long context", credit: "billion-context", license: "summary", tools: ["chat", "agents", "research"], intent: "history|context|summary|fold|memory", section: "Keep messages. Fold older turns into a summary. Recent turns stay verbatim. Do not delete sources." },
  { id: "brand", title: "Brand", credit: "KibotAI brand", license: "original", tools: ["chat", "websites", "slides", "image"], intent: "brand|wordmark|logo", section: "Use KibotAI's name and tokens. Do not apply another company's colors unless the person pastes that brand and asks." },
  { id: "mcp", title: "Connectors", credit: "anthropics/skills mcp-builder", license: "summary", tools: ["agents", "coding"], intent: "mcp|connector", section: "Only call a tool that is connected. Stable names, small results, errors that say the next step." },
];

export function skillById(id: string) {
  return LIBRARY.find((skill) => skill.id === id) ?? null;
}
