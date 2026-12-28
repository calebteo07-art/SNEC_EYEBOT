"use client";
/* One door of the corridor, inside a screen. DoorCard is for a screen whose main read failed
 * (the door is dark, the lamp is out and her torch is the only light) or came back empty (the
 * door is lit, with a sign on it, and she stands under the lamp). DoorSlip is the small one, for a part of a screen she already stands in: the dark door,
 * her torch shone in from the side, and the words, so there is never a second Iris. The words are lostModel's NOTES. */
import { useRef, useState, type ReactNode } from "react";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import { Dust, Lamp } from "./Corridor.tsx";
import { Door } from "./Door.tsx";
import { LostIris, Torch } from "./LostIris.tsx";
import { ReloadKey } from "./ReloadKey.tsx";
import type { Note } from "./lostModel.ts";

interface Props {
  note: Note;
  /** The keys: all of them on an empty place, the ones after RELOAD on a failed one. */
  children?: ReactNode;
  as?: "h1" | "h2" | "h3";
  /** Blue where the screen already has its one gold key. */
  reload?: "gold" | "blue";
  "data-testid"?: string;
}

function Say({ note, children, as: H = "h2", reload = "gold", onLights, ribbon }: Props & { onLights: () => void; ribbon?: boolean }) {
  return (
    <div className="lc-say">
      {ribbon ? <p className="lc-kicker">{note.ribbon}</p> : null}
      <H className="lc-title">{note.title}</H>
      <p className="lc-line">{note.line}</p>
      <div className="lc-keys">
        {note.kind === "failed" ? <ReloadKey tone={reload} onLights={onLights} /> : null}
        {children}
      </div>
    </div>
  );
}

export function DoorCard(props: Props) {
  const { note } = props;
  const [relit, setRelit] = useState(false);
  const [here, setHere] = useState(false);
  const root = useRef<HTMLElement>(null);
  useIdlePause(root);
  const lit = note.kind === "empty" || relit;
  return (
    <section ref={root} className="lc-card gm-layer" data-place={note.place} data-kind={note.kind} data-dark={!lit || undefined} data-here={here || undefined}
      data-testid={props["data-testid"] ?? "door-card"} role={note.kind === "failed" ? "alert" : undefined}>
      <div className="lc-card__art" aria-hidden="true">
        <div className="lc-set">
          <i className="lc-set__floor" />
          {lit ? <i className="lc-set__spill" /> : <i className="lc-set__shade" />}
          <Lamp />
          <i className="lc-set__pool" />
          <Door place={note.place} lit={lit} tag={note.tag} />
          {lit ? <i className="lc-cone" /> : null}
          <Dust />
          <span className="lc-set__iris">
            <LostIris found={note.kind === "empty"} onHere={() => setHere(true)} />
            {note.kind === "empty" ? null : <span className="lc-huh">?</span>}
          </span>
        </div>
      </div>
      <Say {...props} ribbon onLights={() => setRelit(true)} />
    </section>
  );
}

export function DoorSlip(props: Props) {
  const [relit, setRelit] = useState(false);
  return (
    <section className="lc-slip gm-layer" data-place={props.note.place} data-kind={props.note.kind}
      data-testid={props["data-testid"] ?? "door-slip"} role="alert">
      <div className="lc-slip__art" aria-hidden="true">
        <i className="lc-set__floor" />
        {relit ? null : <i className="lc-set__shade" />}
        <Door place={props.note.place} lit={relit} />
        {relit ? null : <Torch />}
      </div>
      <Say {...props} onLights={() => setRelit(true)} />
    </section>
  );
}
