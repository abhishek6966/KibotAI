export const TRANSITIONS = ["none", "fade", "push", "wipe", "split"] as const;
export type TransitionName = (typeof TRANSITIONS)[number];

export function snapToGuide(value: number, guides = [0], threshold = 14) {
  for (const guide of guides) {
    if (Math.abs(value - guide) <= threshold) return { value: guide, guide };
  }
  return { value, guide: null as number | null };
}

export function transitionXml(name: TransitionName) {
  if (name === "none") return "";
  const node = name === "push" ? "<p:push/>" : name === "wipe" ? "<p:wipe/>" : name === "split" ? "<p:split/>" : "<p:fade/>";
  return `<p:transition spd="med">${node}</p:transition>`;
}

export function entranceTimingXml(shapeIds: number[]) {
  const effects = shapeIds.slice(0, 8).map((id, index) => `
    <p:par>
      <p:cTn id="${10 + index}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="withEffect">
        <p:stCondLst><p:cond delay="${index * 150}"/></p:stCondLst>
        <p:childTnLst>
          <p:animEffect transition="in" filter="fade">
            <p:cBhvr><p:cTn id="${40 + index}" dur="400"/><p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl></p:cBhvr>
          </p:animEffect>
        </p:childTnLst>
      </p:cTn>
    </p:par>`).join("");
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${effects}</p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}

export async function stampSlideMotion(pptx: Buffer, transitions: TransitionName[]) {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(pptx);
  const names = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  for (const [index, name] of names.entries()) {
    const file = zip.file(name);
    if (!file) continue;
    let xml = await file.async("string");
    xml = xml.replace(/<p:transition[\s\S]*?<\/p:transition>/g, "").replace(/<p:timing[\s\S]*?<\/p:timing>/g, "");
    const transition = transitionXml(transitions[index] ?? transitions[0] ?? "fade");
    const ids = [...xml.matchAll(/<p:cNvPr[^>]*\sid="(\d+)"/g)].map((match) => Number(match[1])).filter((id) => id > 1);
    const timing = entranceTimingXml(ids.length ? ids : [2]);
    xml = xml.replace("</p:sld>", `${transition}${timing}</p:sld>`);
    zip.file(name, xml);
  }
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}
