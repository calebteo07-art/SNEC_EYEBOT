/* The ticket kiosk is the search: it looks inside the lens, and every word typed must match
 * (caseFilter's searchCases). */
import { useSyncExternalStore } from "react";
import { Glyph } from "./glyphs.tsx";

/* The narrowest phones have room for six letters fewer, and a hint cut short says nothing. */
const NARROW = "(max-width: 359px)";
const watch = (onChange: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
};

export function Kiosk({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  const narrow = useSyncExternalStore(watch, () => window.matchMedia(NARROW).matches, () => false);
  return (
    <form className="wr-kiosk" role="search" onSubmit={(e) => e.preventDefault()}>
      <span className="wr-kiosk__head" aria-hidden="true">
        <Glyph name="search" />
        <span className="wr-kiosk__words">Find a patient</span>
      </span>
      <label className="gm-sr" htmlFor="wr-q">Find a patient by name, complaint or condition</label>
      <input
        id="wr-q"
        className="wr-kiosk__field"
        type="search"
        placeholder={narrow ? "Find by name" : "Name or complaint"}
        autoComplete="off"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        data-testid="case-search"
      />
    </form>
  );
}
