import { FileSpreadsheet, FileText, Image as ImageIcon, Presentation } from "lucide-react";

export function FileCard({ name, href, mime }: { name: string; href: string; mime: string }) {
  const isDeck = mime === "application/vnd.kibotai.deck+json";
  const Icon = mime.startsWith("image/") ? ImageIcon : mime.includes("sheet") || name.endsWith(".xlsx") ? FileSpreadsheet : isDeck || mime.includes("presentation") || name.endsWith(".pptx") ? Presentation : FileText;
  return (
    <a href={href} download={isDeck ? undefined : name} className="mt-3 flex max-w-md items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-3 py-3 shadow-[var(--shadow)]">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-sidebar"><Icon className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="text-xs text-muted">{isDeck ? "Open presentation" : "Download"}</span>
      </span>
    </a>
  );
}
