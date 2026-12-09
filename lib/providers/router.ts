import { bestModel, rankModels } from "@/lib/providers/assign";
import type { ClassifiedModel, UseCase } from "@/lib/providers/types";

export type RouterAttachment = { mime: string };

const RULES: { useCase: UseCase; pattern: RegExp }[] = [
  { useCase: "video", pattern: /\b(video|animate|animation|film|clip|storyboard)\b/i },
  { useCase: "slides", pattern: /\b(slide|slides|deck|presentation|pptx|keynote)\b/i },
  { useCase: "websites", pattern: /\b(website|web site|landing page|homepage|home page|web page)\b/i },
  { useCase: "documents", pattern: /\b(document|docx|pdf|memo|one-pager|one pager|brief)\b/i },
  { useCase: "code", pattern: /\b(code|function|bug|refactor|typescript|javascript|python|sql|api|component)\b/i },
  { useCase: "research", pattern: /\b(research|sources|cite|citation|latest|news|what happened)\b/i },
];

const IMAGE_ACTION = /\b(create|generate|draw|make|paint|render|design|illustrate|produce|give|get|send|provide|attach|export|download|save)\b/i;
const DIRECT_IMAGE_ACTION = /\b(draw|paint|illustrate)\b/i;
const IMAGE_FORMAT_OR_SUBJECT = /\b(image|illustration|logo|icon|picture|photo|poster|png|jpe?g|webp|gif)\b|\.(?:png|jpe?g|webp|gif)\b/i;
const IMAGE_CORRECTION = /\b(not working|just (?:a )?text|not (?:a )?(?:png|jpe?g|webp|gif|image|picture)|base64|didn['’]t (?:attach|generate|create)|couldn['’]t (?:see|download|open))\b/i;

/** Northstar: classify a prompt, then choose the best available model for that job. */
export function classifyIntent(prompt: string, attachments: RouterAttachment[] = []): UseCase {
  if (attachments.some((item) => item.mime.startsWith("image/")) && /\b(edit|change|remove|inpaint|background)\b/i.test(prompt)) {
    return "images";
  }
  if (DIRECT_IMAGE_ACTION.test(prompt) || (IMAGE_ACTION.test(prompt) && IMAGE_FORMAT_OR_SUBJECT.test(prompt))) return "images";
  for (const rule of RULES) {
    if (rule.pattern.test(prompt)) return rule.useCase;
  }
  return "chat";
}

export function isImageCorrection(prompt: string) {
  return IMAGE_CORRECTION.test(prompt);
}

export function imagePromptForCorrection(correction: string, previousUserPrompt?: string) {
  if (!previousUserPrompt || !isImageCorrection(correction) || classifyIntent(previousUserPrompt) !== "images") return null;
  return previousUserPrompt;
}

export function chatUseCase(prompt: string, attachments: RouterAttachment[] = []): UseCase {
  const intent = classifyIntent(prompt, attachments);
  if (intent === "code" || intent === "research") return intent;
  return "chat";
}

export function pickModel(models: ClassifiedModel[], useCase: UseCase, preferredRef?: string | null) {
  if (preferredRef && preferredRef !== "auto") {
    const match = models.find((model) => `${model.provider}:${model.modelId}` === preferredRef);
    if (match && rankModels([match], useCase).length) return match;
    if (match && (useCase === "chat" || useCase === "code" || useCase === "research" || useCase === "slides" || useCase === "documents" || useCase === "websites" || useCase === "agents")) {
      return match;
    }
  }
  return rankModels(models, useCase)[0] ?? null;
}

export function fallbackModels(models: ClassifiedModel[], primary: ClassifiedModel, useCase: UseCase) {
  const alternatives = rankModels(models, useCase).filter((model) => model.modelId !== primary.modelId || model.provider !== primary.provider);
  return [
    primary,
    ...alternatives.filter((model) => model.provider !== primary.provider),
    ...alternatives.filter((model) => model.provider === primary.provider),
  ].slice(0, 3);
}

export function imageModelCandidates(models: ClassifiedModel[], activeProviders: ReadonlySet<string>) {
  const ranked = rankModels(models, "images").filter((model) => model.provider !== "groq" && activeProviders.has(model.provider));
  return [
    ...ranked.filter((model) => !/preview/i.test(model.modelId)),
    ...ranked.filter((model) => /preview/i.test(model.modelId)),
  ];
}

export function selectChatModels(
  models: ClassifiedModel[],
  prompt: string,
  requested: string | null | undefined,
  preferredRef: string | null,
  activeProviders?: ReadonlySet<string>,
) {
  const availableModels = activeProviders ? models.filter((model) => activeProviders.has(model.provider)) : models;
  const useCase = chatUseCase(prompt);
  const ranked = rankModels(availableModels, useCase);
  const fast = !requested || requested === "auto"
    ? ranked.find((model) => model.speed === "fast" && useCase === "chat" && prompt.trim().length < 280)
    : null;
  const primary = fast ?? pickModel(availableModels, useCase, preferredRef) ?? bestModel(availableModels, "chat");
  return {
    primary,
    chain: primary ? fallbackModels(availableModels, primary, useCase) : [],
    useCase,
  };
}
