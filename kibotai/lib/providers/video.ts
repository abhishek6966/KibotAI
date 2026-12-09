import { authHeaders, PROVIDERS } from "@/lib/providers/catalog";
import { ProviderError, type FetchLike, type ProviderId } from "@/lib/providers/types";
import { redact } from "@/lib/redact";

export type GeneratedVideo = { mime: string; bytes: Buffer };

export async function generateVideo(args: {
  provider: ProviderId;
  modelId: string;
  key: string;
  prompt: string;
  seconds?: number;
  ratio?: string;
  quality?: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<GeneratedVideo> {
  const fetchImpl = args.fetchImpl ?? fetch;
  try {
    if (args.provider === "google" || args.modelId.toLowerCase().includes("veo")) return await geminiVeo(args, fetchImpl);
    if (args.provider === "openai" || args.modelId.toLowerCase().includes("sora")) return await openAiVideo(args, fetchImpl);
    if (args.provider === "fal") return await falVideo(args, fetchImpl);
    if (args.provider === "replicate") return await replicateVideo(args, fetchImpl);
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(redact(error instanceof Error ? error.message : "video failed"), 0, args.provider, true);
  }
  throw new ProviderError("This provider has no video adapter yet.", 400, args.provider, false);
}

async function geminiVeo(args: { modelId: string; key: string; prompt: string; seconds?: number; ratio?: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const start = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.modelId)}:predictLongRunning?key=${encodeURIComponent(args.key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt: args.prompt }],
        parameters: { aspectRatio: args.ratio && args.ratio !== "Auto" ? args.ratio : "16:9", durationSeconds: args.seconds ?? 5 },
      }),
      signal: args.signal,
    },
  );
  if (!start.ok) throw await asError(start, "google");
  const operation = (await start.json()) as { name?: string };
  if (!operation.name) throw new ProviderError("Veo did not return an operation.", 502, "google", true);
  for (let i = 0; i < 40; i += 1) {
    if (args.signal?.aborted) throw new ProviderError("Cancelled.", 499, "google", false);
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const poll = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/${operation.name}?key=${encodeURIComponent(args.key)}`, { signal: args.signal });
    if (!poll.ok) throw await asError(poll, "google");
    const json = (await poll.json()) as {
      done?: boolean;
      error?: { message?: string };
      response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string; encodedVideo?: string } }[] } };
    };
    if (json.error?.message) throw new ProviderError(redact(json.error.message), 502, "google", true);
    if (!json.done) continue;
    const video = json.response?.generateVideoResponse?.generatedSamples?.[0]?.video;
    if (video?.encodedVideo) return { mime: "video/mp4", bytes: Buffer.from(video.encodedVideo, "base64") };
    if (video?.uri) {
      const file = await fetchImpl(video.uri, { headers: { "x-goog-api-key": args.key }, signal: args.signal });
      if (!file.ok) throw await asError(file, "google");
      return { mime: file.headers.get("content-type") || "video/mp4", bytes: Buffer.from(await file.arrayBuffer()) };
    }
    throw new ProviderError("Veo finished without a video file.", 502, "google", true);
  }
  throw new ProviderError("Veo timed out. Try a shorter clip.", 504, "google", true);
}

async function openAiVideo(args: { modelId: string; key: string; prompt: string; seconds?: number; quality?: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const spec = PROVIDERS.openai;
  const created = await fetchImpl(`${spec.base}/videos`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, args.key) },
    body: JSON.stringify({
      model: args.modelId,
      prompt: args.prompt,
      seconds: String(args.seconds ?? 5),
      size: args.quality === "720P" ? "1280x720" : "854x480",
    }),
    signal: args.signal,
  });
  if (!created.ok) throw await asError(created, "openai");
  const job = (await created.json()) as { id?: string; status?: string };
  if (!job.id) throw new ProviderError("Sora did not return a job id.", 502, "openai", true);
  for (let i = 0; i < 40; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const poll = await fetchImpl(`${spec.base}/videos/${job.id}`, { headers: authHeaders(spec, args.key), signal: args.signal });
    if (!poll.ok) throw await asError(poll, "openai");
    const status = (await poll.json()) as { status?: string };
    if (status.status === "failed") throw new ProviderError("Video generation failed.", 502, "openai", true);
    if (status.status && status.status !== "completed" && status.status !== "succeeded") continue;
    const content = await fetchImpl(`${spec.base}/videos/${job.id}/content`, { headers: authHeaders(spec, args.key), signal: args.signal });
    if (!content.ok) throw await asError(content, "openai");
    return { mime: content.headers.get("content-type") || "video/mp4", bytes: Buffer.from(await content.arrayBuffer()) };
  }
  throw new ProviderError("Video generation timed out.", 504, "openai", true);
}

async function falVideo(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const response = await fetchImpl(`https://fal.run/${args.modelId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${args.key}` },
    body: JSON.stringify({ prompt: args.prompt }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "fal");
  const json = (await response.json()) as { video?: { url?: string } };
  if (!json.video?.url) throw new ProviderError("Fal returned no video.", 502, "fal", true);
  const file = await fetchImpl(json.video.url, { signal: args.signal });
  if (!file.ok) throw await asError(file, "fal");
  return { mime: file.headers.get("content-type") || "video/mp4", bytes: Buffer.from(await file.arrayBuffer()) };
}

async function replicateVideo(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const response = await fetchImpl(`https://api.replicate.com/v1/models/${args.modelId}/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${args.key}` },
    body: JSON.stringify({ input: { prompt: args.prompt } }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "replicate");
  const json = (await response.json()) as { urls?: { get?: string } };
  if (!json.urls?.get) throw new ProviderError("Replicate returned no prediction.", 502, "replicate", true);
  for (let i = 0; i < 30; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const poll = await fetchImpl(json.urls.get, { headers: { Authorization: `Bearer ${args.key}` }, signal: args.signal });
    if (!poll.ok) throw await asError(poll, "replicate");
    const body = (await poll.json()) as { status?: string; output?: string | string[] };
    if (body.status === "failed") throw new ProviderError("Replicate failed the video.", 502, "replicate", true);
    const url = Array.isArray(body.output) ? body.output[0] : body.output;
    if (body.status === "succeeded" && url) {
      const file = await fetchImpl(url, { signal: args.signal });
      if (!file.ok) throw await asError(file, "replicate");
      return { mime: file.headers.get("content-type") || "video/mp4", bytes: Buffer.from(await file.arrayBuffer()) };
    }
  }
  throw new ProviderError("Replicate timed out.", 504, "replicate", true);
}

async function asError(response: Response, provider: string) {
  const text = redact(await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
  return new ProviderError(`${provider} returned ${response.status}. ${text}`.trim(), response.status, provider, response.status >= 500 || response.status === 429);
}
