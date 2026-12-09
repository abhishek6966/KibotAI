import { describe, expect, it } from "vitest";
import { extractConversationSearchTerm, formatConversationCounts, isConversationCountQuery } from "@/lib/agents/history";
import { permissionMap, revokePermission } from "@/lib/agents/permissions";

describe("agent chat history", () => {
  it("recognizes count questions about saved conversations", () => {
    expect(isConversationCountQuery("How many chats have we done all time?")).toBe(true);
    expect(isConversationCountQuery("Find my recent project conversation")).toBe(false);
  });

  it("extracts a chat title from a request to summarize it", () => {
    expect(extractConversationSearchTerm("go my hi chat and give all summary of it")).toBe("hi");
    expect(extractConversationSearchTerm("summarize the last chat")).toBeNull();
  });

  it("labels thread counts separately from messages", () => {
    expect(formatConversationCounts({ chats: 12, agentThreads: 2, total: 14 })).toContain("12");
    expect(formatConversationCounts({ chats: 12, agentThreads: 2, total: 14 })).toContain("not individual messages");
  });

  it("allows read-only history by default and respects a revocation", () => {
    expect(permissionMap(null, ["history"]).history).toBe("allow");
    expect(permissionMap(revokePermission(null, "history"), ["history"]).history).toBe("deny");
  });
});
