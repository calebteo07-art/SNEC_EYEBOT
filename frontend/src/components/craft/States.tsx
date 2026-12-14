/* EmptyState and ErrorState. Calm, specific copy (what happened, what to do next) and at
 * most one way forward. Errors are announced; empty states are not. */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { AlertGlyph, InfoGlyph } from "./glyphs.tsx";

interface StateProps {
  title: string;
  children?: ReactNode;
  /** One Button. */
  action?: ReactNode;
  /** Optional art, e.g. Iris (/brand/iris.png, never redrawn). Decorative. */
  art?: string;
}

function State({ kind, title, children, action, art }: StateProps & { kind: "empty" | "error" }) {
  const G = kind === "error" ? AlertGlyph : InfoGlyph;
  return (
    <div className={cx("ct-state", `ct-state--${kind}`)} role={kind === "error" ? "alert" : undefined}>
      {art ? <img className="ct-state__art" src={art} alt="" width={96} height={96} /> : <G className="ct-state__glyph" />}
      <h2 className="ct-state__title">{title}</h2>
      {children ? <p className="ct-state__body">{children}</p> : null}
      {action}
    </div>
  );
}

export const EmptyState = (p: StateProps) => <State kind="empty" {...p} />;
export const ErrorState = (p: StateProps) => <State kind="error" {...p} />;
