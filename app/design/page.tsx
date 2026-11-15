"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger, Pop, PopContent, PopTrigger, Tip, TipContent, TipTrigger, TooltipProvider } from "@/components/ui/menu";
import { Badge, Card, Composer, ComposerField, Field, InfoBanner, Range, Segmented, TabsList, TabsRoot, TabsTrigger, TextArea, TextInput, Toggle } from "@/components/ui/bits";
import { ReplyChip } from "@/components/chat/actions";
import { ErrorBanner } from "@/components/ui/status";
import { AgentFeed } from "@/components/assistant/feed";
import { instantTurn } from "@/lib/assistant/cards";
import { ERRORS } from "@/lib/ui/errors";

const OPTIONS = [
  { value: "northstar", label: "Northstar" },
  { value: "fast", label: "Fast chat" },
  { value: "careful", label: "Careful edit" },
];

export default function DesignPage() {
  const [choice, setChoice] = useState("northstar");
  const [range, setRange] = useState(40);
  const [on, setOn] = useState(true);
  const [segment, setSegment] = useState("light");

  return (
    <TooltipProvider>
      <div className="min-h-dvh bg-background text-ink">
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
            <Logo />
            <p className="text-sm text-muted">Design system</p>
          </div>
        </header>
        <main className="mx-auto grid max-w-5xl gap-8 px-4 py-8">
          <section>
            <h1 className="text-3xl font-semibold tracking-tight">Components</h1>
            <p className="mt-2 max-w-2xl text-muted">One radius, shadow, type, and motion timing for the landing page and every studio. Menus, selects, and dialogs take arrow keys, Enter, and Escape.</p>
          </section>
          <Card>
            <h2 className="font-medium">Buttons and badges</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="emerald">Publish</Button>
              <Button variant="danger">Delete</Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge>Neutral</Badge>
              <Badge tone="amber">Amber</Badge>
              <Badge tone="emerald">Ready</Badge>
              <Badge tone="info">Info</Badge>
              <Badge tone="danger">Issue</Badge>
            </div>
          </Card>
          <Card>
            <h2 className="font-medium">Composer</h2>
            <p className="mt-1 text-sm text-muted">The field itself has no outline. Focus lights the container.</p>
            <Composer className="mt-3 p-2">
              <ReplyChip prefix="Replying to" label="Monkeys live in troops" onCancel={() => undefined} />
              <ComposerField placeholder="Ask anything" aria-label="Sample composer" />
            </Composer>
          </Card>
          <Card>
            <h2 className="font-medium">Fields, slider, toggle, tabs</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <Field label="Name"><TextInput placeholder="Harbor Goods" /></Field>
              <Field label="Note"><TextArea rows={3} placeholder="A short brief" /></Field>
            </div>
            <div className="mt-4 max-w-sm"><Range label="Strength" value={range} onChange={setRange} /></div>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <Toggle checked={on} onCheckedChange={setOn} label="Audio" />
              <Segmented label="Theme" value={segment} options={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }]} onChange={setSegment} />
              <TabsRoot defaultValue="one">
                <TabsList>
                  <TabsTrigger value="one">One</TabsTrigger>
                  <TabsTrigger value="two">Two</TabsTrigger>
                </TabsList>
              </TabsRoot>
            </div>
          </Card>
          <Card>
            <h2 className="font-medium">Select, menu, popover, tooltip</h2>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Select label="Route" value={choice} onValueChange={setChoice} options={OPTIONS} />
              <Menu>
                <MenuTrigger className="inline-flex h-11 items-center rounded-full bg-sidebar px-4 text-sm">Menu</MenuTrigger>
                <MenuContent>
                  <MenuItem>Profile</MenuItem>
                  <MenuItem>API keys</MenuItem>
                  <MenuItem>Sign out</MenuItem>
                </MenuContent>
              </Menu>
              <Pop>
                <PopTrigger className="inline-flex h-11 items-center rounded-full border border-line bg-surface px-4 text-sm">Popover</PopTrigger>
                <PopContent>Filters stay next to the control that opened them.</PopContent>
              </Pop>
              <Tip>
                <TipTrigger className="inline-flex h-11 items-center rounded-full bg-sidebar px-4 text-sm">Tooltip</TipTrigger>
                <TipContent>Shown on hover and keyboard focus.</TipContent>
              </Tip>
            </div>
          </Card>
          <Card>
            <h2 className="font-medium">Modal, sheet, toast</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Dialog>
                <DialogTrigger asChild><Button variant="outline">Open modal</Button></DialogTrigger>
                <DialogContent className="w-[min(480px,calc(100vw-24px))] p-6">
                  <DialogTitle className="text-lg font-medium">A quiet dialog</DialogTitle>
                  <DialogDescription className="mt-2 text-sm text-muted">Same surface, radius, and close target as the model picker.</DialogDescription>
                </DialogContent>
              </Dialog>
              <Sheet>
                <SheetTrigger asChild><Button variant="secondary">Open sheet</Button></SheetTrigger>
                <SheetContent>
                  <SheetTitle className="text-lg font-medium">Sheet</SheetTitle>
                  <SheetDescription className="mt-2 text-sm text-muted">Side panel for filters and settings that should not cover the whole studio.</SheetDescription>
                </SheetContent>
              </Sheet>
              <Button variant="ghost" onClick={() => toast("Saved to this workspace.")}>Show toast</Button>
            </div>
          </Card>
          <Card>
            <h2 className="font-medium">Connector and draft</h2>
            <p className="mt-1 text-sm text-muted">Grants, held messages, and notices use these same pieces. No extra radius or color.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="amber">Key missing</Badge>
              <Badge tone="emerald">Granted</Badge>
              <Badge tone="neutral">Denied</Badge>
              <Badge tone="danger">Revoked</Badge>
              <Badge tone="amber">held</Badge>
            </div>
            <div className="mt-3"><InfoBanner>A purchase waits for approval. Card numbers stay in the vault.</InfoBanner></div>
          </Card>
          <Card>
            <h2 className="font-medium">Failures</h2>
            <p className="mt-1 text-sm text-muted">Every failure uses the same title, explanation, action, and log line.</p>
            <div className="mt-3 grid gap-3">
              {Object.values(ERRORS).map((item) => <ErrorBanner key={item.code} code={item.code} />)}
            </div>
          </Card>
          <Card>
            <h2 className="font-medium">Agent turn</h2>
            <div className="mt-3"><AgentFeed cards={instantTurn("Delete the April folder or send a draft?")} onChange={() => undefined} /></div>
          </Card>
        </main>
      </div>
    </TooltipProvider>
  );
}
