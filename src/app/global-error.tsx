"use client";

/** Shown when the root layout itself fails, so it cannot rely on app styles. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
        <h1>Something went wrong</h1>
        <p>Reload the page. If it keeps happening, contact your administrator.</p>
      </body>
    </html>
  );
}
