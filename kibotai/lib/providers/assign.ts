import { classifyModel, modelRef } from "@/lib/providers/classify";
import type { ClassifiedModel, ProviderId, RawModel, UseCase } from "@/lib/providers/types";
import { USE_CASES } from "@/lib/providers/types";

export function classifyAll(provider: ProviderId, models: RawModel[]): ClassifiedModel[] {
  const seen = new Set<string>();
  const out: ClassifiedModel[] = [];
  for (const raw of models) {
    if (!raw.id || seen.has(raw.id)) continue;
    seen.add(raw.id);
    out.push(classifyModel(provider, raw));
  }
  return out;
}

function versionScore(id: string) {
  const matches = [...id.matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  if (!matches.length) return 0;
  return Math.max(...matches.filter((n) => n < 100));
}

export function scoreModel(model: ClassifiedModel, useCase: UseCase) {
  const id = model.modelId.toLowerCase();
  const caps = new Set(model.capabilities);
  let score = versionScore(id);
  if (model.cost === "low") score += 2;
  if (model.speed === "fast") score += 1;

  if (useCase === "images") return caps.has("image") ? 100 + score : -1;
  if (useCase === "video") return caps.has("video") ? 100 + score : -1;

  if (!caps.has("chat") && !caps.has("code") && !caps.has("reasoning")) return -1;
  if (caps.has("embeddings") && !caps.has("chat")) return -1;

  if (useCase === "code") {
    if (caps.has("code")) score += 40;
    if (caps.has("reasoning")) score += 12;
    score += 8;
  } else if (useCase === "research") {
    if (model.provider === "perplexity" || /sonar|search|online/.test(id)) score += 50;
    if (caps.has("reasoning")) score += 16;
    score += 6;
  } else if (useCase === "websites" || useCase === "agents") {
    if (caps.has("code")) score += 18;
    if (caps.has("reasoning")) score += 10;
    if (model.cost !== "low") score += 6;
    score += 8;
  } else if (useCase === "slides" || useCase === "documents") {
    if (caps.has("reasoning")) score += 8;
    if (!/mini|nano|8b/.test(id)) score += 6;
    score += 8;
  } else {
    score += 10;
    if (caps.has("vision")) score += 2;
  }

  if (caps.has("image") || caps.has("video") || caps.has("tts") || caps.has("stt")) score -= 30;
  return score;
}

export function bestModel(models: ClassifiedModel[], useCase: UseCase) {
  let best: ClassifiedModel | null = null;
  let bestScore = -1;
  for (const model of models) {
    const score = scoreModel(model, useCase);
    if (score > bestScore) {
      best = model;
      bestScore = score;
    }
  }
  return bestScore < 0 ? null : best;
}

export function assignUseCases(models: ClassifiedModel[]): Record<UseCase, string | null> {
  const assignments = {} as Record<UseCase, string | null>;
  for (const useCase of USE_CASES) {
    const best = bestModel(models, useCase);
    assignments[useCase] = best ? modelRef(best) : null;
  }
  return assignments;
}

export function rankModels(models: ClassifiedModel[], useCase: UseCase) {
  return [...models].filter((model) => scoreModel(model, useCase) >= 0).sort((a, b) => scoreModel(b, useCase) - scoreModel(a, useCase));
}
