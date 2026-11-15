import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import http from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import path from "node:path";
import { chromeLaunchPlan } from "./logic.mjs";

async function loadHelper() {
  const candidates = [
    path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "helper.mjs"),
    path.join(process.resourcesPath || "", "helper.mjs"),
  ];
  const file = candidates.find((item) => item && existsSync(item));
  if (!file) throw new Error("Desktop helper is not installed.");
  return import(pathToFileURL(file).href);
}

function authorized(header, token) {
  const given = String(header || "").replace(/^Bearer\s+/i, "");
  const left = Buffer.from(given);
  const right = Buffer.from(token);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

function local(address) {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

export async function startHost({ token, hooks = {} }) {
  const helper = await loadHelper();
  const server = http.createServer(async (req, res) => {
    if (!local(req.socket.remoteAddress)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!authorized(req.headers.authorization, token)) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, message: "Host token missing." }));
      return;
    }
    try {
      if (req.method === "GET" && req.url === "/status") {
        const status = await helper.embeddedAction({ action: "status" });
        const extra = hooks.status ? await hooks.status() : {};
        send(res, 200, { ...status, ...extra, native: true, pairing: false });
        return;
      }
      if (req.method !== "POST" || req.url !== "/action") {
        send(res, 404, { ok: false, message: "Not found." });
        return;
      }
      const body = JSON.parse(await readBody(req));
      const action = String(body.action || "");
      if (action === "startup") {
        const enabled = body.enabled === true;
        if (hooks.startup) await hooks.startup(enabled);
        send(res, 200, { ok: true, launchAtStartup: enabled });
        return;
      }
      if (action === "notify") {
        if (hooks.notify) hooks.notify(String(body.title || "KibotAI"), String(body.body || "").slice(0, 240));
        send(res, 200, { ok: true });
        return;
      }
      if (action === "open") {
        if (hooks.open) await hooks.open(String(body.path || "/home"));
        send(res, 200, { ok: true });
        return;
      }
      if (action === "chrome") {
        const plan = chromeLaunchPlan(body.url);
        if (plan.error) {
          send(res, 200, { ok: false, message: plan.error });
          return;
        }
        const gate = await helper.embeddedAction({ action: "chrome", url: body.url, approved: body.approved === true });
        if (!gate.ok) {
          send(res, 200, gate);
          return;
        }
        const child = spawn(plan.bin, plan.args, { detached: true, stdio: "ignore" });
        child.unref();
        send(res, 200, { ok: true, message: "Opened in Chrome." });
        return;
      }
      const result = await helper.embeddedAction(body);
      send(res, 200, result);
    } catch (error) {
      send(res, 400, { ok: false, message: error instanceof Error ? error.message : "Host request failed." });
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error("Body is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8") || "{}"));
    req.on("error", reject);
  });
}
