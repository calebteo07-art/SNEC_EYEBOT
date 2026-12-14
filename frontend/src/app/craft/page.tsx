import type { Metadata } from "next";
import { CraftSpecimen } from "./CraftSpecimen";

/* The living specimen of the Crafted toy foundation: every token and core component on one
 * public page, which the craft gate (tests/craft_gate_assert.mjs) audits on four viewports.
 * Public on purpose (no data, nothing behind login); kept out of search. */
export const metadata: Metadata = {
  title: "Design system",
  description: "The EyeBot Crafted toy design system: colour, type, components, motion and sound on one page.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <CraftSpecimen />;
}
