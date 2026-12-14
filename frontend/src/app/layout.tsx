import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono, Outfit, Playfair_Display, Bricolage_Grotesque, Manrope, Bungee } from "next/font/google";
import localFont from "next/font/local";
import "@/styles/index.css";
import { Providers } from "./providers";

/* AURORA type system — Google Sans isn't on the public Google Fonts CDN, so
 * we use the documented analog (path b): Inter (display/body) + JetBrains
 * Mono (mono), both via next/font/google (zero external CDN at runtime).
 * Swappable to self-hosted Google Sans later without touching consumers,
 * since they read the --font-sans / --font-mono CSS vars. */
const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans-src",
  display: "swap",
});
const mono = JetBrains_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-mono-src",
  display: "swap",
});
/* Sleek geometric display face for the login (larger, smoother wordmark + card). */
const display = Outfit({
  weight: ["300", "400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});
/* Flamboyant high-contrast editorial serif — the dashboard greeting flourish
   (italic) and the Flashcards "Living Retina" plates (upright display + italic
   accents), so both styles are loaded. */
const flourish = Playfair_Display({
  weight: ["600", "700", "800"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-flourish",
  display: "swap",
});
/* Warm, characterful display face for the redesigned home (greeting, tile titles,
   big streak/stat numerals). Loaded here so it's available app-wide via the var. */
const homeDisplay = Bricolage_Grotesque({
  weight: ["500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-bricolage-src",
  display: "swap",
});
/* Manrope — the reading sans for the Tutor/Chat surface. Scoped to `.aurora-chat`
   via --font-sans (see aurora.css); the "Mono + Electric" accent labels (var(--font-mono))
   stay JetBrains Mono. Loaded here so the CSS var is available app-wide. */
const manrope = Manrope({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-manrope-src",
  display: "swap",
});
/* Bungee — loud arcade signage face for the Leaderboard hero (title + filter chips), the
   "game scoreboard" aesthetic. Single-weight (400) display font; scoped via --font-arcade. */
const arcade = Bungee({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-arcade",
  display: "swap",
});

/* Crafted toy type (docs/design-locks.md, 2026-12-14): the three faces the new system
   allows, self-hosted from src/fonts (OFL, latin, variable weight) so the build never
   fetches them. preload:false keeps them off legacy pages until a screen migrates and
   actually uses them; the old families above go once their last consumer does
   (docs/notes/crafted-toy-deletion-list.md). */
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
      className={`${sans.variable} ${mono.variable} ${display.variable} ${flourish.variable} ${homeDisplay.variable} ${manrope.variable} ${arcade.variable} ${ctDisplay.variable} ${ctText.variable} ${ctCode.variable}`}
      data-motion=""
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
