"use client";

import {
  conflictOf,
  mySpaces,
  saveMySpace,
  SPACE_LABEL,
  withRo,
  MySpace,
  SpaceKind,
} from "@/lib/spaces";
import { SpaceConflict } from "@/components/SpaceConflict";
import { openModal } from "@/lib/modal";
import { useEffect, useRef, useState } from "react";
import { roomForName, RoomFor } from "@/lib/room";

/**
 * "내 공간에도 저장할까요?" 팝업: 어떤 공간인지(분석이 읽은 공간을 미리 골라 둔다) · 누가 쓰는지 → 같은 공간이 있으면 교체할지 묻는다
 */
export function SaveSpaceAsk({
  analysisId,
  preview,
  initialKind,
  initialConflict,
  onSaved,
  onClose,
}: {
  analysisId: string;
  preview: string;
  /** 사진을 보고 알아본 공간 (모르면 null → 고르게 한다) */
  initialKind: SpaceKind | null;
  /** 이미 같은 공간이 있으면 처음부터 교체/취소를 보여 준다 */
  initialConflict: MySpace | null;
  onSaved: (space: MySpace) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<SpaceKind | null>(initialKind);
  const guess = initialKind;
  const [roomFor, setRoomFor] = useState<RoomFor>("adult");
  const [spaces, setSpaces] = useState<MySpace[] | null>(null);
  const [asking, setAsking] = useState<MySpace | null>(initialConflict);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = useRef(false);

  useEffect(() => {
    openModal(dialog.current);
    mySpaces()
      .then(setSpaces)
      .catch(() => setSpaces([]));
  }, []);

  function trySave() {
    const other = conflictOf(spaces, kind, roomFor, analysisId);
    if (other) setAsking(other);
    else void save();
  }

  async function save(replace?: MySpace) {
    setBusy(true);
    setError(null);
    try {
      onSaved(await saveMySpace({ analysisId, space: kind, roomFor, replaceSpaceId: replace?.spaceId }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요");
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="photo-ask space-ask"
      aria-label="내 공간에도 저장할까요?"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <header className="photo-ask-head">
        <h2 tabIndex={-1}>{initialConflict ? "같은 공간이 이미 있어요" : "어떤 공간인지 골라 주세요"}</h2>
      </header>
      <div className="photo-ask-main">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="photo-ask-img" src={preview} alt="" />
        <div className="photo-ask-body">
          <p className="muted small-text space-ask-lead">우리 집 사진은 내 공간에도 저장해서, 그 공간에 맞춰 추천받고 버섯집사도 이 공간을 알고 답해요.</p>
          <div className="photo-ask-row">
            <p className="photo-ask-label">어떤 공간인가요?</p>
            <div className="space-guess-chips">
              {(Object.keys(SPACE_LABEL) as SpaceKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={kind === k ? "space-guess-chip on" : "space-guess-chip"}
                  onClick={() => {
                    picked.current = true;
                    setAsking(null);
                    setKind(k);
                  }}
                >
                  {SPACE_LABEL[k]}
                </button>
              ))}
            </div>
            {guess && kind === guess ? (
              <p className="photo-ask-note">사진을 보고 {withRo(SPACE_LABEL[guess])} 골라 뒀어요.</p>
            ) : !guess ? (
              <p className="photo-ask-note">사진만으로는 어떤 공간인지 모르겠어요. 골라 주세요.</p>
            ) : null}
          </div>
          <div className="photo-ask-row">
            <p className="photo-ask-label">누가 쓰나요</p>
            <div className="space-guess-chips">
              {(Object.keys(roomForName) as RoomFor[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={roomFor === k ? "space-guess-chip on" : "space-guess-chip"}
                  onClick={() => {
                    setAsking(null);
                    setRoomFor(k);
                  }}
                >
                  {roomForName[k]}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="error small-text">{error}</p>}
        </div>
      </div>
      <footer className="photo-ask-foot">
        {asking ? (
          <SpaceConflict
            existing={asking}
            busy={busy}
            onReplace={() => void save(asking)}
            onCancel={() => setAsking(null)}
          />
        ) : (
          <>
            <button type="button" className="button small outline" disabled={busy} onClick={onClose}>
              취소
            </button>
            <button type="button" className="button small" disabled={busy || !kind || spaces === null} onClick={trySave}>
              {busy ? "저장하는 중…" : "내 공간에 저장"}
            </button>
          </>
        )}
      </footer>
    </dialog>
  );
}
