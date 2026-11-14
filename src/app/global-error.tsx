"use client";

// Last-resort boundary for errors in the root layout itself. It replaces the whole document, so it carries its own
// <html>, <body> and inline styles (the site stylesheet may not have loaded).
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", color: "#0b1220", background: "#fff" }}>
        <main style={{ maxWidth: 480, margin: "15vh auto 0", padding: "0 20px", textAlign: "center" }}>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>This page didn&apos;t load</h1>
          <p style={{ color: "#5b6474", lineHeight: 1.5, margin: 0 }}>Please try again in a moment.</p>
          {error.digest && <p style={{ color: "#5b6474", fontSize: 12, fontFamily: "monospace" }}>Reference: {error.digest}</p>}
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 24, height: 44, padding: "0 20px", border: 0, borderRadius: 12, background: "#3b82f6", color: "#fff", fontWeight: 600, fontSize: 15, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
