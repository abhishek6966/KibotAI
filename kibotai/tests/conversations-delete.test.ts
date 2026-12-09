import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiUser: vi.fn(),
  ensureSearch: vi.fn(),
  conversationDeleteMany: vi.fn(),
  searchDocFindMany: vi.fn(),
  searchDocDeleteMany: vi.fn(),
  executeRawUnsafe: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    conversation: { deleteMany: mocks.conversationDeleteMany },
    searchDoc: { findMany: mocks.searchDocFindMany, deleteMany: mocks.searchDocDeleteMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/server/http", () => ({
  apiUser: mocks.apiUser,
  unauthorized: () => new Response(JSON.stringify({ error: "Sign in to continue." }), { status: 401 }),
  fail: (_error: unknown, status = 400) => new Response(JSON.stringify({ error: "Request failed." }), { status }),
}));
vi.mock("@/lib/server/memory", () => ({ ensureSearch: mocks.ensureSearch }));

import { DELETE } from "@/app/api/conversations/route";
import { DELETE as DELETE_ONE } from "@/app/api/conversations/[id]/route";

describe("DELETE /api/conversations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiUser.mockResolvedValue({ id: "user-1" });
    mocks.ensureSearch.mockResolvedValue(undefined);
    mocks.searchDocFindMany.mockResolvedValue([{ id: "chat-search-1" }]);
    mocks.conversationDeleteMany.mockResolvedValue({ count: 3 });
    mocks.searchDocDeleteMany.mockResolvedValue({ count: 1 });
    mocks.executeRawUnsafe.mockResolvedValue(1);
    mocks.transaction.mockImplementation(async (callback) => callback({
      conversation: { deleteMany: mocks.conversationDeleteMany },
      searchDoc: { deleteMany: mocks.searchDocDeleteMany },
      $executeRawUnsafe: mocks.executeRawUnsafe,
    }));
  });

  it("deletes only the signed-in user's chats and their indexed copies", async () => {
    const response = await DELETE();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: 3 });
    expect(mocks.conversationDeleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
    expect(mocks.searchDocDeleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", kind: "chat" } });
    expect(mocks.executeRawUnsafe).toHaveBeenCalledWith("DELETE FROM search_fts WHERE docId = ?", "chat-search-1");
  });

  it("does not delete anything for an unauthenticated request", async () => {
    mocks.apiUser.mockResolvedValue(null);

    const response = await DELETE();

    expect(response.status).toBe(401);
    expect(mocks.conversationDeleteMany).not.toHaveBeenCalled();
    expect(mocks.ensureSearch).not.toHaveBeenCalled();
  });

  it("deletes one owned conversation and its indexed copy", async () => {
    mocks.conversationDeleteMany.mockResolvedValue({ count: 1 });
    const response = await DELETE_ONE(
      new Request("http://localhost/api/conversations/chat-1", { method: "DELETE" }),
      { params: Promise.resolve({ id: "chat-1" }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: 1 });
    expect(mocks.conversationDeleteMany).toHaveBeenCalledWith({ where: { id: "chat-1", userId: "user-1" } });
    expect(mocks.searchDocDeleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", kind: "chat", refId: "chat-1" } });
    expect(mocks.executeRawUnsafe).toHaveBeenCalledWith("DELETE FROM search_fts WHERE docId = ?", "chat-search-1");
  });

  it("returns not found without touching search data for another user's chat", async () => {
    mocks.conversationDeleteMany.mockResolvedValue({ count: 0 });
    const response = await DELETE_ONE(
      new Request("http://localhost/api/conversations/other-chat", { method: "DELETE" }),
      { params: Promise.resolve({ id: "other-chat" }) },
    );

    expect(response.status).toBe(404);
    expect(mocks.searchDocDeleteMany).not.toHaveBeenCalled();
    expect(mocks.executeRawUnsafe).not.toHaveBeenCalled();
  });
});
