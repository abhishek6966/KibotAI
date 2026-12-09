type Env = Record<string, string | undefined>;

export function isHosted(env: Env = process.env) {
  return env.HOSTED === "true" || env.HOSTED === "1";
}

/** Local dev can sign people up. A public deploy stays closed until SIGNUP_ENABLED=true. */
export function signupEnabled(env: Env = process.env) {
  if (env.SIGNUP_ENABLED === "true") return true;
  if (env.SIGNUP_ENABLED === "false") return false;
  return !isHosted(env);
}

export function blocksLocalShell(env: Env = process.env) {
  return isHosted(env);
}

export type MediaBackend = "s3" | "db" | "disk";

/** S3 when a bucket is configured. Hosted deploys otherwise keep bytes in Postgres. Local disk is the desktop fallback. */
export function mediaBackend(env: Env = process.env): MediaBackend {
  if (env.S3_BUCKET && env.S3_ENDPOINT && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY) return "s3";
  if (isHosted(env)) return "db";
  return "disk";
}

export function hostedSecretProblems(env: Env = process.env) {
  if (!isHosted(env)) return [];
  const problems: string[] = [];
  for (const name of ["AUTH_SECRET", "ENCRYPTION_SECRET"] as const) {
    const value = env[name] || "";
    if (value.length < 32) problems.push(`${name} must be at least 32 characters.`);
  }
  if (!env.DATABASE_URL || !/^postgres(ql)?:\/\//i.test(env.DATABASE_URL)) problems.push("DATABASE_URL must be a Postgres URL on a hosted deploy.");
  if (!env.DIRECT_URL || !/^postgres(ql)?:\/\//i.test(env.DIRECT_URL)) problems.push("DIRECT_URL must be the non-pooled Postgres URL.");
  if ((env.DEMO_PASSWORD || "") === "kibotai-demo") problems.push("DEMO_PASSWORD must not be the default on a hosted deploy.");
  return problems;
}

export function assertHostedConfig(env: Env = process.env) {
  const problems = hostedSecretProblems(env);
  if (problems.length) throw new Error(problems.join(" "));
}
