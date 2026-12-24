/* One door, the piece every lost, failed and empty state is made of. The corridor hangs five
 * of them in perspective; a card stands one up flat. Lit, it wears its place's colour with the
 * tab's own art in the window; dark, it did not load. Pointer-only as a link: the keys beside
 * the scene are the same five links, so the keyboard and a screen reader meet each one once. */
import Link from "next/link";
import { PLACES, type Place } from "./lostModel.ts";

export function Door({ place, lit = false, open = false, tag, href, onPoint }: {
  place: Place;
  lit?: boolean;
  /** Ajar: its key, or the door itself, is being pointed at. */
  open?: boolean;
  tag?: string;
  href?: string;
  onPoint?: (on: boolean) => void;
}) {
  const { label, art } = PLACES[place];
  const parts = (
    <>
      {lit ? <><i className="lc-door__halo lc-door__halo--far" /><i className="lc-door__halo" /></> : null}
      <span className="lc-door__sign">{label}</span>
      <span className="lc-door__frame">
        <span className="lc-door__room">{lit ? <img src={art} alt="" /> : null}</span>
        <span className="lc-door__leaf">
          <i className="lc-door__glass">{lit ? <img src={art} alt="" /> : null}</i>
          <i className="lc-door__plate" />
          <i className="lc-door__bar" />
          {tag ? <b className="lc-door__tag">{tag}</b> : null}
        </span>
      </span>
    </>
  );
  const props = { className: "lc-door", "data-place": place, "data-lit": lit || undefined, "data-open": open || undefined };
  return href ? (
    <Link {...props} href={href} tabIndex={-1} onPointerEnter={() => onPoint?.(true)} onPointerLeave={() => onPoint?.(false)}>{parts}</Link>
  ) : <span {...props}>{parts}</span>;
}
