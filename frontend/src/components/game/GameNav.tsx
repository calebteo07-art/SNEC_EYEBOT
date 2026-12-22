"use client";
/* The game tabs: a rail beside the screen on a fine pointer, a tab bar under the thumb on a
 * phone held upright, a slim icon rail on a phone on its side (game.css decides which). Six
 * places for a student, plus Admin for trainers and admins. Each tab is a rendered 3D object,
 * the same art the quest board uses, so a place looks the same wherever it is named. Vision,
 * the sixth (`solo`, 2026-12-22), is a pair of spectacles drawn in code like Admin's shield:
 * rendered art needs a paid generator, which no solo run has.
 *
 * leaveGuard still owns "are you sure?" for a live flashcard deck or OSCE station: a tab only
 * navigates if the guard lets it. That includes the tab of the place you are inside: Patients,
 * pressed from a consult, leaves the consult, so it asks like any other way out. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/screens/AuthContext";
import { leaveGuard } from "@/aurora/lib/leaveGuard";
import { Logo } from "@/aurora/Logo";
import { cue } from "@/lib/feedback.ts";

interface Tab { href: string; label: string; art: string }

const SPECTACLES = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="6.5" cy="13.5" r="3.5" />
    <circle cx="17.5" cy="13.5" r="3.5" />
    <path d="M10 13.5q2-1.6 4 0M3 13.5l1.5-6M21 13.5l-1.5-6" />
  </svg>
);

const TABS: Tab[] = [
  { href: "/homepage", label: "Home", art: "/brand/iris.png" },
  { href: "/flashcards", label: "Cards", art: "/brand/home/icon-deck.webp" },
  { href: "/cases", label: "Patients", art: "/brand/home/icon-scope.webp" },
  { href: "/chat", label: "Tutor", art: "/brand/home/icon-tutor.webp" },
  { href: "/leaderboard", label: "League", art: "/brand/tiers/crown.webp" },
];

export function GameNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const staff = user?.role === "trainer" || user?.role === "admin";
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  const tab = (t: Tab, art: React.ReactNode) => (
    <Link
      key={t.href}
      href={t.href}
      className="gm-tab"
      data-testid={`tab-${t.href.slice(1)}`}
      aria-current={isActive(t.href) ? "page" : undefined}
      onClick={(e) => {
        if (pathname === t.href) return;
        if (leaveGuard.intercept(t.href)) e.preventDefault();
        else cue("tap");
      }}
    >
      <span className="gm-tab__ico" aria-hidden="true">{art}</span>
      <span className="gm-tab__label">{t.label}</span>
    </Link>
  );

  return (
    <nav className="gm-nav" aria-label="Main" data-testid="game-nav">
      <div className="gm-nav__plate">
        <span className="gm-nav__mark"><Logo size={34} tone="white" /></span>
        {TABS.map((t) => tab(t, <img src={t.art} alt="" width={44} height={44} />))}
        {tab({ href: "/vision", label: "Vision", art: "" }, SPECTACLES)}
        {staff ? (
          <>
            <span className="gm-nav__spacer" />
            {tab(
              { href: "/admin", label: "Admin", art: "" },
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l7 3v5c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V6l7-3z" />
                <path d="M9 12l2.2 2.2L15 10.4" />
              </svg>,
            )}
          </>
        ) : null}
      </div>
    </nav>
  );
}
