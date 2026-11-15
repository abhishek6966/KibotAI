const PATTERNS = [
  /sk-ant-[A-Za-z0-9_\-]+/g,
  /sk-or-v1-[A-Za-z0-9_\-]+/g,
  /sk-or-[A-Za-z0-9_\-]+/g,
  /sk-proj-[A-Za-z0-9_\-]+/g,
  /sk-[A-Za-z0-9_\-]{8,}/g,
  /gsk_[A-Za-z0-9_\-]+/g,
  /xai-[A-Za-z0-9_\-]+/g,
  /AIza[A-Za-z0-9_\-]+/g,
  /AQ\.[A-Za-z0-9_\-.]+/g,
  /hf_[A-Za-z0-9_\-]+/g,
  /nvapi-[A-Za-z0-9_\-]+/g,
  /csk-[A-Za-z0-9_\-]+/g,
  /fw_[A-Za-z0-9_\-]+/g,
  /pplx-[A-Za-z0-9_\-]+/g,
  /r8_[A-Za-z0-9_\-]+/g,
  /fal-[A-Za-z0-9_\-]+/g,
];

export function redact(value: string) {
  let next = value;
  for (const pattern of PATTERNS) next = next.replace(pattern, "[redacted]");
  return next;
}

export function safeError(error: unknown) {
  if (error instanceof Error) return redact(error.message);
  return "Something went wrong.";
}
