import { describe, expect, it } from "vitest";
import { imageFallbackDecision, pendingImagePrompt } from "@/lib/chat/image-fallback";

describe("Python image fallback confirmation", () => {
  it("recognizes explicit yes and no answers", () => {
    expect(imageFallbackDecision("Yes, please draw it")).toBe("yes");
    expect(imageFallbackDecision("Go ahead")).toBe("yes");
    expect(imageFallbackDecision("No, not now")).toBe("no");
    expect(imageFallbackDecision("Cancel")).toBe("no");
  });

  it("does not treat an unrelated response as consent", () => {
    expect(imageFallbackDecision("Make it a yellow banana")).toBeNull();
  });

  it("restores only a valid prompt from a pending confirmation message", () => {
    expect(pendingImagePrompt({
      role: "assistant",
      status: "awaiting_image_confirmation",
      attachmentsJson: JSON.stringify([{ kind: "python-image-confirmation", prompt: "draw a banana" }]),
    })).toBe("draw a banana");
    expect(pendingImagePrompt({
      role: "assistant",
      status: "complete",
      attachmentsJson: JSON.stringify([{ kind: "python-image-confirmation", prompt: "draw a banana" }]),
    })).toBeNull();
    expect(pendingImagePrompt({
      role: "assistant",
      status: "awaiting_image_confirmation",
      attachmentsJson: "invalid",
    })).toBeNull();
  });
});
