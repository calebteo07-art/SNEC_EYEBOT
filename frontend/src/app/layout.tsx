import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "@/styles/index.css";
import { Providers } from "./providers";

/* Every face is a file in src/fonts (OFL, latin, variable weight), so the build fetches
   nothing: next/font/google downloaded these while `next build` ran, and CI went red
   whenever Google did not answer. tests/fonts_local_logic.mjs holds it.

   The five below are from before the redesign. The sign-in and the studio draw them, and
   so does the change-password card, which can open over any screen. The body's font is
   still Inter, so what is drawn outside a redesigned screen's root inherits it unless it
   is given that screen's face: the offline banner, the tour and the command palette are
   (tests/outside_faces_assert.mjs); the password card and the error screen are not yet.
   None is on every page, so none is preloaded: a page fetches one when its first glyph is drawn, and shows the fallback
   until then. The files are the latin ones next/font/google served, and each weight is
   declared on its own as Google declared it, so a weight outside the list resolves as it
   did. The other subsets (latin-ext, Vietnamese, Greek, Cyrillic) are not here: a letter
   outside latin falls to the next font in the list, as it does in the three faces below.
   They go when their last screen migrates (docs/notes/crafted-toy-deletion-list.md).

   Inter: the body face of the old shell (--font-sans). */
const sans = localFont({
  src: "../fonts/inter-latin-wght.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-sans-src",
  display: "swap",
  preload: false,
});
/* JetBrains Mono: --font-mono, the old shell's small labels and, on the studio, the command
   palette's keys. */
const mono = localFont({
  src: [
    { path: "../fonts/jetbrains-mono-latin-wght.woff2", weight: "400", style: "normal" },
    { path: "../fonts/jetbrains-mono-latin-wght.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-mono-src",
  display: "swap",
  preload: false,
});
/* Outfit: the sign-in's wordmark and card. */
const display = localFont({
  src: [
    { path: "../fonts/outfit-latin-wght.woff2", weight: "300", style: "normal" },
    { path: "../fonts/outfit-latin-wght.woff2", weight: "400", style: "normal" },
    { path: "../fonts/outfit-latin-wght.woff2", weight: "500", style: "normal" },
    { path: "../fonts/outfit-latin-wght.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-outfit",
  display: "swap",
  preload: false,
});
/* Bricolage Grotesque: the studio's display face. */
const homeDisplay = localFont({
  src: [
    { path: "../fonts/bricolage-grotesque-latin-wght.woff2", weight: "500", style: "normal" },
    { path: "../fonts/bricolage-grotesque-latin-wght.woff2", weight: "600", style: "normal" },
    { path: "../fonts/bricolage-grotesque-latin-wght.woff2", weight: "700", style: "normal" },
    { path: "../fonts/bricolage-grotesque-latin-wght.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-bricolage-src",
  display: "swap",
  preload: false,
});
/* Manrope: the studio's body face (studio.css pins it). */
const manrope = localFont({
  src: [
    { path: "../fonts/manrope-latin-wght.woff2", weight: "400", style: "normal" },
    { path: "../fonts/manrope-latin-wght.woff2", weight: "500", style: "normal" },
    { path: "../fonts/manrope-latin-wght.woff2", weight: "600", style: "normal" },
    { path: "../fonts/manrope-latin-wght.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-manrope-src",
  display: "swap",
  preload: false,
});

/* Crafted toy type (docs/design-locks.md, 2026-12-14): the three faces the new system
   allows. preload:false keeps each off a page until a screen there draws it. */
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
      className={`${sans.variable} ${mono.variable} ${display.variable} ${homeDisplay.variable} ${manrope.variable} ${ctDisplay.variable} ${ctText.variable} ${ctCode.variable}`}
      data-motion=""
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
