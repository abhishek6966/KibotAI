"use client";

import type { ComponentType, CSSProperties } from "react";
import Ai21 from "@lobehub/icons/es/Ai21";
import AssemblyAI from "@lobehub/icons/es/AssemblyAI";
import Cerebras from "@lobehub/icons/es/Cerebras";
import DeepInfra from "@lobehub/icons/es/DeepInfra";
import ElevenLabs from "@lobehub/icons/es/ElevenLabs";
import Hyperbolic from "@lobehub/icons/es/Hyperbolic";
import Ideogram from "@lobehub/icons/es/Ideogram";
import Jina from "@lobehub/icons/es/Jina";
import Lambda from "@lobehub/icons/es/Lambda";
import Luma from "@lobehub/icons/es/Luma";
import Novita from "@lobehub/icons/es/Novita";
import Ollama from "@lobehub/icons/es/Ollama";
import SambaNova from "@lobehub/icons/es/SambaNova";
import Stability from "@lobehub/icons/es/Stability";
import Voyage from "@lobehub/icons/es/Voyage";
import AionLabs from "@lobehub/icons/es/AionLabs";
import Aws from "@lobehub/icons/es/Aws";
import Baidu from "@lobehub/icons/es/Baidu";
import Bfl from "@lobehub/icons/es/Bfl";
import ByteDance from "@lobehub/icons/es/ByteDance";
import Claude from "@lobehub/icons/es/Claude";
import Cohere from "@lobehub/icons/es/Cohere";
import DeepSeek from "@lobehub/icons/es/DeepSeek";
import Fireworks from "@lobehub/icons/es/Fireworks";
import Gemini from "@lobehub/icons/es/Gemini";
import Grok from "@lobehub/icons/es/Grok";
import Groq from "@lobehub/icons/es/Groq";
import HuggingFace from "@lobehub/icons/es/HuggingFace";
import Ibm from "@lobehub/icons/es/IBM";
import Kimi from "@lobehub/icons/es/Kimi";
import Kling from "@lobehub/icons/es/Kling";
import Liquid from "@lobehub/icons/es/Liquid";
import Meta from "@lobehub/icons/es/Meta";
import Microsoft from "@lobehub/icons/es/Microsoft";
import Minimax from "@lobehub/icons/es/Minimax";
import Mistral from "@lobehub/icons/es/Mistral";
import Nvidia from "@lobehub/icons/es/Nvidia";
import OpenAI from "@lobehub/icons/es/OpenAI";
import OpenRouter from "@lobehub/icons/es/OpenRouter";
import Perplexity from "@lobehub/icons/es/Perplexity";
import Qwen from "@lobehub/icons/es/Qwen";
import Reka from "@lobehub/icons/es/Reka";
import Runway from "@lobehub/icons/es/Runway";
import Stepfun from "@lobehub/icons/es/Stepfun";
import Tencent from "@lobehub/icons/es/Tencent";
import XiaomiMiMo from "@lobehub/icons/es/XiaomiMiMo";
import ZAI from "@lobehub/icons/es/ZAI";

type Glyph = ComponentType<{ size?: number | string; style?: CSSProperties }> & {
  Color?: ComponentType<{ size?: number | string; style?: CSSProperties }>;
  colorPrimary?: string;
};

function readable(color?: string) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return "#111827";
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.72 ? "#111827" : color;
}

function mark(Icon: Glyph): ComponentType<{ size?: number }> {
  const Color = Icon.Color;
  const tint = readable(Icon.colorPrimary);
  return function Brand({ size = 28 }) {
    if (Color) return <Color size={size} />;
    return <Icon size={size} style={{ color: tint }} />;
  };
}

const MARKS: Record<string, ComponentType<{ size?: number }>> = {
  openai: mark(OpenAI),
  anthropic: mark(Claude),
  google: mark(Gemini),
  meta: mark(Meta),
  mistral: mark(Mistral),
  deepseek: mark(DeepSeek),
  xai: mark(Grok),
  qwen: mark(Qwen),
  minimax: mark(Minimax),
  perplexity: mark(Perplexity),
  moonshot: mark(Kimi),
  zai: mark(ZAI),
  cohere: mark(Cohere),
  liquid: mark(Liquid),
  stepfun: mark(Stepfun),
  bfl: mark(Bfl),
  runway: mark(Runway),
  kling: mark(Kling),
  bytedance: mark(ByteDance),
  groq: mark(Groq),
  openrouter: mark(OpenRouter),
  nvidia: mark(Nvidia),
  amazon: mark(Aws),
  ai21: mark(Ai21),
  fireworks: mark(Fireworks),
  baidu: mark(Baidu),
  tencent: mark(Tencent),
  xiaomi: mark(XiaomiMiMo),
  microsoft: mark(Microsoft),
  huggingface: mark(HuggingFace),
  reka: mark(Reka),
  ibm: mark(Ibm),
  aion: mark(AionLabs),
  cerebras: mark(Cerebras),
  stability: mark(Stability),
  elevenlabs: mark(ElevenLabs),
  ollama: mark(Ollama),
  voyage: mark(Voyage),
  jina: mark(Jina),
  ideogram: mark(Ideogram),
  lambda: mark(Lambda),
  luma: mark(Luma),
  deepinfra: mark(DeepInfra),
  hyperbolic: mark(Hyperbolic),
  assemblyai: mark(AssemblyAI),
  sambanova: mark(SambaNova),
  novita: mark(Novita),
};

const ALIASES: Record<string, string> = {
  "x-ai": "xai",
  gemini: "google",
  "meta-llama": "meta",
  llama: "meta",
  mistralai: "mistral",
  alibaba: "qwen",
  moonshotai: "moonshot",
  kimi: "moonshot",
  "z-ai": "zai",
  zhipu: "zai",
  glm: "zai",
  liquidai: "liquid",
  "black-forest-labs": "bfl",
  flux: "bfl",
  kwaivgi: "kling",
  "bytedance-seed": "bytedance",
  seedream: "bytedance",
  aws: "amazon",
  bedrock: "amazon",
  azure: "microsoft",
  vertex: "google",
  nova: "amazon",
  yi: "01ai",
  "ibm-granite": "ibm",
  rekaai: "reka",
  "aion-labs": "aion",
};

export function ProviderMark({ provider, size = 28 }: { provider: string; size?: number }) {
  const key = ALIASES[provider.toLowerCase()] ?? provider.toLowerCase();
  const Icon = MARKS[key];
  if (!Icon) {
    const letter = (provider.replace(/[^a-z0-9]/gi, "")[0] ?? "?").toUpperCase();
    return (
      <span
        aria-hidden
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#E5E7EB] text-[11px] font-semibold text-[#374151]"
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }}
      >
        {letter}
      </span>
    );
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <Icon size={size} />
    </span>
  );
}

export function SpeedBadges({ speed, cost }: { speed: string; cost: string }) {
  const speedLabel = speed === "fast" ? "Fast" : speed === "slow" ? "Slow" : "Steady";
  const costLabel = cost === "low" ? "Low cost" : cost === "high" ? "High cost" : "Mid cost";
  return (
    <span className="flex gap-1">
      <span className="rounded-full bg-amber-soft px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber">{speedLabel}</span>
      <span className="rounded-full bg-amber-soft px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber">{costLabel}</span>
    </span>
  );
}
