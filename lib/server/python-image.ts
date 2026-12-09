import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export async function createPythonImage(prompt: string, signal: AbortSignal) {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "kibotai-image-"));
  const promptPath = path.join(tempDir, "prompt.txt");
  const outputPath = path.join(tempDir, "image.png");
  const scriptPath = path.join(process.cwd(), "scripts", "draw-image.py");

  try {
    await writeFile(promptPath, prompt, "utf8");
    await new Promise<void>((resolve, reject) => {
      const executable = process.env.KIBOTAI_PYTHON || (process.platform === "win32" ? "python" : "python3");
      const child = spawn(executable, [scriptPath, promptPath, outputPath], {
        stdio: ["ignore", "ignore", "ignore"],
        windowsHide: true,
      });
      let settled = false;
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, 20_000);
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        signal.removeEventListener("abort", abort);
        if (error) reject(error);
        else resolve();
      };
      const abort = () => {
        child.kill();
        finish(new Error("Python image drawing was cancelled."));
      };
      signal.addEventListener("abort", abort, { once: true });
      child.once("error", (error: NodeJS.ErrnoException) => {
        finish(error.code === "ENOENT"
          ? new Error("Python 3 was not found. Install Python 3 and make sure it is on PATH.")
          : new Error("Could not start Python image drawing."));
      });
      child.once("close", (code) => {
        if (timedOut) finish(new Error("Python image drawing timed out."));
        else if (signal.aborted) finish(new Error("Python image drawing was cancelled."));
        else if (code !== 0) finish(new Error(`Python image drawing failed with exit code ${code ?? "unknown"}.`));
        else finish();
      });
      if (signal.aborted) abort();
    });

    const image = await readFile(outputPath);
    if (!image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
      throw new Error("Python image drawing did not produce a valid PNG.");
    }
    return image;
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
