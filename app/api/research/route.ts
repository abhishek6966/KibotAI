import { apiUser, sseStream, unauthorized, fail } from "@/lib/server/http";
import { completeChat } from "@/lib/providers/chat";
import { chooseModel, loadKeys } from "@/lib/server/store";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

export const dynamic = "force-dynamic";

function strip(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { question } = (await request.json()) as { question?: string };
    if (!question?.trim()) return fail(new Error("Ask a question."));
    return sseStream(async (send) => {
      const routed = skillsForRequest(request, "research", question);
      void auditSkills(user.id, "research", routed.skills.map((skill) => skill.id));
      const plan = ["What is being claimed?", "What do independent pages say?", "Where do they disagree?"];
      send({ type: "plan", plan });
      send({ type: "skills", skills: routed.chips });
      const search = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(question)}`, { headers: { "User-Agent": "KibotAIResearch/1.0" } });
      const html = await search.text();
      const links = [...html.matchAll(/uddg=([^&"]+)/g)].map((match) => decodeURIComponent(match[1])).filter((link) => link.startsWith("http")).slice(0, 3);
      const pages: { url: string; text: string }[] = [];
      for (const url of links) {
        try {
          const page = await fetch(url, { signal: AbortSignal.timeout(8000) });
          const text = strip(await page.text()).slice(0, 2500);
          if (text) pages.push({ url, text });
        } catch {
          pages.push({ url, text: "" });
        }
      }
      send({ type: "sources", sources: pages.map((page) => page.url) });
      const choice = await chooseModel(user, question, null);
      const keys = await loadKeys(user.id);
      const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
      let report = pages.length
        ? pages.map((page, index) => `[${index + 1}] ${page.url}\n${page.text.slice(0, 400)}`).join("\n\n")
        : "No public pages came back. Try again, or add a Perplexity or Google key for a deeper search.";
      if (choice.primary && key && pages.length) {
        const result = await completeChat({
          provider: choice.primary.provider,
          modelId: choice.primary.modelId,
          key,
          messages: [{ role: "user", content: `Write a short cited report. Question: ${question}\n\nSources:\n${report}` }],
        });
        if (result.text) report = result.text;
      }
      send({ type: "report", report });
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
