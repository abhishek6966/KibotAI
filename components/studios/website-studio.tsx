"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Monitor, RotateCw, Smartphone, Tablet } from "lucide-react";
import type { SiteQuestion } from "@/lib/sites/generate";
import { Button } from "@/components/ui/button";
import { Composer, ComposerField, Range, TextInput } from "@/components/ui/bits";
import { StudioHero } from "@/components/studios/hero";

const Monaco = dynamic(() => import("@monaco-editor/react"), { ssr: false, loading: () => <p className="text-sm text-muted">Loading editor…</p> });

export function WebsiteHome({ prompt = "" }: { prompt?: string }) {
  const router = useRouter();
  const [text, setText] = useState(prompt);
  const [error, setError] = useState("");
  const [projects, setProjects] = useState<{ id: string; name: string; href: string; status: string }[]>([]);
  useEffect(() => {
    void fetch("/api/websites").then((response) => response.json()).then((body) => setProjects(body.items || [])).catch(() => setProjects([]));
  }, []);
  async function start() {
    const response = await fetch("/api/websites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief: text }) });
    const body = await response.json();
    if (!response.ok) return setError(body.error || "Could not start.");
    router.push(`/websites/${body.id}`);
  }
  return (
    <div className="pb-8">
      <StudioHero scene="web" title="Turn an idea into a live website" subtitle="Just describe it. We’ll design, build, and publish it to a shareable link.">
        <form onSubmit={(event) => { event.preventDefault(); void start(); }}>
          <Composer className="flex items-end gap-2 p-2">
            <label className="sr-only" htmlFor="site-prompt">Site brief</label>
            <ComposerField id="site-prompt" value={text} onChange={(event) => setText(event.target.value)} placeholder="A linen shop called Harbor Goods" />
            <Button type="submit" variant="emerald">Build</Button>
          </Composer>
        </form>
      </StudioHero>
      <div className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-2 px-4">{["Linen shop", "Studio portfolio", "Neighborhood cafe"].map((template) => <button type="button" key={template} className="h-10 rounded-full border border-line bg-surface px-3 text-sm" onClick={() => setText(`A ${template.toLowerCase()} with a quiet homepage`)}>{template}</button>)}</div>
      {error ? <p className="mt-3 text-center text-sm text-danger">{error}</p> : null}
      {projects.length ? (
        <ul className="mx-auto mt-8 max-w-3xl space-y-2 px-4">
          {projects.map((project) => (
            <li key={project.id}><button type="button" className="flex w-full items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-left" onClick={() => router.push(project.href)}><span>{project.name}</span><span className="text-xs text-muted">{project.status}</span></button></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function WebsiteIde({ site }: { site: { id: string; name: string; slug: string; brief: string; status: string; questions: SiteQuestion[]; answers: Record<string, string>; files: Record<string, string>; awake: boolean; published: boolean; warnings: string[]; versions: { id: string; label: string; createdAt: string }[]; seoTitle: string; seoDescription: string; hideBadge: boolean; customDomain: string; visits: { day: string; count: number }[]; stagingUrl: string } }) {
  const router = useRouter();
  const [tab, setTab] = useState<"Preview" | "Code" | "History" | "Analytics" | "Settings">("Preview");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(site.answers);
  const [file, setFile] = useState(Object.keys(site.files)[0] ?? "index.html");
  const [source, setSource] = useState(site.files[file] ?? "");
  const [device, setDevice] = useState<"Desktop" | "Tablet" | "Mobile">("Desktop");
  const [zoom, setZoom] = useState(69);
  const [path, setPath] = useState("/");
  const [pickedVersion, setPickedVersion] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [picked, setPicked] = useState<{ selector: string; text: string } | null>(null);
  const question = site.questions[step];
  const hasFiles = Object.keys(site.files).length > 0;

  async function build(next = answers) {
    await fetch(`/api/websites/${site.id}/build`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: next }) });
    router.refresh();
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.data?.type === "kibotai-pick") setPicked({ selector: String(event.data.selector || ""), text: String(event.data.text || "") });
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const width = device === "Desktop" ? 1440 : device === "Tablet" ? 834 : 390;
  const devices = [
    { id: "Desktop" as const, icon: Monitor },
    { id: "Tablet" as const, icon: Tablet },
    { id: "Mobile" as const, icon: Smartphone },
  ];

  return (
    <div className="flex h-full min-h-[760px] flex-col bg-background">
      <header className="flex h-14 items-center gap-3 border-b border-line bg-surface px-4">
        <button type="button" className="h-10 rounded-full px-3 text-sm" onClick={() => router.push("/websites")}>Back</button>
        <div className="min-w-0">
          <p className="truncate font-medium">{site.name}</p>
          <p className="truncate text-xs text-muted">{site.stagingUrl}</p>
        </div>
        <span className="rounded-full bg-sidebar px-2 py-1 text-xs">{site.awake ? "Awake" : "Asleep"}</span>
        <button type="button" className="ml-auto h-10 rounded-full bg-emerald px-4 text-white" onClick={async () => { await fetch(`/api/websites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ published: !site.published, awake: true }) }); router.refresh(); }}>{site.published ? "Unpublish" : "Publish"}</button>
      </header>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[380px_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col border-r border-line bg-surface">
          <div className="flex-1 space-y-3 overflow-auto p-4">
            <p className="ml-10 rounded-2xl rounded-br-md bg-ink px-3 py-2 text-sm text-white">{site.brief}</p>
            <article className="rounded-2xl border border-line p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Thought it through</p>
              <p className="mt-2 text-sm text-muted">The first screen should do one job. The questions pin that down before files are written.</p>
            </article>
            <article className="rounded-2xl border border-line p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">What it did · {Object.keys(site.files).length} steps</p>
              <ul className="mt-2 space-y-1 text-sm">{Object.keys(site.files).map((item) => <li key={item} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden />{item}</li>)}{!hasFiles ? <li className="text-muted">Waiting to write the pages.</li> : null}</ul>
            </article>
            {!hasFiles && question ? (
              <div className="rounded-[20px] border border-line bg-[#f8fafc] p-3">
                <p className="text-xs text-muted">Waiting on your answers below</p>
                <p className="mt-2 font-medium">{question.prompt}</p>
                <div className="mt-2 flex flex-wrap gap-2">{question.options.map((option) => <button type="button" key={option} aria-pressed={answers[question.id] === option} className={`h-10 rounded-full px-3 text-sm ${answers[question.id] === option ? "bg-ink text-white" : "bg-white"}`} onClick={() => setAnswers({ ...answers, [question.id]: option })}>{option}</button>)}</div>
                <label className="mt-3 block text-sm">Your answer<TextInput aria-label="Your answer" className="mt-1" value={answers[question.id] ?? ""} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} /></label>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <button type="button" className="h-10 px-2" onClick={() => setStep((value) => Math.max(0, value - 1))}>Prev</button>
                  <span>{step + 1} of {site.questions.length}</span>
                  <button type="button" className="h-10 px-2" onClick={() => setStep((value) => Math.min(site.questions.length - 1, value + 1))}>Next</button>
                </div>
                <button type="button" className="mt-2 h-10 w-full rounded-full bg-ink text-white" onClick={() => void build()}>Skip and build</button>
              </div>
            ) : null}
          </div>
          <form className="border-t border-line p-3" onSubmit={async (event) => { event.preventDefault(); const note = new FormData(event.currentTarget).get("note"); await fetch(`/api/websites/${site.id}/build`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, note }) }); router.refresh(); }}>
            <Composer className="flex items-center gap-2 p-1">
              <TextInput name="note" aria-label="Describe a change" placeholder="Describe a change…" className="h-11 flex-1 border-0 bg-transparent shadow-none" />
              <Button type="submit" className="mr-1">Build</Button>
            </Composer>
          </form>
        </section>
        <section className="flex min-h-0 flex-col bg-[#eef1f4]">
          <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2" role="tablist">
            {(["Preview", "Code", "History", "Analytics", "Settings"] as const).map((item) => <button type="button" key={item} role="tab" aria-selected={tab === item} className={`h-9 rounded-full px-3 text-sm ${tab === item ? "bg-ink text-white" : ""}`} onClick={() => setTab(item)}>{item}</button>)}
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {tab === "Preview" && (
              <div className="flex h-full min-h-[640px] flex-col">
                <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2 text-sm">
                  <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-full" aria-label="Back" onClick={() => setPath("/")}><ChevronLeft className="h-4 w-4" /></button>
                  <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-full" aria-label="Forward" onClick={() => setPath(path === "/" ? "/about.html" : "/")}><ChevronRight className="h-4 w-4" /></button>
                  <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-full" aria-label="Reload" onClick={() => setPreviewKey((value) => value + 1)}><RotateCw className="h-4 w-4" /></button>
                  <label className="flex h-9 min-w-48 flex-1 items-center gap-2 rounded-full bg-sidebar px-3">
                    <span className="text-muted">{site.slug}</span>
                    <input aria-label="Path" value={path} onChange={(event) => setPath(event.target.value)} className="h-8 min-w-0 flex-1 bg-transparent outline-none" />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <Range label="Zoom" className="w-28" min={40} max={100} value={zoom} onChange={setZoom} />
                    {zoom}%
                  </label>
                  <div className="flex rounded-full bg-sidebar p-1" role="group" aria-label="Device">
                    {devices.map((item) => (
                      <button type="button" key={item.id} aria-label={item.id} aria-pressed={device === item.id} className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${device === item.id ? "bg-white shadow-sm" : ""}`} onClick={() => setDevice(item.id)}><item.icon className="h-4 w-4" /></button>
                    ))}
                  </div>
                  <span className="text-xs text-muted">{width} wide</span>
                  {picked ? <span className="text-xs text-muted">Inspect: {picked.selector} “{picked.text}”</span> : <span className="text-xs text-muted">Click the preview to inspect</span>}
                </div>
                <div className="flex flex-1 justify-center overflow-auto p-6">
                  {site.awake && hasFiles ? <iframe key={previewKey} title="Site preview" className="h-[640px] rounded-xl border border-line bg-white shadow-sm" style={{ width: device === "Desktop" ? "100%" : width, maxWidth: "100%", transform: `scale(${zoom / 100})`, transformOrigin: "top center" }} src={`/preview/${site.id}${path === "/" ? "/" : path}`} /> : <div className="m-auto max-w-md rounded-2xl bg-white p-8 text-center shadow-sm"><p className="font-medium">Preview paused</p><p className="text-sm text-muted">It sleeps when nobody is looking. Waking it takes a few seconds.</p><button type="button" className="mt-4 h-11 rounded-full bg-ink px-4 text-white" onClick={async () => { await fetch(`/api/websites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ awake: true }) }); if (!hasFiles) await build(); router.refresh(); }}>Wake it up</button></div>}
                </div>
              </div>
            )}
            {tab === "Code" && (hasFiles ? (
              <div className="grid h-[680px] bg-white md:grid-cols-[220px_minmax(0,1fr)]">
                <ul className="border-r border-line p-2">{Object.keys(site.files).map((item) => <li key={item}><button type="button" className={`h-10 w-full truncate rounded-lg px-2 text-left text-sm ${file === item ? "bg-sidebar font-medium" : ""}`} onClick={() => { setFile(item); setSource(site.files[item]); }}>{item}</button></li>)}</ul>
                <div className="flex min-h-0 flex-col">
                  <div className="flex h-10 items-center justify-between border-b border-line px-3 text-xs"><span className="truncate">{file}</span><button type="button" className="h-8 rounded-full bg-ink px-3 text-white" onClick={async () => { await fetch(`/api/websites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files: { ...site.files, [file]: source } }) }); router.refresh(); }}>Save file</button></div>
                  <div className="min-h-0 flex-1"><Monaco height="640px" theme="vs-dark" language={file.endsWith(".css") ? "css" : file.endsWith(".js") ? "javascript" : "html"} value={source} onChange={(value) => setSource(value ?? "")} /></div>
                </div>
              </div>
            ) : <p className="p-6">No files yet. The first build writes your site’s pages. They show up here as soon as it finishes.</p>)}
            {tab === "History" && (
              <div className="grid min-h-[640px] gap-0 bg-white md:grid-cols-[280px_minmax(0,1fr)]">
                <ul className="space-y-1 border-r border-line p-3">{site.versions.map((version) => <li key={version.id}><button type="button" className={`w-full rounded-xl p-3 text-left ${pickedVersion === version.id ? "bg-sidebar" : ""}`} onClick={() => setPickedVersion(version.id)}><span className="font-medium">{version.label}</span><span className="mt-1 block text-xs text-muted">{version.createdAt}</span></button></li>)}{!site.versions.length && <li className="text-sm text-muted">Current build is the only version.</li>}</ul>
                <div className="p-6">{pickedVersion ? <><p className="text-xs uppercase text-muted">Version</p><h2 className="mt-1 text-2xl font-medium">{pickedVersion.slice(0, 8)}</h2><p className="mt-2 text-sm text-muted">Open the preview, or restore these files as the current build.</p><div className="mt-4 flex gap-2"><button type="button" className="h-10 rounded-full bg-sidebar px-3" onClick={() => setTab("Preview")}>Preview this version</button><button type="button" className="h-10 rounded-full bg-ink px-3 text-white" onClick={async () => { await fetch(`/api/websites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ restoreVersion: pickedVersion }) }); router.refresh(); }}>Restore</button></div></> : <p className="text-sm text-muted">Select a version to see its details.</p>}</div>
              </div>
            )}
            {tab === "Analytics" && <div className="p-6"><p className="rounded-2xl bg-info px-4 py-3 text-sm text-info-ink">{site.published ? "Published visits are counted on the public link." : "Sample data until the site is published. The chart below is not live traffic."}</p><p className="mt-4 text-3xl font-medium">{site.visits.reduce((sum, visit) => sum + visit.count, 0)}</p><p className="text-sm text-muted">visits</p></div>}
            {tab === "Settings" && <div className="bg-white p-4"><Settings site={site} /></div>}
          </div>
        </section>
      </div>
    </div>
  );
}

function Settings({ site }: { site: { id: string; name: string; slug: string; warnings: string[]; seoTitle: string; seoDescription: string; hideBadge: boolean; customDomain: string; stagingUrl: string; published?: boolean } }) {
  const router = useRouter();
  const [settingsTab, setSettingsTab] = useState("General");
  return (
    <div className="grid gap-4 md:grid-cols-[160px_1fr]">
      <nav className="space-y-1 text-sm" aria-label="Site settings">{["General", "Issues", "Domains", "SEO", "GitHub", "Danger zone"].map((item) => <button type="button" key={item} aria-pressed={settingsTab === item} className={`block h-10 w-full rounded-lg px-3 text-left ${settingsTab === item ? "bg-sidebar font-medium" : ""}`} onClick={() => setSettingsTab(item)}>{item}</button>)}</nav>
      <div>
        {settingsTab === "General" && <section className="rounded-[20px] border border-line p-4"><h2 className="font-medium">General</h2><p className="text-sm">{site.name}</p><a className="text-sm underline" href={site.published ? site.stagingUrl : `/preview/${site.id}/`}>Open website</a><p className="mt-2"><a className="underline" href={`/api/websites/${site.id}/zip`}>Download .zip</a></p><button type="button" className="mt-2 h-10 rounded-full bg-sidebar px-3" onClick={async () => { await fetch(`/api/websites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hideBadge: !site.hideBadge }) }); router.refresh(); }}>{site.hideBadge ? "Badge hidden" : "Hide badge"}</button></section>}
        {settingsTab === "Issues" && <section className="rounded-[20px] border border-line p-4"><h2 className="font-medium">Issues</h2>{site.warnings.map((warning) => <p key={warning} className="text-sm text-muted">{warning}</p>)}</section>}
        {settingsTab === "Domains" && <section className="rounded-[20px] border border-line p-4"><h2 className="font-medium">Domains</h2><form className="mt-2 flex gap-2" onSubmit={async (event) => { event.preventDefault(); const domain = new FormData(event.currentTarget).get("domain"); await fetch(`/api/websites/${site.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customDomain: domain }) }); router.refresh(); }}><TextInput name="domain" aria-label="Custom domain" defaultValue={site.customDomain} placeholder="Add domain" /><Button variant="secondary" type="submit">Save</Button></form></section>}
        {settingsTab === "SEO" && <section className="rounded-[20px] border border-line p-4"><h2 className="font-medium">SEO</h2><p className="text-sm">{site.seoTitle || site.name}. {site.seoDescription}</p></section>}
        {settingsTab === "GitHub" && <section className="rounded-[20px] border border-line p-4"><h2 className="font-medium">GitHub</h2><p className="text-sm text-muted">No repository is connected. Download the zip and push it yourself.</p></section>}
        {settingsTab === "Danger zone" && <section className="rounded-[20px] border border-danger/30 p-4"><h2 className="font-medium text-danger">Danger zone</h2><Button variant="danger" size="sm" className="mt-2" onClick={async () => { if (!confirm("Delete this site?")) return; await fetch(`/api/websites/${site.id}`, { method: "DELETE" }); router.push("/websites"); }}>Delete site</Button></section>}
      </div>
    </div>
  );
}
