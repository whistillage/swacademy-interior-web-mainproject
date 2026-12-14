"use client";

import {
  conflictOf,
  guessSpace,
  mySpaces,
  saveMySpace,
  savedSpaceOf,
  SPACE_LABEL,
  withRo,
  MySpace,
  SpaceKind,
} from "@/lib/spaces";
import { ShareSwitch } from "@/components/ShareSwitch";
import { TasteCompare } from "./TasteCompare";
import { HomeIcon, StarIcon } from "@/components/KindIcons";
import { useEffect, useState } from "react";
import {
  markBoardPhoto,
  BoardPhotoKind,
  Board,
  BoardPhoto,
} from "@/lib/boards";
import { showToast } from "@/components/Toast";
import Link from "next/link";
import { SaveSpaceAsk } from "./SaveSpaceAsk";

/** 보드 사진 주소에서 사진을 받아 어떤 공간인지 알아본다 (시작 화면과 같은 판별) */
async function guessSpaceFromUrl(url: string): Promise<SpaceKind | null> {
  try {
    const blob = await fetch(url, { credentials: "include" }).then((r) => (r.ok ? r.blob() : Promise.reject()));
    return await guessSpace(new File([blob], "photo", { type: blob.type || "image/jpeg" }));
  } catch {
    return null;
  }
}

/**
 * 보드 사진 창 오른쪽 맨 위: 이 사진 설정 한 줄. [집|별] 사진 종류 · 내 공간 상태 ……… 집 구경 스위치.
 * 별 → 집으로 바꾸면 사진을 보고 어떤 공간인지 알아본 뒤
 *  - 내 공간에 그 공간이 없으면 바로 저장하고 알림
 *  - 이미 있거나(교체/취소) 공간을 모르겠으면 팝업으로 묻는다
 * own = 내가 올린 사진 (저장해 온 남의 사진은 설정이 없다. 삭제는 창 오른쪽 위 휴지통)
 */
export function PhotoKindBar({
  board,
  photo,
  own,
  onChanged,
}: {
  board: Board;
  photo: BoardPhoto;
  own: boolean;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<MySpace | null>(null);
  const [asking, setAsking] = useState<{ kind: SpaceKind | null; conflict: MySpace | null } | null>(null);
  /** 우리 집으로 바꾼 뒤 사진으로 공간을 알아보는 동안만 (별로 바꿀 때는 안 뜬다) */
  const [guessing, setGuessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const home = photo.photoKind === "MY_HOME";

  useEffect(() => {
    if (!home || !own) return;
    let stopped = false;
    savedSpaceOf(photo.analysisId)
      .then((s) => !stopped && setSaved(s))
      .catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, [home, own, photo.analysisId]);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  /** 우리 집으로 바꾼 뒤: 비어 있는 공간이면 바로 저장, 아니면 묻는다 */
  async function saveToMySpace() {
    if (saved) return;
    setGuessing(true);
    const [kind, spaces] = await Promise.all([guessSpaceFromUrl(photo.url), mySpaces().catch(() => [] as MySpace[])]).finally(() =>
      setGuessing(false),
    );
    const conflict = conflictOf(spaces, kind, "adult", photo.analysisId);
    if (!kind || conflict) {
      setAsking({ kind, conflict });
      return;
    }
    const space = await saveMySpace({ analysisId: photo.analysisId, space: kind, roomFor: "adult" });
    setSaved(space);
    showToast({ message: `내 공간에 ${withRo(SPACE_LABEL[kind])} 저장했어요`, imageUrl: photo.url });
  }

  const kindNow = photo.photoKind ?? "STYLE";
  // 스타일 사진(과 저장해 온 사진)은 내 공간과 견줄 수 있다. 우리 집 사진은 그 자체가 내 공간이라 견주지 않는다
  const [comparing, setComparing] = useState(false);
  const compareButton = (
    <>
      <button type="button" className="button small outline taste-open" onClick={() => setComparing(true)}>
        내 공간과 비교
      </button>
      {comparing && <TasteCompare boardId={board.boardId} analysisId={photo.analysisId} photoUrl={photo.url} onClose={() => setComparing(false)} />}
    </>
  );
  if (!own) {
    return (
      <div className="photo-settings">
        <p className="photo-settings-text">
          <strong>저장해 온 사진</strong>
        </p>
        {compareButton}
      </div>
    );
  }
  return (
    <div className="photo-settings">
      <div className="photo-kind-icons" role="radiogroup" aria-label="사진 종류">
        {(["MY_HOME", "STYLE"] as BoardPhotoKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kindNow === k}
            aria-label={k === "MY_HOME" ? "우리 집 사진" : "스타일 사진"}
            title={k === "MY_HOME" ? "우리 집 사진" : "따라 하고 싶은 스타일 사진"}
            className={kindNow === k ? "on" : undefined}
            disabled={busy}
            onClick={() =>
              kindNow !== k &&
              run(async () => {
                await markBoardPhoto(board.boardId, photo.analysisId, { kind: k });
                await onChanged();
                if (k === "MY_HOME") await saveToMySpace();
              })
            }
          >
            {k === "MY_HOME" ? <HomeIcon /> : <StarIcon />}
          </button>
        ))}
      </div>
      <p className="photo-settings-text">
        <strong>{home ? "우리 집 사진" : "스타일 사진"}</strong>
        {home && saved && (
          <Link href="/me?tab=spaces" className="photo-kind-saved">
            ✓ 내 공간 · {saved.spaceLabel ?? "저장됨"}
          </Link>
        )}
        {guessing && <span className="muted small-text">공간을 알아보는 중…</span>}
      </p>
      {!home && compareButton}
      {/* 집 구경 공개는 사진 한 장 단위 */}
      <ShareSwitch
        checked={!!photo.shared}
        disabled={busy}
        onChange={(next) =>
          run(async () => {
            await markBoardPhoto(board.boardId, photo.analysisId, { shared: next });
            await onChanged();
          })
        }
      />
      {error && <p className="error small-text">{error}</p>}
      {asking && (
        <SaveSpaceAsk
          analysisId={photo.analysisId}
          preview={photo.url}
          initialKind={asking.kind}
          initialConflict={asking.conflict}
          onSaved={(space) => {
            setSaved(space);
            setAsking(null);
            showToast({ message: "내 공간에 저장했어요", imageUrl: photo.url });
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}
