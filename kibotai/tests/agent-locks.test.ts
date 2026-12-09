import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  createMany: vi.fn(),
  deleteMany: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  prisma: {
    agentRunLock: {
      createMany: mocks.createMany,
      deleteMany: mocks.deleteMany,
    },
  },
}));

import { AgentBusyError, acquireAgentRunLocks, releaseAgentRunLocks } from "@/lib/agents/locks";

describe("agent run locks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("cleans expired locks and deduplicates participants", async () => {
    const now = new Date("2025-01-01T00:00:00.000Z");
    await acquireAgentRunLocks({ userId: "user-1", agentIds: ["lead", "scout", "scout"], runId: "run-1", now });

    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", createdAt: { lt: new Date(now.getTime() - 11 * 60_000) } },
    });
    expect(mocks.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "user-1", agentId: "lead", runId: "run-1" },
        { userId: "user-1", agentId: "scout", runId: "run-1" },
      ],
    });
  });

  it("reports a busy agent without hiding other database errors", async () => {
    mocks.createMany.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("duplicate", {
      code: "P2002",
      clientVersion: "test",
    }));

    await expect(acquireAgentRunLocks({ userId: "user-1", agentIds: ["scout"], runId: "run-2" }))
      .rejects.toBeInstanceOf(AgentBusyError);

    const failure = new Error("database unavailable");
    mocks.createMany.mockRejectedValueOnce(failure);
    await expect(acquireAgentRunLocks({ userId: "user-1", agentIds: ["scout"], runId: "run-3" }))
      .rejects.toBe(failure);
  });

  it("releases only the locks owned by a completed run", async () => {
    await releaseAgentRunLocks("user-1", "run-4");
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1", runId: "run-4" } });
  });
});
