"use client";

import dynamic from "next/dynamic";
import localFont from "next/font/local";

/* The two faces sign-in draws, preloaded here so that a first visit never swaps one in. It is the
 * only screen that draws either. Outfit is its own: a sleek geometric display face for the
 * wordmark and the card. Inter is the root layout's too, without the preload; this copy is
 * declared after it under the same family name, so on this page it is the one that is used. Both
 * follow the rules in app/layout.tsx (one face per weight, the family named by its const). */
const inter = localFont({
  src: "../../fonts/inter-latin-wght.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-sans-src",
  display: "swap",
});
const outfit = localFont({
  src: [
    { path: "../../fonts/outfit-latin-wght.woff2", weight: "300" },
    { path: "../../fonts/outfit-latin-wght.woff2", weight: "400" },
    { path: "../../fonts/outfit-latin-wght.woff2", weight: "500" },
    { path: "../../fonts/outfit-latin-wght.woff2", weight: "600" },
  ],
  style: "normal",
  variable: "--font-outfit",
  display: "swap",
});

/* ssr:false — screens were written against browser globals (storage, WebGL)
 * and must never prerender. */
const OnboardingScreen = dynamic(
  () => import("@/screens/OnboardingScreen").then((m) => m.OnboardingScreen),
  { ssr: false },
);

export default function LoginPage() {
  return <OnboardingScreen fonts={`${inter.variable} ${outfit.variable}`} />;
}
