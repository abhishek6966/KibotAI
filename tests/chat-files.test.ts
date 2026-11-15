import { describe, expect, it } from "vitest";
import { acceptFileBody, fileName, isRefusal, requestedFile, resolveChatFile } from "@/lib/chat/files";
import { generatedImageName } from "@/lib/chat/image-file";
import { focusUserContent, firstLine, toggleReaction } from "@/lib/chat/reply";
import { markdownToBlocks } from "@/lib/docs/export";

const refusal = "I can't create or send binary files like .doc or .docx. Copy this into Word.";
const article = "# Monkeys\n\nMonkeys are primates. Monkeys live in groups. Monkeys have tails.\n\n| Trait | New World | Old World |\n| --- | --- | --- |\n| Tail | Usually present | Absent |\n\n- Troops\n- **Prehensile** tails in some species";

describe("chat file requests", () => {
  it("turns a doc request into docx and leaves a plain question alone", () => {
    expect(requestedFile("build doc file for it")).toBe("docx");
    expect(requestedFile("export this as a pdf")).toBe("pdf");
    expect(requestedFile("create an xlsx of the prices")).toBe("xlsx");
    expect(requestedFile("make a pptx of the pitch")).toBe("pptx");
    expect(requestedFile("what is flax?")).toBeNull();
  });

  it("never lets a refusal become the file", () => {
    expect(isRefusal(refusal)).toBe(true);
    expect(acceptFileBody(refusal)).toBeNull();
    const plan = resolveChatFile({ request: "build doc file for it", earlier: [article, refusal] });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.body).toContain("primates");
    expect(plan.body).not.toMatch(/can't create|binary files|into Word/);
    expect(plan.name).toBe("Monkeys-Overview.docx");
    expect(plan.ack).toBe("Here is your Word document.");
    expect(plan.name).not.toMatch(/can-t-create|binary/i);
    const blocked = resolveChatFile({ request: "build a docx file about linen", earlier: [], modelOutput: refusal });
    expect(blocked.ok).toBe(false);
    expect(JSON.stringify(blocked)).not.toMatch(/binary files|into Word/);
    expect(fileName("I can't create or send binary files", "docx")).not.toBe(plan.name);
  });

  it("keeps headings, emphasis, lists, and tables in the document blocks", () => {
    const blocks = markdownToBlocks(article);
    expect(blocks.some((block) => block.kind === "h1")).toBe(true);
    expect(blocks.some((block) => block.kind === "li")).toBe(true);
    const table = blocks.find((block) => block.kind === "table");
    expect(table && table.kind === "table" ? table.rows[1] : []).toEqual(["Tail", "Usually present", "Absent"]);
    const emphasis = blocks.find((block) => block.kind === "li" && block.inlines.some((part) => part.bold));
    expect(emphasis && emphasis.kind === "li" ? emphasis.inlines.some((part) => part.bold && part.text === "Prehensile") : false).toBe(true);
  });
});

describe("generated image filenames", () => {
  it("keeps requested filenames but matches the actual image MIME type", () => {
    expect(generatedImageName("give cow.png file", "image/png")).toBe("cow.png");
    expect(generatedImageName("give cow.png file", "image/jpeg")).toBe("cow.jpg");
    expect(generatedImageName("give me a cow JPEG file", "image/png")).toBe("cow.png");
  });
});

describe("reply focus", () => {
  it("passes the quoted message as focused context and keeps the new question", () => {
    const focused = focusUserContent("What about the tail?", article);
    expect(focused).toContain("focused context");
    expect(focused).toContain("Monkeys are primates");
    expect(focused.trim().endsWith("What about the tail?")).toBe(true);
    expect(firstLine(article)).toBe("Monkeys");
    expect(toggleReaction(["👍"], "👍")).toEqual([]);
    expect(toggleReaction(["👍"], "❤️")).toEqual(["👍", "❤️"]);
  });
});
