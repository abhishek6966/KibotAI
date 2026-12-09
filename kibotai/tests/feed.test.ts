import { describe, expect, it } from "vitest";
import { decideApproval, failSteps, instantTurn, withVerified } from "@/lib/assistant/cards";
import { ERRORS, errorCodeFromStatus } from "@/lib/ui/errors";

describe("assistant cards", () => {
  it("acknowledges immediately and holds a draft instead of sending", () => {
    const cards = instantTurn("Send the linen note to the investors");
    expect(cards[0]).toMatchObject({ kind: "ack" });
    expect(cards.some((card) => card.kind === "draft" && card.status === "held")).toBe(true);
    expect(JSON.stringify(cards)).not.toMatch(/sent the email/i);
  });

  it("asks before a destructive line and treats deny as final on the card", () => {
    const cards = instantTurn("Delete the April folder");
    const approval = cards.find((card) => card.kind === "approval");
    expect(approval?.decision).toBe("pending");
    const denied = decideApproval(cards, approval!.id, "deny");
    expect(denied.find((card) => card.kind === "approval")?.decision).toBe("deny");
  });

  it("offers option pills and ends unverified when nothing was checked", () => {
    const cards = instantTurn("Keep the warm tone or the short one?");
    expect(cards.find((card) => card.kind === "question")?.options.length).toBeGreaterThan(1);
    const done = withVerified(cards, false, "Not verified: nothing was checked.");
    expect(done.at(-1)).toMatchObject({ kind: "verified", ok: false });
    const failed = failSteps(cards);
    expect(failed.find((card) => card.kind === "steps")?.items.find((item) => item.label === "Plan")?.state).toBe("error");
  });
});

describe("error copy", () => {
  it("uses one log line and a retry action for every failure", () => {
    for (const copy of Object.values(ERRORS)) {
      expect(copy.title.length).toBeGreaterThan(3);
      expect(copy.action.length).toBeGreaterThan(3);
      expect(copy.log.startsWith("kibotai.error")).toBe(true);
    }
    expect(errorCodeFromStatus(404)).toBe("not_found");
    expect(errorCodeFromStatus(429)).toBe("rate_limit");
    expect(errorCodeFromStatus(403, "permission denied")).toBe("permission_denied");
  });
});
