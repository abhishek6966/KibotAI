import { NextResponse } from "next/server";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extractPdfText, importPptxDetailed, importWorkbook, rowsToCsv } from "@/lib/slides/import-deck";
import { chartFromCsv } from "@/lib/slides/deck-pro";
import { draftContentPlan } from "@/lib/slides/content-plan";
import { designFromApprovedPlan } from "@/lib/slides/design-from-plan";
import { persistDesignedDeck } from "@/lib/slides/engine/storage";

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const form = await request.formData();
    const file = form.get("file");
    const sheet = String(form.get("sheet") || "");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a PPTX, PDF, or XLSX file." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const name = file.name.toLowerCase();
    if (name.endsWith(".xlsx")) {
      const sheets = await importWorkbook(bytes);
      if (!sheet) return NextResponse.json({ sheets: sheets.map((item) => item.name) });
      const picked = sheets.find((item) => item.name === sheet) ?? sheets[0];
      const chart = chartFromCsv(rowsToCsv(picked?.rows ?? []));
      const plan = draftContentPlan(file.name.replace(/\.xlsx$/i, ""), { count: 6 });
      if (chart && plan.slides[1]) {
        plan.slides[1] = { ...plan.slides[1], title: chart.series, visual: { kind: "chart", caption: picked?.name || "Sheet", chart: { ...chart, placeholder: false } }, notes: `${plan.slides[1].notes} Source: ${file.name}, sheet ${picked?.name}.` };
      }
      const designed = designFromApprovedPlan(plan, []);
      const deck = await persistDesignedDeck(user.id, file.name, designed);
      return NextResponse.json({ id: deck.id, sheets: sheets.map((item) => item.name) });
    }
    if (name.endsWith(".pdf")) {
      const lines = extractPdfText(bytes);
      const prompt = lines.slice(0, 8).join(" ") || file.name;
      const plan = draftContentPlan(prompt, { count: 8 });
      if (lines[0]) plan.slides[0] = { ...plan.slides[0], title: lines[0].slice(0, 75), notes: `Imported from ${file.name}. ${lines.slice(0, 4).join(" ")}` };
      const designed = designFromApprovedPlan(plan, []);
      const deck = await persistDesignedDeck(user.id, prompt, designed);
      return NextResponse.json({ id: deck.id });
    }
    const imported = await importPptxDetailed(bytes);
    const plan = draftContentPlan(imported.slides[0]?.title || file.name, { count: Math.max(4, imported.slides.length) });
    imported.slides.forEach((slide, index) => {
      if (!plan.slides[index]) return;
      plan.slides[index] = {
        ...plan.slides[index],
        title: slide.title,
        bullets: slide.bullets.length >= 3 ? slide.bullets.slice(0, 6) : plan.slides[index].bullets,
        notes: `Imported from ${file.name}.`,
      };
    });
    const designed = designFromApprovedPlan(plan, []);
    designed.slides = designed.slides.map((slide, index) => {
      const named = imported.slides[index]?.images?.[0];
      const media = named ? imported.images.find((image) => image.name === named.name) : undefined;
      if (!media) return slide;
      return { ...slide, image: { url: `data:${media.mime};base64,${media.bytes.toString("base64")}`, alt: media.name, credit: file.name } };
    });
    const deck = await persistDesignedDeck(user.id, file.name, designed);
    return NextResponse.json({ id: deck.id, images: imported.images.length });
  } catch (error) {
    return fail(error);
  }
}
