/* The ticket kiosk is the search: it looks inside the lens, and every word typed must match
 * (caseFilter's searchCases). */
import { Glyph } from "./glyphs.tsx";

export function Kiosk({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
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
        placeholder="Name or complaint"
        autoComplete="off"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        data-testid="case-search"
      />
    </form>
  );
}
