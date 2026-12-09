"use client";

import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ShimmerLine } from "@/components/ui/bits";

function TableWrap({ children }: { children?: ReactNode }) {
  return (
    <div className="table-scroll">
      <table>{children}</table>
    </div>
  );
}

export function MessageBody({ content, onTextSelect }: { content: string; onTextSelect?: (text: string, rect: DOMRect) => void }) {
  return (
    <div
      className="prose-chat text-[15px] leading-relaxed"
      onMouseUp={() => {
        if (!onTextSelect) return;
        const selection = window.getSelection();
        const text = selection?.toString().trim() ?? "";
        if (text.length < 2 || !selection?.rangeCount) return;
        onTextSelect(text, selection.getRangeAt(0).getBoundingClientRect());
      }}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: TableWrap,
          th: ({ children }) => <th>{children}</th>,
          td: ({ children }) => <td>{children}</td>,
        }}
      >
        {content || " "}
      </ReactMarkdown>
    </div>
  );
}

export function UserBubble({ content, onTextSelect }: { content: string; onTextSelect?: (text: string, rect: DOMRect) => void }) {
  return (
    <div
      className="ml-auto max-w-[min(560px,90%)] rounded-3xl bg-ink px-4 py-3 text-sm text-white dark:bg-white dark:text-ink"
      onMouseUp={() => {
        if (!onTextSelect) return;
        const selection = window.getSelection();
        const text = selection?.toString().trim() ?? "";
        if (text.length < 2 || !selection?.rangeCount) return;
        onTextSelect(text, selection.getRangeAt(0).getBoundingClientRect());
      }}
    >
      {content}
    </div>
  );
}

export function Generating({ label = "Generating..." }: { label?: string }) {
  return (
    <div className="space-y-2" aria-live="polite">
      <p className="text-sm text-muted">{label}</p>
      <ShimmerLine />
      <ShimmerLine className="w-2/3" />
    </div>
  );
}
