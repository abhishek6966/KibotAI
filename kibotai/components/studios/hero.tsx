import { cn } from "@/lib/utils";
import { DOC_FRAMES, IMAGE_FRAMES, SHEET_FRAMES, SITE_FRAMES, SLIDE_FRAMES, VIDEO_FRAMES } from "@/lib/studio/frames";

const FRAMES = {
  image: IMAGE_FRAMES,
  video: VIDEO_FRAMES,
  slides: SLIDE_FRAMES,
  web: SITE_FRAMES,
  docs: DOC_FRAMES,
  sheets: SHEET_FRAMES,
  research: [...IMAGE_FRAMES.slice(0, 4), ...SITE_FRAMES],
} as const;

export type StudioScene = keyof typeof FRAMES;

export function StudioHero({ scene, title, subtitle, children }: { scene: StudioScene; title: string; subtitle: string; children?: React.ReactNode }) {
  const frames = FRAMES[scene];
  const strip = [...frames, ...frames];
  return (
    <section className="relative mx-auto max-w-6xl px-4 pt-6">
      <div className="relative isolate min-h-[340px] overflow-hidden rounded-[28px] bg-[#F4F7F8]">
        <div className="studio-collage" aria-hidden>
          {strip.map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${src}-${index}`} src={src} alt="" className="h-56 w-80 shrink-0 rounded-2xl object-contain opacity-100 shadow-lg" />
          ))}
        </div>
        <div className="relative z-10 flex justify-center px-6 pb-28 pt-16">
          <div className="max-w-xl rounded-3xl bg-white/95 px-8 py-6 text-center shadow-[var(--shadow)]">
            <h1 className={cn("text-4xl font-semibold tracking-tight text-ink")}>{title}</h1>
            <p className="mx-auto mt-2 max-w-xl text-muted">{subtitle}</p>
          </div>
        </div>
      </div>
      {children ? <div className="relative z-20 mx-auto -mt-20 max-w-3xl">{children}</div> : null}
    </section>
  );
}
