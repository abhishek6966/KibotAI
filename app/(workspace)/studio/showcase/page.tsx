import { SlideRenderer } from "@/components/studios/slide-renderer";
import { diagramSvg, qualityPass, slideForLayout } from "@/lib/slides/deck-pro";
import { artworkSvg } from "@/lib/slides/artwork";
import type { DesignedDeck, EngineSlide, LayoutId } from "@/lib/slides/engine/types";
import { removeNearBackground, upscaleNearest, decodeRgba } from "@/lib/images/pixel-edit";
import { addVersion, searchImages, type ImageVersion } from "@/lib/images/library-index";

const topics = [
  { id: "meadow", theme: "meadow", title: "Field notes", layout: "process" as LayoutId, accent: "#3F6212" },
  { id: "signal", theme: "signal", title: "The ask", layout: "funnel" as LayoutId, accent: "#4F46E5" },
  { id: "ledger", theme: "ledger", title: "This quarter", layout: "big-number" as LayoutId, accent: "#0F766E" },
];

function deckFor(topic: (typeof topics)[number]): DesignedDeck {
  const slides: EngineSlide[] = [
    { id: "1", layout: "title", kicker: "Open", title: topic.title, bullets: ["A sourced story."], notes: "Start with the decision.", icon: "Sparkles", image: { url: artworkSvg({ art: topic.id === "signal" ? "technical" : topic.id === "ledger" ? "ink" : "botanical", accent: topic.accent, ink: "#111", bg: "#fff", title: topic.title }), alt: topic.title, credit: "Deck style" } },
    { id: "2", layout: topic.layout, kicker: topic.layout, title: topic.title, bullets: ["See", "Decide", "Act"], notes: "Walk the steps.", icon: "Target", ...slideForLayout(topic.layout, topic.title), chart: { labels: ["Seen", "Tried", "Kept"], values: [8, 5, 3], series: "Pipeline", style: topic.id === "ledger" ? "pie" : "funnel", placeholder: false, source: "Imported table" } },
    { id: "3", layout: "chart", kicker: "Evidence", title: "What the table supports", bullets: ["Only imported rows."], notes: "Point at the source.", icon: "BarChart3", chart: { labels: ["North", "South", "East"], values: [4, 6, 3], series: "Berths", style: "pie", placeholder: false, source: "Harbor log, 2026" } },
  ];
  const deck: DesignedDeck = { title: topic.title, theme: topic.theme, audience: "The room", goal: "Decide", tone: "Direct", tier: "local", sources: [{ title: "Harbor log", note: "2026" }], slides };
  return qualityPass(deck, { bg: "#ffffff", ink: "#111111" }).deck;
}

export default function ShowcasePage() {
  const decks = topics.map(deckFor);
  const report = qualityPass(decks[0], { bg: "#ffffff", ink: "#eeeeee" }).report;
  const base = decodeRgba(2, 2, [255, 255, 255, 255]);
  const cut = removeNearBackground(base);
  const big = upscaleNearest(base, 2);
  const original: ImageVersion = { id: "v1", title: "Harbor mark", preview: "", parentId: "", tags: ["logo"], collection: "Brand", prompt: "logo harbor", createdAt: "2026-01-01" };
  const next = addVersion(original, { id: "v2", title: "Harbor mark", preview: "", tags: ["flat"], collection: "Brand", prompt: "logo harbor flat", createdAt: "2026-01-02" });
  const found = searchImages([original, next], "flat logo");
  const flow = diagramSvg("flow", "#0F766E", ["See", "Decide", "Act"]);
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8">
      <header>
        <h1 className="text-3xl font-medium">Studio</h1>
        <p className="text-sm text-muted">Variations, edits, new layouts, guides, and the quality report.</p>
      </header>
      <section aria-label="Image variations">
        <h2 className="mb-3 text-lg font-medium">Variations</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {["photo", "illustration", "poster", "logo"].map((style) => (
            <figure key={style} className="rounded-2xl border border-line bg-surface p-3">
              <img alt={style} src={artworkSvg({ art: style === "logo" ? "geometric" : "botanical", accent: "#8C3A2F", ink: "#111", bg: "#F7F3EC", title: style })} />
              <figcaption className="mt-2 text-sm">{style} · seed 12</figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-3 text-sm">Edits: background removal ({cut.data[3] === 0 ? "cleared" : "kept"}), upscale {base.width} to {big.width}. Compare {found.length} versions in Brand.</p>
      </section>
      <section aria-label="Decks">
        <h2 className="mb-3 text-lg font-medium">Three decks</h2>
        <div className="grid gap-6">
          {decks.map((deck) => (
            <article key={deck.theme}>
              <SlideRenderer slide={deck.slides[1]} themeId={deck.theme} />
            </article>
          ))}
        </div>
      </section>
      <section aria-label="Diagram and guides">
        <h2 className="mb-3 text-lg font-medium">Diagram and guides</h2>
        <div className="relative rounded-2xl border border-line p-4">
          <img alt="Flow diagram" src={`data:image/svg+xml;base64,${Buffer.from(flow).toString("base64")}`} />
          <div className="pointer-events-none absolute left-1/2 top-0 h-full w-px bg-emerald/50" />
          <div className="pointer-events-none absolute left-0 top-1/2 h-px w-full bg-emerald/50" />
        </div>
      </section>
      <section aria-label="Quality report">
        <h2 className="mb-3 text-lg font-medium">Quality report</h2>
        <ul className="space-y-2 text-sm">
          {report.map((item) => <li key={`${item.slide}-${item.kind}`}>{item.kind} on slide {item.slide}: {item.fix}</li>)}
          {!report.length ? <li>No issues.</li> : null}
        </ul>
      </section>
    </div>
  );
}
