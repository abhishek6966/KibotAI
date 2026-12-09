"use client";

import { useEffect, useState } from "react";
import { TerminalPanel } from "@/components/terminal/panel";

export function AgentTerminal() {
  const [project, setProject] = useState<{ id: string; name: string; rootPath: string } | null>(null);
  useEffect(() => {
    void fetch("/api/projects").then((response) => response.json()).then((body) => {
      const found = (body.projects ?? []).find((item: { rootPath?: string }) => item.rootPath);
      if (found) setProject(found);
    }).catch(() => undefined);
  }, []);
  if (!project) return <p className="mt-6 text-sm text-muted">Create a project folder to open a terminal. The agent stays inside that root.</p>;
  return (
    <section className="mt-6">
      <h2 className="font-medium">Terminal · {project.name}</h2>
      <TerminalPanel projectId={project.id} root={project.rootPath} />
    </section>
  );
}
