const FILE_NAME = /\b([a-z0-9][a-z0-9_-]{0,79})\.(?:png|jpe?g|webp|gif)\b/i;

export function generatedImageName(prompt: string, mime: string) {
  const explicitBase = prompt.match(FILE_NAME)?.[1];
  const base = explicitBase || prompt
    .toLowerCase()
    .replace(/\b(please|give|generate|create|draw|make|paint|render|design|illustrate|produce|download|export|save|send|provide|attach|file|image|picture|photo|illustration|logo|icon|png|jpe?g|webp|gif|a|an|the|me|as)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "generated-image";
  const subtype = mime.toLowerCase().split("/")[1]?.replace(/[^a-z0-9]/g, "") || "png";
  const extension = subtype === "jpeg" ? "jpg" : subtype;
  return `${base}.${extension}`;
}
