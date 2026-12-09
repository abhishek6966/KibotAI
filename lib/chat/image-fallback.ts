export type ImageFallbackDecision = "yes" | "no" | null;
export const IMAGE_CONFIRMATION_STATUS = "awaiting_image_confirmation";

export function imageFallbackDecision(message: string): ImageFallbackDecision {
  const content = message.trim().toLowerCase();
  if (/^(?:y|yes|yeah|yep|sure|ok|okay|go ahead|do it|please do|please (?:create|draw|make)(?: it)?)(?:\b|[,!.?])/.test(content)) {
    return "yes";
  }
  if (/^(?:n|no|nope|not now|cancel|never mind|nevermind)(?:\b|[,!.?])/.test(content)) {
    return "no";
  }
  return null;
}

export function pendingImagePrompt(message: { role: string; status: string; attachmentsJson: string }) {
  if (message.role !== "assistant" || message.status !== IMAGE_CONFIRMATION_STATUS) return null;
  try {
    const attachments: unknown = JSON.parse(message.attachmentsJson);
    if (!Array.isArray(attachments)) return null;
    const request = attachments.find((item) =>
      typeof item === "object" &&
      item !== null &&
      "kind" in item &&
      item.kind === "python-image-confirmation",
    );
    if (!request || typeof request !== "object" || !("prompt" in request) || typeof request.prompt !== "string") return null;
    return request.prompt.trim() || null;
  } catch {
    return null;
  }
}
