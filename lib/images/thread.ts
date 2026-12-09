import { addVersion, type ImageVersion } from "@/lib/images/library-index";

export type ImageThreadMethod = "gemini-edit" | "openai-edit" | "nvidia-img2img" | "regenerate";

export type ImageThreadTurn = {
  id: string;
  role: "user" | "assistant";
  text: string;
  versionId?: string;
  preview?: string;
  method?: ImageThreadMethod;
  labeled?: boolean;
  createdAt: string;
};

export type ImageThreadMeta = {
  prompt?: string;
  seed?: number;
  provider?: string;
  model?: string;
  ratio?: string;
  parentId?: string;
  thread?: ImageThreadTurn[];
  activeVersionId?: string;
};

export function composeEditPrompt(original: string, instruction: string) {
  const base = original.replace(/\s+/g, " ").trim() || "the current photograph";
  const change = instruction.replace(/\s+/g, " ").trim();
  return `${base}. Apply this change: ${change}. Keep the same subject, camera, and composition. Photoreal, no watermark, no logo, no text overlay.`;
}

export function methodLabel(method?: ImageThreadMethod, labeled?: boolean) {
  if (method === "gemini-edit") return "Gemini image edit of the current file";
  if (method === "openai-edit") return "OpenAI image edit of the current file";
  if (method === "nvidia-img2img") return "NVIDIA img2img of the current file";
  if (method === "regenerate" || labeled) return "Regenerated with a modified prompt (not a pixel edit of the original)";
  return "Image update";
}

export function rootImageHref(id: string) {
  return `/images/${id}`;
}

export function threadFromMeta(meta: ImageThreadMeta, versions: ImageVersion[]): ImageThreadTurn[] {
  if (meta.thread?.length) return meta.thread;
  const first = versions[0];
  if (!first) return [];
  return [
    {
      id: first.id,
      role: "assistant",
      text: first.prompt || "Generated image",
      versionId: first.id,
      preview: first.preview,
      createdAt: first.createdAt,
    },
  ];
}

export function appendEdit(previous: ImageVersion, next: Omit<ImageVersion, "parentId">) {
  return addVersion(previous, next);
}
