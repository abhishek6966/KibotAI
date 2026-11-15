"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "ui-sans-serif, system-ui", background: "#f9fafb", color: "#111827", margin: 0 }}>
        <main style={{ maxWidth: 480, margin: "20vh auto", padding: 24 }}>
          <p>KibotAI</p>
          <h1>Something on our side failed</h1>
          <p>The last action did not finish. Retry, then return home if it still fails.</p>
          <p style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }}>kibotai.error server</p>
          <button type="button" onClick={reset} style={{ marginTop: 16, height: 44, borderRadius: 999, border: 0, padding: "0 16px", background: "#111827", color: "#fff" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
