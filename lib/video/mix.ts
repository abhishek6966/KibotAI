export type MixOptions = {
  caption: string;
  seconds: number;
  font: string;
  hasMusic: boolean;
  volume: number;
  fadeIn: number;
  fadeOut: number;
};

function seconds(value: number) {
  return Math.max(0, Number(value.toFixed(3)));
}

export function fadeWindows(length: number, fadeIn: number, fadeOut: number) {
  const total = Math.max(0.1, length);
  let intro = Math.max(0, fadeIn);
  let outro = Math.max(0, fadeOut);
  if (intro + outro > total) {
    const scale = total / (intro + outro);
    intro *= scale;
    outro *= scale;
  }
  return { fadeIn: seconds(intro), fadeOut: seconds(outro), fadeOutStart: seconds(Math.max(0, total - outro)) };
}

export function exportFilter(options: MixOptions) {
  const caption = options.caption.replace(/[:'\\]/g, " ").slice(0, 80) || "KibotAI";
  const length = Math.max(1, options.seconds);
  const video = `[0:v]drawtext=fontfile=${options.font}:text='${caption}':fontsize=42:fontcolor=white:x=(w-text_w)/2:y=h-100[v]`;
  if (!options.hasMusic) return { filter: video, mapVideo: "[v]", mapAudio: "1:a" };
  const fades = fadeWindows(length, options.fadeIn, options.fadeOut);
  const volume = Math.max(0, Math.min(1, options.volume));
  const intro = fades.fadeIn > 0 ? `,afade=t=in:st=0:d=${fades.fadeIn}` : "";
  const outro = fades.fadeOut > 0 ? `,afade=t=out:st=${fades.fadeOutStart}:d=${fades.fadeOut}` : "";
  const audio = `[1:a]volume=0.18,atrim=0:${length}[tone];[2:a]volume=${volume.toFixed(3)}${intro}${outro},atrim=0:${length}[mus];[tone][mus]amix=inputs=2:duration=first:dropout_transition=0[a]`;
  return { filter: `${video};${audio}`, mapVideo: "[v]", mapAudio: "[a]" };
}
