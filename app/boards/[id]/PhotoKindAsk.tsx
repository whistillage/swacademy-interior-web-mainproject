"use client";

import {
  conflictOf,
  guessSpace,
  mySpaces,
  SPACE_LABEL,
  withRo,
  MySpace,
  SpaceKind,
} from "@/lib/spaces";
import { SpaceConflict } from "@/components/SpaceConflict";
import { ShareSwitch } from "@/components/ShareSwitch";
import { openModal } from "@/lib/modal";
import { HomeIcon, StarIcon } from "@/components/KindIcons";
import { useEffect, useRef, useState } from "react";
import { BoardPhotoKind } from "@/lib/boards";

export interface PhotoPick {
  kind: BoardPhotoKind;
  shared: boolean;
  /** 우리 집 사진을 내 공간에도 저장할 때 공간 종류 (undefined 면 저장하지 않음) */
  space?: SpaceKind | null;
  replaceSpaceId?: string;
}

/**
 * 사진을 고르면 올리기 전에 한 카드에서 묻는다.
 * ① 어떤 사진인지 (우리 집 / 스타일) ② 우리 집이면 어떤 공간인지 (사진을 보고 미리 골라 둔다)
 * ③ 집 구경 공개 (사진 한 장 단위, 기본은 나만 보기). 같은 공간이 이미 있으면 교체할지 묻는다
 */
export function PhotoKindAsk({
  file,
  preview,
  onPick,
  onCancel,
}: {
  file: File;
  preview: string;
  onPick: (pick: PhotoPick) => void;
  onCancel: () => void;
}) {
  const [kindOf, setKindOf] = useState<BoardPhotoKind | null>(null);
  const [shared, setShared] = useState(false);
  const [space, setSpace] = useState<SpaceKind | null>(null);
  const [guess, setGuess] = useState<SpaceKind | null>(null);
  const [guessing, setGuessing] = useState(false);
  const [spaces, setSpaces] = useState<MySpace[] | null>(null);
  const [asking, setAsking] = useState<MySpace | null>(null);
  const picked = useRef(false);
  const home = kindOf === "MY_HOME";

  // 우리 집을 고르면 공간 종류 알아보기와 내 공간 목록을 함께 가져온다 (한 번만)
  const started = useRef(false);
  useEffect(() => {
    if (!home || started.current) return;
    started.current = true;
    setGuessing(true);
    guessSpace(file)
      .then((k) => {
        setGuess(k);
        if (k && !picked.current) setSpace(k);
      })
      .catch(() => undefined)
      .finally(() => setGuessing(false));
    mySpaces()
      .then(setSpaces)
      .catch(() => setSpaces([]));
  }, [home, file]);

  function submit() {
    if (!kindOf) return;
    if (!home) return onPick({ kind: "STYLE", shared });
    const existing = conflictOf(spaces, space);
    if (existing) setAsking(existing);
    else onPick({ kind: "MY_HOME", shared, space });
  }

  // 미리 골라 둔 공간을 그대로 두었을 때만 "사진을 보고 골라 뒀어요"
  const note = !home
    ? null
    : guessing
      ? "사진을 보고 어떤 공간인지 알아보는 중이에요…"
      : guess && space === guess
        ? `사진을 보고 ${withRo(SPACE_LABEL[guess])} 골라 뒀어요. 맞는지 확인해 주세요.`
        : space
          ? `내 공간에 ${withRo(SPACE_LABEL[space])} 저장해 둘게요.`
          : "공간을 고르면 그 공간에 맞게 추천받을 수 있어요.";

  // 화면 가운데 팝업으로 연다 (Esc·바깥 누르기 = 취소)
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => openModal(dialog.current), []);

  return (
    <dialog
      ref={dialog}
      className="photo-ask"
      aria-label="사진 올리기"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <header className="photo-ask-head">
        <h2 tabIndex={-1}>사진 올리기</h2>
        <ShareSwitch checked={shared} onChange={setShared} />
      </header>

      <div className="photo-ask-main">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="photo-ask-img" src={preview} alt="올릴 사진" />
        <div className="photo-ask-body">
          <div className="photo-ask-row">
            <p className="photo-ask-label">어떤 사진인가요?</p>
            <div className="photo-ask-options" role="radiogroup" aria-label="사진 종류">
              {(["MY_HOME", "STYLE"] as BoardPhotoKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kindOf === k}
                  className={kindOf === k ? "photo-ask-option on" : "photo-ask-option"}
                  onClick={() => {
                    setKindOf(k);
                    setAsking(null);
                  }}
                >
                  <span className="photo-ask-option-icon">{k === "MY_HOME" ? <HomeIcon size={18} /> : <StarIcon size={18} />}</span>
                  <span>
                    <strong>{k === "MY_HOME" ? "우리 집 사진" : "따라 하고 싶은 스타일"}</strong>
                    <small>{k === "MY_HOME" ? "내 공간에도 저장해 그 공간에 맞게 추천받아요" : "이런 분위기로 꾸미고 싶은 사진이에요"}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {home && (
            <div className="photo-ask-row">
              <p className="photo-ask-label">어떤 공간인가요?</p>
              <div className="space-guess-chips">
                {(Object.keys(SPACE_LABEL) as SpaceKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={space === k ? "space-guess-chip on" : "space-guess-chip"}
                    onClick={() => {
                      picked.current = true;
                      setAsking(null);
                      setSpace(k);
                    }}
                  >
                    {SPACE_LABEL[k]}
                  </button>
                ))}
              </div>
              {note && <p className="photo-ask-note">{note}</p>}
            </div>
          )}
        </div>
      </div>

      <footer className="photo-ask-foot">
        {asking ? (
          <SpaceConflict
            existing={asking}
            onReplace={() => onPick({ kind: "MY_HOME", shared, space, replaceSpaceId: asking.spaceId })}
            onCancel={() => setAsking(null)}
          />
        ) : (
          <>
            <button type="button" className="button small outline" onClick={onCancel}>
              취소
            </button>
            <button type="button" className="button small" disabled={!kindOf || (home && spaces === null)} onClick={submit}>
              올리기
            </button>
          </>
        )}
      </footer>
    </dialog>
  );
}
