#!/usr/bin/env node
/**
 * KibotAI desktop helper.
 * The Electron app calls embeddedAction and does not use a pairing code.
 * The CLI still pairs, for a helper run outside the app.
 *
 * Policy is hard-coded here. A UI cannot relax it.
 * - Read-only until this process approves a write, delete, or command.
 * - System folders are blocked even after approval.
 * - The kill switch refuses every action except status, pair, and kill off.
 * - Commands never run through a shell.
 */
import { execFile } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import os from "node:os";
import path from "node:path";
import { classifyCommand, safeEnv } from "./policy.mjs";

const SYSTEM = [
  "/etc",
  "/usr",
  "/bin",
  "/sbin",
  "/boot",
  "/proc",
  "/sys",
  "/dev",
  "/lib",
  "/lib64",
  "/opt",
  "/root",
  "/System",
  "/private/etc",
  "/private/var",
  "/Windows",
  "/Program Files",
  "/Program Files (x86)",
];

function homeDir() {
  return process.env.KIBOTAI_HELPER_HOME || path.join(os.homedir(), ".kibotai-helper");
}

function statePath() {
  return path.join(homeDir(), "state.json");
}

function auditPath() {
  return path.join(homeDir(), "audit.log");
}

function ensureHome() {
  mkdirSync(homeDir(), { recursive: true });
}

function loadState() {
  ensureHome();
  if (!existsSync(statePath())) return { pairingCode: "", killed: false };
  try {
    const parsed = JSON.parse(readFileSync(statePath(), "utf8"));
    return { pairingCode: String(parsed.pairingCode || ""), killed: Boolean(parsed.killed) };
  } catch {
    return { pairingCode: "", killed: false };
  }
}

function saveState(state) {
  ensureHome();
  writeFileSync(statePath(), JSON.stringify(state, null, 2));
}

function audit(action, target, decision) {
  ensureHome();
  const line = `${new Date().toISOString()}\t${decision}\t${action}\t${String(target).slice(0, 300)}\n`;
  appendFileSync(auditPath(), line);
}

export function isSystemPath(target) {
  const raw = String(target).replace(/\\/g, "/");
  let resolved = raw;
  try {
    resolved = path.resolve(String(target)).replace(/\\/g, "/");
  } catch {
    resolved = raw;
  }
  const blocked = (value) => {
    if (/^[A-Za-z]:\/(?:Windows|Program Files(?: \(x86\))?|WinNT)(?:\/|$)/i.test(value)) return true;
    return SYSTEM.some((prefix) => value === prefix || value.startsWith(`${prefix}/`));
  };
  return blocked(raw) || blocked(resolved);
}

function codesMatch(given, expected) {
  if (!given || !expected) return false;
  const left = Buffer.from(String(given));
  const right = Buffer.from(String(expected));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function ask(question) {
  if (process.env.KIBOTAI_HELPER_APPROVE === "yes") return Promise.resolve(true);
  if (process.env.KIBOTAI_HELPER_APPROVE === "no") return Promise.resolve(false);
  if (!process.stdin.isTTY) return Promise.resolve(false);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(`${question} Type yes to approve: `, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === "yes");
    });
  });
}

function refuse(action, target, message) {
  audit(action, target, "deny");
  return { ok: false, message };
}

async function approve(action, target) {
  const state = loadState();
  if (state.killed) return refuse(action, target, "Kill switch is on. Actions are refused.");
  if (isSystemPath(target)) return refuse(action, target, `Blocked system path: ${target}`);
  const allowed = await ask(`Approve ${action} ${target}?`);
  if (!allowed) return refuse(action, target, `Not approved. ${action} did not run.`);
  audit(action, target, "allow");
  return { ok: true, message: "approved" };
}

function pair() {
  const state = loadState();
  if (!state.pairingCode) {
    state.pairingCode = randomBytes(4).toString("hex");
    saveState(state);
  }
  audit("pair", "helper", "allow");
  return { ok: true, message: `Pairing code: ${state.pairingCode}\nHome: ${homeDir()}` };
}

function status() {
  const state = loadState();
  const hint = state.pairingCode ? state.pairingCode.slice(-2) : "none";
  return {
    ok: true,
    message: `Paired: ${state.pairingCode ? "yes" : "no"}\nCode hint: ${hint}\nKill switch: ${state.killed ? "on" : "off"}\nMode: read-only until each write, delete, or command is approved\nAudit: ${auditPath()}`,
  };
}

function readFile(target) {
  const state = loadState();
  if (state.killed) return refuse("read", target, "Kill switch is on. Actions are refused.");
  if (isSystemPath(target)) return refuse("read", target, `Blocked system path: ${target}`);
  if (!existsSync(target) || !statSync(target).isFile()) return refuse("read", target, "File not found.");
  audit("read", target, "allow");
  return { ok: true, message: readFileSync(target, "utf8") };
}

async function writeFile(code, target, text) {
  const state = loadState();
  if (!codesMatch(code, state.pairingCode)) return refuse("write", target, "Pairing code does not match.");
  const gate = await approve("write", target);
  if (!gate.ok) return gate;
  mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
  writeFileSync(target, text);
  return { ok: true, message: `Wrote ${target}` };
}

async function deleteFile(code, target) {
  const state = loadState();
  if (!codesMatch(code, state.pairingCode)) return refuse("delete", target, "Pairing code does not match.");
  const gate = await approve("delete", target);
  if (!gate.ok) return gate;
  if (!existsSync(target)) return { ok: false, message: "File not found." };
  unlinkSync(target);
  return { ok: true, message: `Deleted ${target}` };
}

function commandArgv(line) {
  if (/[|&;<>`$\\\n]/.test(line)) return null;
  const parts = line.match(/(?:[^\s"]+|"[^"]*")+/g);
  if (!parts?.length) return null;
  const argv = parts.map((part) => part.replace(/^"(.*)"$/, "$1"));
  if (argv.some((arg) => arg.startsWith("-") ? false : isSystemPath(arg))) return null;
  return argv;
}

async function runCommand(code, line, root = "") {
  const state = loadState();
  if (!codesMatch(code, state.pairingCode)) return refuse("command", line, "Pairing code does not match.");
  const decision = root ? classifyCommand(line, root) : "ask";
  if (decision === "block") return refuse("command", line, "Blocked. System paths and empty commands do not run.");
  if (decision === "ask") {
    const gate = await approve("command", line);
    if (!gate.ok) return gate;
  } else audit("command", line, "allow");
  const argv = commandArgv(line);
  if (!argv) {
    return {
      ok: false,
      message: "Approved and recorded. Shell syntax and system paths are not run.",
    };
  }
  const [bin, ...args] = argv;
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: 20_000, maxBuffer: 200_000, shell: false, windowsHide: true, cwd: root || undefined, env: safeEnv(process.env) }, (error, stdout, stderr) => {
      if (error) {
        resolve({ ok: false, message: stderr || error.message });
        return;
      }
      resolve({ ok: true, message: stdout || "(no output)" });
    });
  });
}

function killSwitch(mode, code) {
  const state = loadState();
  if (mode === "on") {
    state.killed = true;
    saveState(state);
    audit("kill", "on", "allow");
    return { ok: true, message: "Kill switch is on." };
  }
  if (mode === "off") {
    if (!codesMatch(code, state.pairingCode)) return refuse("kill", "off", "Pairing code does not match.");
    state.killed = false;
    saveState(state);
    audit("kill", "off", "allow");
    return { ok: true, message: "Kill switch is off." };
  }
  return { ok: false, message: "Use: kill on | kill off <pairing-code>" };
}

/** In-process host. The desktop app is the trust boundary, so there is no pairing code. Approval is still required. */
export async function embeddedAction(input = {}) {
  const action = String(input.action || "");
  const approved = input.approved === true;
  const target = String(input.target || "");
  const state = loadState();
  if (action === "status") {
    return {
      ok: true,
      native: true,
      pairing: false,
      killed: state.killed,
      audit: auditPath(),
      message: "Native host. No pairing code. Writes, deletes, commands, and Chrome still wait for approval.",
    };
  }
  if (state.killed && action !== "kill") return refuse(action || "host", target || action, "Kill switch is on. Actions are refused.");
  if (action === "read") return readFile(target);
  if (action === "write") {
    const gate = gateEmbedded("write", target, approved);
    if (!gate.ok) return gate;
    mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
    writeFileSync(target, String(input.text ?? ""));
    return { ok: true, message: `Wrote ${target}` };
  }
  if (action === "delete") {
    const gate = gateEmbedded("delete", target, approved);
    if (!gate.ok) return gate;
    if (!existsSync(target)) return { ok: false, message: "File not found." };
    unlinkSync(target);
    return { ok: true, message: `Deleted ${target}` };
  }
  if (action === "command" || action === "terminal") {
    const command = String(input.command || "");
    const root = String(input.root || "");
    const decision = root ? classifyCommand(command, root) : "ask";
    if (decision === "block") return refuse("command", command, "Blocked. System paths do not run.");
    if (decision === "ask" && !approved) return { ok: false, needsApproval: true, decision: "ask", message: "Approval required before this command runs." };
    audit("command", command, "allow");
    const argv = commandArgv(command);
    if (!argv) return { ok: false, message: "Approved and recorded. Shell syntax and system paths are not run." };
    const [bin, ...args] = argv;
    return new Promise((resolve) => {
      execFile(bin, args, { timeout: 20_000, maxBuffer: 200_000, shell: false, windowsHide: true, cwd: root || undefined, env: safeEnv(process.env) }, (error, stdout, stderr) => {
        if (error) resolve({ ok: false, message: stderr || error.message, decision: "allow" });
        else resolve({ ok: true, message: stdout || "(no output)", decision: "allow" });
      });
    });
  }
  if (action === "chrome") {
    let parsed;
    try {
      parsed = new URL(String(input.url || ""));
    } catch {
      return { ok: false, message: "That address is not a URL." };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return refuse("chrome", input.url || "", "Chrome opens http and https pages only.");
    if (!approved) return { ok: false, needsApproval: true, message: "Approval required before Chrome opens." };
    audit("chrome", parsed.href, "allow");
    return { ok: true, message: "Approved.", url: parsed.href };
  }
  if (action === "kill") {
    if (input.mode === "on") return killSwitch("on");
    if (!approved) return { ok: false, needsApproval: true, message: "Approval required before the kill switch turns off." };
    state.killed = false;
    saveState(state);
    audit("kill", "off", "allow");
    return { ok: true, message: "Kill switch is off." };
  }
  return { ok: false, message: "Unknown host action." };
}

function gateEmbedded(action, target, approved) {
  if (isSystemPath(target)) return refuse(action, target, `Blocked system path: ${target}`);
  if (!approved) return { ok: false, needsApproval: true, message: `Approval required before this ${action}.` };
  audit(action, target, "allow");
  return { ok: true };
}

async function selfCheck() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kibotai-helper-"));
  process.env.KIBOTAI_HELPER_HOME = path.join(dir, "home");
  process.env.KIBOTAI_HELPER_APPROVE = "no";
  const failures = [];
  const check = (name, condition) => {
    if (!condition) failures.push(name);
  };
  check("blocks /etc", isSystemPath("/etc/passwd"));
  check("blocks windows", isSystemPath("C:\\Windows\\System32\\cmd.exe"));
  const note = path.join(dir, "note.txt");
  check("allows a temp file", !isSystemPath(note));
  const paired = pair();
  const code = paired.message.match(/Pairing code: (\w+)/)?.[1] || "";
  check("pair issues a code", code.length >= 6);
  writeFileSync(note, "hello");
  check("read works", readFile(note).ok && readFile(note).message === "hello");
  const denied = await writeFile(code, note, "changed");
  check("write waits for approval", !denied.ok && denied.message.includes("Not approved"));
  check("file unchanged", readFileSync(note, "utf8") === "hello");
  const systemWrite = await writeFile(code, "/etc/kibotai-helper-test", "nope");
  check("system write blocked", !systemWrite.ok && systemWrite.message.includes("Blocked"));
  const shell = await (async () => {
    process.env.KIBOTAI_HELPER_APPROVE = "yes";
    return runCommand(code, "echo hi | rm -rf /");
  })();
  check("shell syntax is not executed", !shell.ok && shell.message.includes("not run"));
  process.env.KIBOTAI_HELPER_APPROVE = "no";
  killSwitch("on");
  check("kill switch blocks reads", !readFile(note).ok);
  const off = killSwitch("off", "wrong");
  check("kill off needs the pairing code", !off.ok);
  check("kill off with code", killSwitch("off", code).ok);
  rmSync(dir, { recursive: true, force: true });
  if (failures.length) return { ok: false, message: `Self-check failed: ${failures.join(", ")}` };
  return { ok: true, message: "Self-check passed. Policy is enforced in this helper." };
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  let result;
  if (command === "pair") result = pair();
  else if (command === "status") result = status();
  else if (command === "self-check") result = await selfCheck();
  else if (command === "kill") result = killSwitch(rest[0], rest[1]);
  else if (command === "read") result = readFile(rest[0] || "");
  else if (command === "write") result = await writeFile(rest[0], rest[1] || "", rest.slice(2).join(" "));
  else if (command === "delete") result = await deleteFile(rest[0], rest[1] || "");
  else if (command === "command") result = await runCommand(rest[0], rest.slice(1).join(" "));
  else if (command === "terminal") result = await runCommand(rest[0], rest.slice(2).join(" "), rest[1]);
  else {
    result = {
      ok: false,
      message: "Commands: pair | status | read <path> | write <code> <path> <text> | delete <code> <path> | command <code> <program> [args] | kill on | kill off <code> | self-check",
    };
  }
  const stream = result.ok ? process.stdout : process.stderr;
  stream.write(`${result.message}\n`);
  process.exit(result.ok ? 0 : 1);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Helper failed."}\n`);
    process.exit(1);
  });
}
