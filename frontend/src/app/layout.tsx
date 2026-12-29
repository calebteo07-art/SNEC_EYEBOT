import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "@/styles/index.css";
import { Providers } from "./providers";

/* Every face is self-hosted from src/fonts, so a build never reaches out to Google Fonts:
 * that download failed CI on 2026-12-16 and again on 2026-12-29, and it sat in the Render
 * deploy too. The three older families below are Google Fonts' own latin files, byte for byte
 * what next/font/google fetched. Each keeps its CSS variable and the exact weights it declared
 * there (one face per weight, never a range), so a weight outside the list still draws as it
 * did. The family takes the const's name: a `font-family` override in `declarations` names the
 * face but not Turbopack's fallback stack, which then points at a family that isn't there. */

/* AURORA type system: Inter (display and body) and JetBrains Mono, standing in for Google
 * Sans. Consumers read the --font-sans / --font-mono CSS vars. */
const inter = localFont({
  src: "../fonts/inter-latin-wght.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-sans-src",
  display: "swap",
});
const jetbrainsMono = localFont({
  src: [
    { path: "../fonts/jetbrains-mono-latin-wght.woff2", weight: "400" },
    { path: "../fonts/jetbrains-mono-latin-wght.woff2", weight: "500" },
  ],
  style: "normal",
  variable: "--font-mono-src",
  display: "swap",
});
/* Sleek geometric display face for the login (larger, smoother wordmark + card). */
const outfit = localFont({
  src: [
    { path: "../fonts/outfit-latin-wght.woff2", weight: "300" },
    { path: "../fonts/outfit-latin-wght.woff2", weight: "400" },
    { path: "../fonts/outfit-latin-wght.woff2", weight: "500" },
    { path: "../fonts/outfit-latin-wght.woff2", weight: "600" },
  ],
  style: "normal",
  variable: "--font-outfit",
  display: "swap",
});

/* Crafted toy type (docs/design-locks.md, 2026-12-14): the three faces the new system
   allows (OFL, latin, variable weight). preload:false keeps them off legacy pages until a
   screen migrates and actually uses them; the old families above go once their last consumer
   does (docs/notes/crafted-toy-deletion-list.md).
   This Fredoka has one kerning pair zeroed, space then V: it took two thirds of the gap, so
   "Distance Visual Acuity" read as "DistanceVisual Acuity". Replacing the file brings it
   back; font_fallback_assert.mjs measures it. */
const ctDisplay = localFont({
  src: "../fonts/fredoka-wght.woff2",
  weight: "300 700",
  variable: "--ct-font-display-src",
  display: "swap",
  preload: false,
});
const ctText = localFont({
  src: [
    { path: "../fonts/atkinson-next-wght.woff2", weight: "200 800", style: "normal" },
    { path: "../fonts/atkinson-next-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
  variable: "--ct-font-text-src",
  display: "swap",
  preload: false,
});
/* Its zero is slashed by design (rule 7), verified on this exact file. */
const ctCode = localFont({
  src: "../fonts/atkinson-mono-wght.woff2",
  weight: "200 800",
  variable: "--ct-font-code-src",
  display: "swap",
  preload: false,
});

const SITE_DESCRIPTION =
  "Practise eye-care skills with a Socratic tutor, virtual patients, flashcards and a daily streak, built for SNEC ophthalmic assistants, technicians and patient service associates.";

export const metadata: Metadata = {
  metadataBase: new URL("https://snec-ai-chatbot.onrender.com"),
  title: { default: "EyeBot · SNEC clinical training", template: "%s · EyeBot" },
  description: SITE_DESCRIPTION,
  applicationName: "EyeBot",
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    siteName: "EyeBot",
    title: "EyeBot · SNEC clinical training",
    description: SITE_DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Iris, the EyeBot mascot, beside the EyeBot wordmark" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "EyeBot · SNEC clinical training",
    description: SITE_DESCRIPTION,
    images: ["/og.png"],
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "EyeBot",
    statusBarStyle: "default",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  /* = --ct-paper, the Crafted toy canvas. */
  themeColor: "#fdfaf6",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${outfit.variable} ${ctDisplay.variable} ${ctText.variable} ${ctCode.variable}`}
      data-motion=""
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
