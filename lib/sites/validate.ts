import type { SiteFiles } from "@/lib/sites/generate";

export function validateSite(files: SiteFiles) {
  const warnings: string[] = [];
  const htmlFiles = Object.entries(files).filter(([path]) => path.endsWith(".html"));
  if (!files["index.html"]) warnings.push("Missing index.html.");
  for (const [path, html] of htmlFiles) {
    if (/lorem ipsum/i.test(html)) warnings.push(`${path} still has lorem ipsum.`);
    if (!/<html lang=/i.test(html)) warnings.push(`${path} is missing lang.`);
    if (!/<meta name="viewport"/i.test(html)) warnings.push(`${path} is missing a viewport tag.`);
    for (const href of html.matchAll(/href="([^"]+)"/g)) {
      const target = href[1];
      if (target.startsWith("http") || target.startsWith("#") || target.startsWith("mailto:")) continue;
      if (!files[target] && !files[target.replace(/^\.\//, "")]) warnings.push(`${path} links to missing ${target}.`);
    }
  }
  if (files["app.js"] && /syntax error/i.test(files["app.js"])) warnings.push("app.js looks broken.");
  if (files["styles.css"]) {
    const open = (files["styles.css"].match(/{/g) || []).length;
    const close = (files["styles.css"].match(/}/g) || []).length;
    if (open !== close) warnings.push("styles.css braces do not match.");
  }
  return { ok: warnings.length === 0, warnings };
}

export function applySitePatch(files: SiteFiles, instruction: string, selector?: string): SiteFiles {
  const next = { ...files };
  const html = next["index.html"] || "";
  if (/darker|dark mode/i.test(instruction) && next["styles.css"]) {
    next["styles.css"] = next["styles.css"].replace(/--bg:[^;]+;/, "--bg:#111827;");
  }
  if (/headline|title/i.test(instruction)) {
    const quoted = instruction.match(/["“]([^"”]+)["”]/);
    if (quoted) next["index.html"] = html.replace(/<h1>[^<]*<\/h1>/, `<h1>${quoted[1]}</h1>`);
  }
  if (selector && next["index.html"] && /remove/i.test(instruction)) {
    next["index.html"] = next["index.html"].replace(new RegExp(`<${selector.split(".")[0]}[^>]*>[\\s\\S]*?</${selector.split(".")[0]}>`, "i"), "");
  }
  return next;
}

export function diffFiles(before: SiteFiles, after: SiteFiles) {
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return paths
    .filter((path) => before[path] !== after[path])
    .map((path) => ({ path, before: before[path] || "", after: after[path] || "" }));
}
