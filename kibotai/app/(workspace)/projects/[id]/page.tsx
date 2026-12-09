import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ProjectDesk } from "@/components/agents/project-desk";
import { TerminalPanel } from "@/components/terminal/panel";

function tree(root: string, depth = 0): string[] {
  if (!existsSync(root) || depth > 2) return [];
  return readdirSync(root).slice(0, 20).flatMap((name) => {
    const full = path.join(root, name);
    const line = `${"  ".repeat(depth)}${name}`;
    if (statSync(full).isDirectory()) return [line, ...tree(full, depth + 1)];
    return [line];
  });
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const project = await prisma.project.findFirst({ where: { id, userId: user.id }, include: { files: true } });
  if (!project) notFound();
  const files = project.rootPath ? tree(project.rootPath) : [];
  const explorer = process.platform === "win32" ? `explorer "${project.rootPath}"` : `xdg-open "${project.rootPath}"`;
  const code = `code "${project.rootPath}"`;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-3xl font-medium">{project.name}</h1>
      <p className="text-sm text-muted">{project.rootPath || project.description}</p>
      <p className="mt-2 text-xs text-muted">Open in Explorer: {explorer} · VS Code: {code}</p>
      {files.length ? <pre className="mt-4 rounded-[var(--radius-card)] border border-line bg-sidebar p-3 text-sm">{files.join("\n")}</pre> : null}
      {project.rootPath ? <TerminalPanel projectId={project.id} root={project.rootPath} /> : <p className="mt-4 text-sm text-muted">Create a folder from Projects before opening a terminal.</p>}
      <ProjectDesk files={project.files.map((file) => ({ id: file.id, name: file.name, content: file.content }))} />
    </div>
  );
}
