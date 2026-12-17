"use client";
/* The keys: the dice and the gold key, the save error above them, and the strip that carries the
   look and Iris's line once the stage has scrolled away on a phone. The gold key is drawn here
   rather than with GameKey: it carries the P1 chip, the chevrons and aria-disabled. */
import type { AvatarConfig } from "@/aurora/avatar/axes.generated";
import { cx } from "@/components/craft/cx.ts";
import { CHEER_IMG, DOTS, I, IRIS_IMG, thumbSrc } from "./art.tsx";
import { Composite } from "./Stage.tsx";
import { canSave, goHint, goLabel, shownRef, type StudioState } from "./studioModel.ts";

const SAVE_ERROR = "Couldn't save your Eyecon. Check your connection, then try again.";

export function StudioBar({ s, loading, ready, look }: {
  s: StudioState; loading: boolean; ready: boolean; look: Partial<AvatarConfig> | null;
}) {
  const rolling = !!s.roll;
  const can = canSave(s);
  const tile = shownRef(s);
  return (
    <div className="ps-bar">
      <div className="ps-strip" aria-hidden="true">
        <span className="ps-strip__look">
          {!ready ? null : tile ? (
            <img src={thumbSrc(tile)} alt="" width={256} height={256} />
          ) : look ? (
            <Composite config={look} />
          ) : null}
          <span className="ps-strip__q">?</span>
        </span>
        <span className="ps-strip__say">
          <img className="ps-strip__iris" src={s.saved ? CHEER_IMG : IRIS_IMG} alt="" width={512} height={512} />
          <span className={cx("ps-strip__line", rolling && "ps-strip__dots")}>{rolling ? DOTS : s.line}</span>
        </span>
      </div>
      <div className="ps-alertslot">
        {s.error && <p className="ps-alert" role="alert">{I.alert}<span>{SAVE_ERROR}</span></p>}
      </div>
      <div className="ps-keys">
        <button
          className="gm-key gm-key--cream ps-dice"
          type="button"
          data-act="roll"
          aria-disabled={s.saving || loading || s.saved ? "true" : undefined}
        >
          <span className="gm-key__face"><span className="gm-key__label">{I.dice}<span className="ps-dice__word">Surprise me</span></span></span>
        </button>
        <button
          className={cx(
            "gm-key gm-key--gold gm-key--lg ps-go",
            s.needpick && !can && "is-need",
            (s.saving || s.saved) && "is-saving",
            s.error && !s.saving && "is-retry",
          )}
          type="button"
          data-act="go"
          aria-describedby="ps-go-hint"
          aria-disabled={s.saving || !can ? "true" : undefined}
        >
          <span className="gm-key__face">
            <span className="gm-key__label">
              <span className="ps-go__p1" aria-hidden="true">P1</span>
              <span className="ps-go__text">{goLabel(s)}</span>
              <span className="ps-go__arrows">{I.go}</span>
            </span>
          </span>
        </button>
        <span id="ps-go-hint" className="gm-sr">{goHint(s)}</span>
      </div>
    </div>
  );
}
