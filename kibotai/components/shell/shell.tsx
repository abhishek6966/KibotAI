"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Clapperboard, FileText, Folder, Globe, Image as ImageIcon, LayoutGrid, Menu, PanelLeft, Presentation, Search, Sparkles, SquarePen, ChevronDown, Trash2 } from "lucide-react";
import { brand } from "@/lib/brand";
import { dayGroup, cn } from "@/lib/utils";
import type { HistoryItem, PublicUser } from "@/lib/types";
import { LogoMark } from "@/components/brand/logo";
import { Mascot } from "@/components/mascot/mascot";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Palette, PaletteInput, Kbd } from "@/components/ui/bits";
import { Menu as Drop, MenuContent, MenuItem, MenuTrigger, Tip, TipContent, TipTrigger, TooltipProvider } from "@/components/ui/menu";
import { defaultMascot } from "@/lib/mascot";
import { AgentDock } from "@/components/agents/dock";
import { AGENT_THREAD_CACHE_PREFIX } from "@/lib/agents/dock-state";

const NAV = [
  { href: "/home", label: "New Chat", icon: SquarePen, exact: true },
  { href: "/images", label: "Image Studio", icon: ImageIcon },
  { href: "/videos", label: "Video Studio", icon: Clapperboard },
  { href: "/slides", label: "Slides", icon: Presentation },
  { href: "/websites", label: "Websites", icon: Globe },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/sheets", label: "Sheets", icon: FileText },
  { href: "/research", label: "Research", icon: Sparkles },
  { href: "/experts", label: "Experts", icon: Sparkles },
  { href: "/projects", label: "Projects", icon: Folder },
  { href: "/library", label: "Library", icon: LayoutGrid },
];

export function Shell({ user, history, children }: { user: PublicUser; history: HistoryItem[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [palette, setPalette] = useState(false);
  const [clearChatsOpen, setClearChatsOpen] = useState(false);
  const [clearingChats, setClearingChats] = useState(false);
  const [clearChatsError, setClearChatsError] = useState("");
  const [chatToDelete, setChatToDelete] = useState<HistoryItem | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [deleteChatError, setDeleteChatError] = useState("");
  const [deletedChatIds, setDeletedChatIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const stored = localStorage.getItem("kibotai-collapsed");
    if (stored === "1") setCollapsed(true);
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = useMemo(() => {
    const buckets: Record<string, HistoryItem[]> = { Today: [], Yesterday: [], Earlier: [] };
    for (const item of history) buckets[dayGroup(item.activityAt)]?.push(item);
    return buckets;
  }, [history]);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  async function clearChats() {
    setClearingChats(true);
    setClearChatsError("");
    try {
      const response = await fetch("/api/conversations", { method: "DELETE" });
      if (!response.ok) throw new Error("Could not clear chat history.");
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(AGENT_THREAD_CACHE_PREFIX)) localStorage.removeItem(key);
      }
      window.dispatchEvent(new Event("kibotai:chats-cleared"));
      setClearChatsOpen(false);
      router.push("/home");
      router.refresh();
    } catch {
      setClearChatsError("Couldn't clear chat history. Please try again.");
    } finally {
      setClearingChats(false);
    }
  }

  async function deleteChat() {
    if (!chatToDelete) return;
    setDeletingChat(true);
    setDeleteChatError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(chatToDelete.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete this chat.");
      const deletedHref = chatToDelete.href;
      setDeletedChatIds((current) => new Set(current).add(chatToDelete.id));
      setChatToDelete(null);
      if (`${window.location.pathname}${window.location.search}` === deletedHref) router.push("/home");
      router.refresh();
    } catch {
      setDeleteChatError("Couldn't delete this chat. Please try again.");
    } finally {
      setDeletingChat(false);
    }
  }

  const sidebar = (instance: "desktop" | "mobile") => (
    <aside className={cn("flex h-full min-h-0 flex-col border-r border-line bg-sidebar", collapsed ? "w-[76px]" : "w-[248px]")}>
      <div data-testid="sidebar-header" className="shrink-0">
        <div className="flex items-center justify-between px-3 py-3">
          <Link href="/" aria-label={brand.name} className="inline-flex h-11 w-11 items-center justify-center"><LogoMark /></Link>
          {collapsed ? null : (
            <span className="flex gap-1">
              <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-black/5" aria-label="Search" onClick={() => setPalette(true)}><Search className="h-4 w-4" /></button>
              <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-black/5" aria-label="Collapse sidebar" onClick={() => { setCollapsed(true); localStorage.setItem("kibotai-collapsed", "1"); }}><PanelLeft className="h-4 w-4" /></button>
            </span>
          )}
        </div>
        {collapsed ? (
          <button type="button" className="mx-auto mb-2 inline-flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-black/5" aria-label="Expand sidebar" onClick={() => { setCollapsed(false); localStorage.setItem("kibotai-collapsed", "0"); }}>
            <PanelLeft className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <div data-testid="sidebar-scroll" className="min-h-0 flex-1 overflow-y-auto">
      <nav className="shrink-0 px-2" aria-label="Studios">
        {NAV.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          const Icon = item.icon;
          const link = (
            <Link href={item.href} aria-current={active ? "page" : undefined} className={cn("mb-0.5 flex h-11 items-center gap-2 rounded-[10px] px-2.5 text-sm", active ? "bg-surface font-medium text-ink shadow-sm" : "text-muted hover:bg-black/5", collapsed && "justify-center px-0")}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {collapsed ? null : <span className="truncate">{item.label}</span>}
            </Link>
          );
          return collapsed ? <Tip key={item.href}><TipTrigger asChild>{link}</TipTrigger><TipContent>{item.label}</TipContent></Tip> : <div key={item.href}>{link}</div>;
        })}
      </nav>
      <div className="mt-4 shrink-0 px-2">
        {collapsed ? null : Object.entries(groups).map(([label, items]) => items.some((item) => !deletedChatIds.has(item.id)) ? (
          <section key={label} className="mb-4">
            <h2 className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted">{label}</h2>
            <ul>
              {items.filter((item) => !deletedChatIds.has(item.id)).map((item) => (
                <li key={`${item.kind}-${item.id}`} className="group">
                  <div className="flex items-center rounded-[10px] hover:bg-black/5">
                    <Link href={item.href} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-2 text-[13px] text-ink">
                      {item.mascot ? <Mascot config={item.mascot} size={18} state="idle" /> : <HistoryIcon kind={item.kind} />}
                      <span className="truncate">{item.title}</span>
                    </Link>
                    {item.isConversation ? (
                      <button
                        type="button"
                        aria-label={`Delete chat ${item.title}`}
                        title="Delete chat"
                        className="mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted opacity-100 hover:bg-black/10 hover:text-danger focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                        onClick={() => { setDeleteChatError(""); setChatToDelete(item); }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null)}
      </div>
      </div>
      <div className="mt-auto shrink-0 p-2">
        <Drop>
          <MenuTrigger id={`${instance}-account-menu-trigger`} aria-label={`Account menu for ${user.name}`} className={cn("flex w-full items-center gap-2 rounded-2xl px-2 py-2 text-left hover:bg-black/5", collapsed && "justify-center")}>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-danger text-sm font-medium text-white" aria-hidden>{user.name.slice(0, 1).toUpperCase()}</span>
            {collapsed ? null : (
              <>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{user.name}</span>
                <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
              </>
            )}
          </MenuTrigger>
          <MenuContent side="top" align="start">
            <MenuItem onSelect={() => router.push("/settings/profile")}>Profile</MenuItem>
            <MenuItem onSelect={() => router.push("/settings/keys")}>API keys</MenuItem>
            <MenuItem onSelect={() => router.push("/team")}>Team</MenuItem>
            <MenuItem onSelect={() => { setClearChatsError(""); setClearChatsOpen(true); }}>Clear chat history</MenuItem>
            <MenuItem onSelect={() => void signOut()}>Sign out</MenuItem>
          </MenuContent>
        </Drop>
      </div>
    </aside>
  );

  return (
    <TooltipProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
      <div className="fixed inset-0 flex overflow-hidden bg-background text-ink">
        <div className="hidden h-full min-h-0 md:block">{sidebar("desktop")}</div>
        {mobile ? <div className="fixed inset-0 z-40 md:hidden"><button className="absolute inset-0 bg-black/40" aria-label="Close menu" onClick={() => setMobile(false)} /><div className="relative h-full w-[248px]">{sidebar("mobile")}</div></div> : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2 md:hidden">
            <button type="button" className="inline-flex h-11 w-11 items-center justify-center" aria-label="Open menu" onClick={() => setMobile(true)}><Menu className="h-5 w-5" /></button>
            <LogoMark className="h-8 w-8" />
            <span className="text-sm font-medium">{brand.name}</span>
          </div>
          <div className="flex min-h-0 flex-1">
            <main id="main" className="min-h-0 min-w-0 flex-1 overflow-auto">{children}</main>
            <AgentDock />
          </div>
        </div>
      </div>
      <Dialog open={palette} onOpenChange={setPalette}>
        <DialogContent className="p-3">
          <DialogTitle className="px-2 pt-2 text-sm text-muted">Jump to <Kbd>⌘K</Kbd></DialogTitle>
          <Palette label="Command palette" onValueChange={() => undefined}>
            <PaletteInput placeholder={`Search ${brand.name}`} autoFocus />
            <Palette.List className="mt-2 max-h-80 overflow-auto">
              <Palette.Empty className="px-3 py-6 text-sm text-muted">Nothing matches.</Palette.Empty>
              <Palette.Group heading="Go" className="text-xs text-muted">
                {[...NAV, { href: "/team", label: "Team", icon: Sparkles }, { href: "/research", label: "Research", icon: Sparkles }, { href: "/search", label: "Search history", icon: Search }, { href: "/settings/keys", label: "API keys", icon: Search }].map((item) => (
                  <Palette.Item key={item.href} value={item.label} className="rounded-[10px] px-3 py-2 text-sm text-ink aria-selected:bg-sidebar" onSelect={() => { setPalette(false); router.push(item.href); }}>
                    {item.label}
                  </Palette.Item>
                ))}
              </Palette.Group>
            </Palette.List>
          </Palette>
        </DialogContent>
      </Dialog>
      <Dialog open={clearChatsOpen} onOpenChange={(open) => { if (clearingChats) return; setClearChatsOpen(open); if (!open) setClearChatsError(""); }}>
        <DialogContent className="w-[min(480px,calc(100vw-24px))] max-w-md p-6" hideClose={clearingChats}>
          <DialogTitle className="pr-10 text-lg font-medium">Clear all chat history?</DialogTitle>
          <DialogDescription className="mt-3 text-sm text-muted">
            This permanently deletes all chat and agent conversation threads and their messages. Agents, saved memories, projects, generated files, provider keys, and settings will remain. This cannot be undone.
          </DialogDescription>
          {clearChatsError ? <p className="mt-3 text-sm text-danger" role="alert">{clearChatsError}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" disabled={clearingChats} onClick={() => setClearChatsOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={clearingChats} onClick={() => void clearChats()}>{clearingChats ? "Deleting…" : "Delete all chats"}</Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(chatToDelete)} onOpenChange={(open) => { if (deletingChat) return; if (!open) { setChatToDelete(null); setDeleteChatError(""); } }}>
        <DialogContent className="w-[min(480px,calc(100vw-24px))] max-w-md p-6" hideClose={deletingChat}>
          <DialogTitle className="pr-10 text-lg font-medium">Delete this chat?</DialogTitle>
          <DialogDescription className="mt-3 text-sm text-muted">
            “{chatToDelete?.title}” and its messages will be permanently deleted. This cannot be undone.
          </DialogDescription>
          {deleteChatError ? <p className="mt-3 text-sm text-danger" role="alert">{deleteChatError}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" disabled={deletingChat} onClick={() => setChatToDelete(null)}>Cancel</Button>
            <Button variant="danger" disabled={deletingChat} onClick={() => void deleteChat()}>{deletingChat ? "Deleting…" : "Delete chat"}</Button>
          </div>
        </DialogContent>
      </Dialog>
      <span className="hidden">{defaultMascot(0).color}</span>
    </TooltipProvider>
  );
}

function HistoryIcon({ kind }: { kind: string }) {
  const Icon = kind === "image" ? ImageIcon : kind === "video" ? Clapperboard : kind === "slides" || kind === "deck" ? Presentation : kind === "website" || kind === "site" ? Globe : kind === "document" || kind === "doc" ? FileText : kind === "compare" || kind === "debate" ? LayoutGrid : SquarePen;
  return <Icon className="h-3.5 w-3.5 text-muted" aria-hidden />;
}
