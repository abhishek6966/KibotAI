import { execFile } from "node:child_process";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { blockTerminal, permissionMap } from "@/lib/agents/permissions";
import { LIMITS, classifyCommand, detectPort, loopDecision, parseDiagnostics, proposeDiff, safeEnv } from "@/lib/terminal/policy";
import { blocksLocalShell } from "@/lib/runtime/hosted";

const schema = z.object({
  projectId: z.string(),
  command: z.string().trim().min(1).max(400),
  approved: z.boolean().optional(),
  iteration: z.number().int().min(1).max(5).optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  if (blocksLocalShell()) return fail(new Error("The terminal is off on a hosted deploy."), 403);
  try {
    const body = schema.parse(await request.json());
    const project = await prisma.project.findFirst({ where: { id: body.projectId, userId: user.id } });
    if (!project?.rootPath) return fail(new Error("This project has no folder yet."), 404);
    const permissions = permissionMap(null, []);
    const headerDecision = request.headers.get("x-kibotai-terminal");
    if (blockTerminal(permissions.terminal) || blockTerminal(headerDecision)) return fail(new Error("Terminal is revoked."), 403);
    const decision = classifyCommand(body.command, project.rootPath);
    if (decision === "block") {
      await prisma.agentAudit.create({ data: { userId: user.id, agentName: "terminal", action: "terminal", decision: "block", detail: body.command } }).catch(() => undefined);
      return NextResponse.json({ decision, output: "Blocked. System paths do not run.", diagnostics: [], port: null });
    }
    if (decision === "ask" && !body.approved) {
      await prisma.agentAudit.create({ data: { userId: user.id, agentName: "terminal", action: "terminal", decision: "ask", detail: body.command } }).catch(() => undefined);
      return NextResponse.json({ decision: "ask", output: "Approval required before this command runs.", diagnostics: [], port: null });
    }
    const output = await run(body.command, project.rootPath, body.approved === true);
    if (output.needsApproval) {
      return NextResponse.json({ decision: "ask", output: output.text, diagnostics: [], port: null });
    }
    const diagnostics = parseDiagnostics(output.text);
    const iteration = body.iteration ?? 1;
    const next = loopDecision(output.code, iteration);
    await prisma.project.update({ where: { id: project.id }, data: { lastCommand: body.command, lastRunAt: new Date(), activityAt: new Date() } });
    await prisma.agentAudit.create({ data: { userId: user.id, agentName: "terminal", action: "terminal", decision: "allow", detail: body.command.slice(0, 200) } }).catch(() => undefined);
    return NextResponse.json({
      decision: "allow",
      output: output.text,
      code: output.code,
      diagnostics,
      proposal: diagnostics[0] ? proposeDiff(diagnostics[0]) : "",
      port: detectPort(output.text),
      loop: next,
      iteration,
    });
  } catch (error) {
    return fail(error);
  }
}

async function run(command: string, cwd: string, approved: boolean): Promise<{ text: string; code: number; needsApproval?: boolean }> {
  if (process.env.KIBOTAI_HOST_URL && process.env.KIBOTAI_HOST_TOKEN) {
    const response = await fetch(`${process.env.KIBOTAI_HOST_URL}/action`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.KIBOTAI_HOST_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "command", command, root: cwd, approved }),
    });
    const body = await response.json();
    if (body.needsApproval) return { text: String(body.message || "Approval required before this command runs."), code: 0, needsApproval: true };
    return { text: String(body.message || ""), code: body.ok ? 0 : 1, needsApproval: false };
  }
  const shell = process.platform === "win32" ? "cmd.exe" : "bash";
  const args = process.platform === "win32" ? ["/d", "/c", command] : ["-lc", command];
  return new Promise<{ text: string; code: number }>((resolve) => {
    execFile(shell, args, { cwd, env: safeEnv(process.env) as NodeJS.ProcessEnv, timeout: LIMITS.timeoutMs, maxBuffer: LIMITS.maxBuffer, windowsHide: true }, (error, stdout, stderr) => {
      const text = `${stdout || ""}${stderr || ""}`.slice(0, LIMITS.maxBuffer);
      const code = error && "code" in error && typeof error.code === "number" ? error.code : error ? 1 : 0;
      resolve({ text, code });
    });
  });
}
