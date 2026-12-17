"use client";

import { useEffect, useState } from "react";
import { renderScoreCard, type ScoreCardInput } from "@/game/scoreCard";

export default function ShareScoreCard({
  card,
  setNickname,
  onOpenChange,
}: {
  card: ScoreCardInput;
  setNickname: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [canCopy, setCanCopy] = useState(false);

  function setModal(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
    if (!next) setNote("");
  }

  useEffect(() => {
    setCanCopy(typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write && window.isSecureContext);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancel = false;
    const timer = window.setTimeout(() => {
      void renderScoreCard(card)
        .then((next) => {
          if (cancel) return;
          setBlob(next);
          setError("");
          setPreview(URL.createObjectURL(next));
        })
        .catch(() => {
          if (!cancel) setError("Score card could not be drawn.");
        });
    }, 40);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [open, card]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function download() {
    if (!preview) return;
    const link = document.createElement("a");
    link.href = preview;
    link.download = "rig-or-die-score.png";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function copyImage() {
    if (!blob || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      setCanCopy(false);
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setNote("Copied!");
    } catch {
      setCanCopy(false);
    }
  }

  return (
    <>
      <button type="button" data-testid="share-score" onClick={() => setModal(true)}>SHARE SCORE CARD</button>
      {open && (
        <div className="modal-back" role="presentation" onClick={() => setModal(false)}>
          <div className="modal card-modal" role="dialog" aria-label="Share score card" data-testid="score-card-dialog" onClick={(event) => event.stopPropagation()}>
            <h2>SCORE CARD</h2>
            <label className="card-name">
              NAME ON CARD
              <input data-testid="card-name" maxLength={16} placeholder="KITTY FAN" value={card.nickname} onChange={(event) => setNickname(event.target.value)} aria-label="Name on card" />
            </label>
            {preview && <img className="score-preview" data-testid="score-card-preview" alt="Rig or Die score card" src={preview} width={1080} height={600} />}
            {error && <p className="legend">{error}</p>}
            <div className="row">
              <button type="button" data-testid="score-download" onClick={download} disabled={!preview}>DOWNLOAD PNG</button>
              {canCopy && <button type="button" data-testid="score-copy" onClick={() => void copyImage()}>COPY IMAGE</button>}
              <button type="button" className="ghost" onClick={() => setModal(false)}>CLOSE</button>
            </div>
            {note && <p className="copied" data-testid="score-copy-note">{note}</p>}
          </div>
        </div>
      )}
    </>
  );
}
