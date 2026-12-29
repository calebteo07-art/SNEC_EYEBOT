"use client";
/* The last resort: the root layout itself failed, so this brings its own document and styles.
 * It takes the system's rounded face for the app's own, which that layout loads. Next sends this
 * file with every route, so the power cut's own stylesheet comes with its chunk (Crash.tsx). */
import type { CSSProperties } from "react";
import "@/styles/index.css";
import { Crash } from "@/components/lost/Crash.tsx";

const FACES = {
  "--ct-font-display-src": "ui-rounded", "--ct-font-text-src": "system-ui", "--ct-font-code-src": "ui-monospace",
} as CSSProperties;

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en" style={FACES}>
      <body><title>Power cut · EyeBot</title><main id="main"><Crash error={error} /></main></body>
    </html>
  );
}
