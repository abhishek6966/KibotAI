export async function register() {
  const { assertHostedConfig } = await import("@/lib/runtime/hosted");
  assertHostedConfig();
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startDurableWorker } = await import("@/lib/agents/worker-boot");
    startDurableWorker();
  }
}
