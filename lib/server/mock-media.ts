/** Dev-only stand-in so tests can finish a generate without a provider key. */
export function mockRequested(request: Request) {
  return process.env.NODE_ENV !== "production" && request.headers.get("x-kibotai-mock") === "1";
}

export function tinyPng() {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
}
