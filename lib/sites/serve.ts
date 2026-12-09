import { prisma } from "@/lib/db";
import { jsonParse } from "@/lib/utils";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  svg: "image/svg+xml",
  json: "application/json",
};

export async function siteResponse(files: Record<string, string>, pathParts: string[] | undefined, publishedHit?: () => Promise<void>) {
  const requested = pathParts?.join("/") || "index.html";
  let file = files[requested] ?? (requested.endsWith("/") ? files[`${requested}index.html`] : undefined);
  if (file === undefined && (requested === "" || requested === "/")) file = files["index.html"];
  if (file === undefined) return new Response("Not found", { status: 404 });
  if (publishedHit && requested === "index.html") await publishedHit();
  const ext = requested.split(".").pop() ?? "html";
  if ((ext === "html" || requested === "index.html") && files["inspect.js"] && !file.includes("inspect.js")) {
    file = file.includes("</body>") ? file.replace("</body>", `<script src="inspect.js"></script></body>`) : `${file}<script src="inspect.js"></script>`;
  }
  return new Response(file, {
    headers: {
      "Content-Type": TYPES[ext] ?? "text/plain; charset=utf-8",
      "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; form-action 'self'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function filesOf(json: string) {
  return jsonParse<Record<string, string>>(json, {});
}

export async function recordVisit(id: string, visitsJson: string) {
  const day = new Date().toISOString().slice(0, 10);
  const visits = jsonParse<{ day: string; count: number }[]>(visitsJson, []);
  const row = visits.find((item) => item.day === day);
  if (row) row.count += 1;
  else visits.push({ day, count: 1 });
  await prisma.website.update({ where: { id }, data: { visitsJson: JSON.stringify(visits.slice(-30)) } });
}
