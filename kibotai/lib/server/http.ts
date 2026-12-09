import "server-only";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { safeError } from "@/lib/redact";

export async function apiUser() {
  const user = await currentUser();
  if (!user) return null;
  return user;
}

export function unauthorized() {
  return NextResponse.json({ error: "Sign in to continue.", code: "unauthorized" }, { status: 401 });
}

export function fail(error: unknown, status = 400) {
  const known = typeof error === "object" && error && "status" in error && typeof (error as { status?: number }).status === "number" ? (error as { status: number }) : null;
  const code = status === 404 ? "not_found" : "error";
  return NextResponse.json({ error: safeError(error), code }, { status: known && known.status >= 400 && known.status < 600 ? known.status : status });
}

export function sse(stream: ReadableStream<Uint8Array>) {
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export function sseStream(run: (send: (event: unknown) => void, signal: AbortSignal) => Promise<void>, signal: AbortSignal) {
  const encoder = new TextEncoder();
  return sse(
    new ReadableStream({
      async start(controller) {
        const send = (event: unknown) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            /* closed */
          }
        };
        try {
          await run(send, signal);
        } catch (error) {
          send({ type: "error", message: safeError(error) });
        } finally {
          try {
            controller.close();
          } catch {
            /* closed */
          }
        }
      },
    }),
  );
}
