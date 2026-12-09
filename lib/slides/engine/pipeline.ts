import "server-only";
import { completeChat } from "@/lib/providers/chat";
import { parseRepairedDeckJson, sanitizeModelDeck } from "@/lib/slides/engine/sanitize";
import { designDeckLocal } from "@/lib/slides/engine/local";
import type { DesignedDeck } from "@/lib/slides/engine/types";
import { PRESENTATION_DESIGNER_PROMPT } from "@/lib/slides/engine/skill";
import type { ChatMessage, ClassifiedModel } from "@/lib/providers/types";

export { designDeckLocal, isNewDeckRequest } from "@/lib/slides/engine/local";

type ModelDesign = {
  text: string;
  modelId: string;
  tier: "frontier" | "model";
  provider: string;
  promptTokens: number;
  completionTokens: number;
};

type GenerateDesign = (input: { system: string; user: string }) => Promise<ModelDesign>;

export type DesignDeckOptions = {
  prompt: string;
  count?: number;
  tone?: string;
  theme?: string;
  generate?: GenerateDesign;
  recordUsage?: (model: ModelDesign) => Promise<void>;
};

export function isFrontierModel(model: Pick<ClassifiedModel, "modelId" | "provider">): boolean {
  const id = `${model.provider} ${model.modelId}`.toLowerCase();
  return /gpt-4|gpt-5|claude-(?:3|4)|gemini-(?:2|3)|grok-[34]|deepseek-r1|qwen-max|mistral-large/.test(id);
}

export async function designDeck(options: DesignDeckOptions): Promise<DesignedDeck> {
  const fallback = designDeckLocal(options);
  if (!options.generate) return fallback;
  let outlinePass: ModelDesign;
  try {
    outlinePass = await options.generate({
      system: "You are a presentation strategist. Build a clear, evidence-led storyline. Never invent statistics.",
      user: `Pass 1 — create the brief and storyline for a ${fallback.slides.length}-slide presentation.
Topic: ${options.prompt}
Audience: ${fallback.audience}
Goal: ${fallback.goal}
Tone: ${fallback.tone}
Return valid JSON only with audience, goal, tone, and a storyline array of ${fallback.slides.length} objects. Each object must have an action title of at most 75 characters and one takeaway. Use a hook, problem, insight, evidence, solution, proof, and close.`,
    });
  } catch {
    console.warn("Presentation outline failed; using the local design.");
    return fallback;
  }
  if (options.recordUsage) await options.recordUsage(outlinePass);
  const parsedOutline = parseRepairedDeckJson(outlinePass.text);
  if (!parsedOutline || typeof parsedOutline !== "object" || Array.isArray(parsedOutline)) return fallback;
  const rawStoryline = (parsedOutline as Record<string, unknown>).storyline;
  if (!Array.isArray(rawStoryline) || rawStoryline.length < 3) return fallback;
  const storyline = rawStoryline.slice(0, fallback.slides.length).map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { title: fallback.slides[index].title, takeaway: fallback.slides[index].bullets[0] };
    }
    const raw = item as Record<string, unknown>;
    return {
      title: typeof raw.title === "string" ? raw.title.slice(0, 75) : fallback.slides[index].title,
      takeaway: typeof raw.takeaway === "string" ? raw.takeaway.slice(0, 240) : fallback.slides[index].bullets[0],
    };
  });
  while (storyline.length < fallback.slides.length) {
    const slide = fallback.slides[storyline.length];
    storyline.push({ title: slide.title, takeaway: slide.bullets[0] });
  }
  const user = `Pass 2 — design the ${fallback.slides.length}-slide presentation from this approved storyline.
Topic: ${options.prompt}
Preferred theme: ${fallback.theme}
Storyline: ${JSON.stringify(storyline)}
Return valid JSON only. Include exactly these top-level fields: title, theme, audience, goal, tone, sources, slides.
Each slide must include id, layout, kicker, title, bullets, notes, and icon. Choose layouts to fit the point, vary them across the deck, and use title for the opening and close for the final slide. Do not fill the deck with repeated generic icon panels.`;
  let generated: ModelDesign;
  try {
    generated = await options.generate({ system: PRESENTATION_DESIGNER_PROMPT, user });
  } catch {
    console.warn("Presentation generation failed; using the local design.");
    return fallback;
  }
  if (options.recordUsage) await options.recordUsage(generated);
  const result = sanitizeModelDeck(generated.text, fallback);
  return result.accepted ? { ...result.deck, tier: generated.tier } : fallback;
}

export async function generateDeckWithModel(input: {
  prompt: string;
  count?: number;
  tone?: string;
  theme?: string;
  model: ClassifiedModel;
  key: string;
  signal?: AbortSignal;
  recordUsage?: (usage: { provider: string; modelId: string; promptTokens: number; completionTokens: number }) => Promise<void>;
}) {
  return designDeck({
    prompt: input.prompt,
    count: input.count,
    tone: input.tone,
    theme: input.theme,
    generate: async ({ system, user }) => {
      const messages: ChatMessage[] = [{ role: "system", content: system }, { role: "user", content: user }];
      const result = await completeChat({
        provider: input.model.provider,
        modelId: input.model.modelId,
        key: input.key,
        messages,
        signal: input.signal,
        temperature: 0.2,
      });
      return {
        text: result.text,
        modelId: input.model.modelId,
        provider: input.model.provider,
        tier: isFrontierModel(input.model) ? "frontier" : "model",
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
      };
    },
    recordUsage: input.recordUsage
      ? async (usage) => {
        await input.recordUsage?.({
        provider: usage.provider,
        modelId: usage.modelId,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        });
      }
      : undefined,
  });
}
