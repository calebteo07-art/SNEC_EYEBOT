"use client";
/* The Studio's own top bar, at every size. On first login the EyeBot chip is not a link: saving
   is the only way on (my call). When editing, Back goes home and drops an unsaved try-on. The
   sound key is the same eyebot_sound switch the account menu holds. */
import Link from "next/link";
import { Logo } from "@/aurora/Logo";
import { I } from "./art.tsx";

export function StudioTop({ edit, sound }: { edit: boolean; sound: boolean }) {
  return (
    <div className="ps-top" data-mode={edit ? "edit" : "first"}>
      {edit ? (
        <Link className="gm-key gm-key--cream ps-back" href="/homepage" aria-label="Back">
          <span className="gm-key__face">
            <span className="gm-key__label">{I.back}<span className="ps-back__word" aria-hidden="true">Back</span></span>
          </span>
        </Link>
      ) : (
        <span className="ps-eb"><span aria-hidden="true"><Logo size={28} /></span><span>EyeBot</span></span>
      )}
      <button className="gm-key gm-key--cream ps-sound" type="button" data-act="sound" aria-pressed={sound}>
        <span className="gm-key__face">
          <span className="gm-key__label">{I.sound}<span className="gm-sr">Game sounds</span></span>
        </span>
      </button>
    </div>
  );
}
