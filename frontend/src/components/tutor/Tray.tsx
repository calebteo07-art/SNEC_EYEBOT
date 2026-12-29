"use client";
/* The chalk tray: the paperclip, the field, and ASK. ASK is the screen's one gold key and it
 * is always there: it hops when there is something to send, and pressed with nothing to send
 * it sends nothing (the screen puts the caret in the field instead).
 *
 * Up to three images ride with a question: the paperclip, a paste, or a drop on the board. */
import { forwardRef, useRef, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from "react";
import { ACCEPTED_MIME, MAX_IMAGES, type PreparedImage } from "@/aurora/lib/tutorImages";
import { GameKey } from "@/components/game/GameKey.tsx";
import { ClipIcon, CloseIcon } from "./glyphs.tsx";

export const Tray = forwardRef<HTMLTextAreaElement, {
  value: string;
  onChange: (v: string) => void;
  onAsk: () => void;
  /** A reply is on its way: ASK stays down and takes no second question. */
  busy: boolean;
  /** There is a question or an image to send, and nothing is in the way. */
  ready: boolean;
  placeholder: string;
  images: PreparedImage[];
  onAddFiles: (files: File[]) => void;
  onRemoveImage: (id: string) => void;
  notice: string;
}>(function Tray({ value, onChange, onAsk, busy, ready, placeholder, images, onAddFiles, onRemoveImage, notice }, ref) {
  const fileRef = useRef<HTMLInputElement>(null);
  const full = images.length >= MAX_IMAGES;

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onAsk();
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // so picking the same file again still fires change
    if (files.length) onAddFiles(files);
  };

  /* Paste is how a screenshot really gets attached: Win+Shift+S, then Ctrl+V, with no file on
   * disk to browse to. But a copy out of Word, Excel or Outlook puts a bitmap on the clipboard
   * beside the text, so taking every paste that carries a file would swallow text the student
   * meant to paste. Only a clipboard with no text to lose is an attachment. */
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (!files.length || (e.clipboardData?.getData("text/plain") ?? "")) return;
    e.preventDefault();
    onAddFiles(files);
  };

  return (
    <div className="tu-tray" data-testid="tutor-tray">
      <span className="tu-chalks" aria-hidden="true"><b /><i /><i /><i /></span>

      {images.length > 0 ? (
        <div className="tu-shots" data-testid="tutor-shots">
          <ul className="tu-shots__list">
            {images.map((img) => (
              <li key={img.id} className="tu-shot">
                <img src={img.preview} alt={img.name || "Attached image"} />
                <button type="button" className="tu-shot__x" onClick={() => onRemoveImage(img.id)} aria-label={`Remove ${img.name || "image"}`}>
                  <CloseIcon />
                </button>
              </li>
            ))}
          </ul>
          <p className="tu-shots__hint" data-testid="tutor-shots-hint">
            EyeBot reads these to answer your question. They are not saved. Please don&apos;t attach anything that
            identifies a patient.
          </p>
        </div>
      ) : null}

      {notice ? <p className="tu-notice" role="status" data-testid="tutor-notice">{notice}</p> : null}

      <div className="tu-dock__row">
        <input ref={fileRef} type="file" className="tu-file" accept={ACCEPTED_MIME.join(",")} multiple hidden tabIndex={-1} onChange={onPick} />
        <GameKey
          tone="cream"
          className="tu-clip"
          disabled={busy || full}
          aria-label={full ? `Attachment limit of ${MAX_IMAGES} images reached` : "Attach an image"}
          onClick={() => fileRef.current?.click()}
          data-testid="tutor-clip"
        >
          <ClipIcon />
        </GameKey>
        {/* The wrapper carries the text too, so the field grows with what is typed in every
            browser (its ::after is the same text, laid out invisibly in the same cell). */}
        <div className="tu-grow" data-value={value}>
          <textarea
            ref={ref}
            className="tu-field"
            rows={1}
            maxLength={8000} // the most the server reads of one message
            value={value}
            placeholder={placeholder}
            aria-label="Your question"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            data-testid="tutor-field"
          />
        </div>
        <GameKey tone="gold" className="tu-ask" pulse={ready} busy={busy} onClick={onAsk} data-testid="tutor-ask">Ask</GameKey>
      </div>
      <p className="tu-hint">Enter to send · Shift + Enter for a new line</p>
    </div>
  );
});
