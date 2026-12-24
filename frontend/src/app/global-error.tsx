"use client";
/* The last resort: the root layout itself failed, so this brings its own document and styles.
 * It takes the system's rounded face for the app's own, which that layout loads. */
import type { CSSProperties } from "react";
import "@/styles/index.css";
import { PowerCut } from "@/components/lost/PowerCut.tsx";

const FACES = {
  "--ct-font-display-src": "ui-rounded", "--ct-font-text-src": "system-ui", "--ct-font-code-src": "ui-monospace",
} as CSSProperties;

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en" style={FACES}>
      <body><title>Power cut · EyeBot</title><main id="main"><PowerCut error={error} /></main></body>
    </html>
  );
}
