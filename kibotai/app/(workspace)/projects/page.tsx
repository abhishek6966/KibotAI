import { readdirSync, existsSync } from "node:fs";
import path from "node:os";
import nodePath from "node:path";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { CreateProject } from "@/components/projects/create-form";

export default async function ProjectsPage() {
  const user = await requireUser();
  const projects = await prisma.project.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" } });
  const suggested = nodePath.join(path.homedir(), "KibotAI Projects");
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-3xl font-medium">Projects</h1>
      <p className="text-muted">Each agent project is a folder on disk. Commands stay inside that folder.</p>
      <CreateProject suggested={suggested} />
      <ul className="mt-6 space-y-3">
        {projects.map((project) => {
          const files = project.rootPath && existsSync(project.rootPath) ? readdirSync(project.rootPath).slice(0, 8) : [];
          return (
            <li key={project.id}>
              <Link className="block rounded-[var(--radius-card)] border border-line bg-surface p-4" href={`/projects/${project.id}`}>
                <span className="font-medium">{project.name}</span>
                <p className="text-sm text-muted">{project.rootPath || project.description}</p>
                <p className="mt-1 text-xs text-muted">{files.length ? files.join(" · ") : "No folder yet"}{project.lastRunAt ? ` · last run ${project.lastRunAt.toISOString()}` : ""}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
