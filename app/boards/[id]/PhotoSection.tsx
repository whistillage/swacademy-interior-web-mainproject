"use client";

import { saveMySpace } from "@/lib/spaces";
import { HomeIcon } from "@/components/KindIcons";
import { useRef, useState } from "react";
import {
  addBoardPhoto,
  removeBoardPhoto,
  Board,
  BoardPhoto,
} from "@/lib/boards";
import { showToast } from "@/components/Toast";
import { Busy } from "@/components/Loading";
import { PhotoDetail } from "./PhotoDetail";
import { PhotoKindAsk, PhotoPick } from "./PhotoKindAsk";
import { PhotoKindBar } from "./PhotoKindBar";
import { BoardMasonry, PhotoDialog } from "./PhotoLayout";

/**
 * 추구미 사진들. 사진을 고르면 크게 보여 주고, 사진 속 가구마다 + 를 찍는다.
 * + 를 누르면 그 가구와 닮은 상품 목록 (누르면 상품 상세 → 어울리는 조합)
 */
export function PhotoSection({
  board,
  selected,
  onSelect,
  onChanged,
}: {
  board: Board;
  selected: string | null;
  onSelect: (analysisId: string | null) => void;
  onChanged: (nextSelected?: string | null) => Promise<void>;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photo = board.photos.find((p) => p.analysisId === selected) ?? null;
  const [side, setSide] = useState<HTMLElement | null>(null);
  const [results, setResults] = useState<HTMLElement | null>(null);

  // 고른 사진은 바로 올리지 않고 "우리 집 사진인가요, 스타일 사진인가요?"를 먼저 묻는다
  const [pending, setPending] = useState<{ file: File; preview: string } | null>(null);
  // "다른 사진으로 올리기": 새 사진을 올리고 나면 이 사진을 보드에서 뺀다
  const replacing = useRef<string | null>(null);

  function replaceWithAnother(analysisId: string) {
    replacing.current = analysisId;
    onSelect(null);
    file.current?.click();
  }

  async function upload(f: File, pick: PhotoPick) {
    setPending(null);
    setUploading(true);
    setError(null);
    try {
      const analysis = await addBoardPhoto(board.boardId, f, pick.kind, pick.shared);
      // 우리 집 사진이면 내 공간에도 (같은 공간 종류가 있으면 고른 대로 교체하거나 따로 추가)
      if (pick.kind === "MY_HOME" && pick.space !== undefined) {
        await saveMySpace({ analysisId: analysis.analysisId, space: pick.space, replaceSpaceId: pick.replaceSpaceId });
      }
      if (replacing.current) {
        await removeBoardPhoto(board.boardId, replacing.current).catch(() => undefined);
        replacing.current = null;
      }
      // 올리면 먼저 "저장했어요"로 알리고 목록에 쌓아 둔다. 제품 찾기는 원할 때 (알림 버튼이나 사진을 눌러서)
      await onChanged(null);
      showToast({
        message: "사진을 보드에 저장했어요",
        imageUrl: URL.createObjectURL(f),
        action: { label: "사진 속 제품 찾기", run: () => onSelect(analysis.analysisId) },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "사진을 올리지 못했어요");
    } finally {
      setUploading(false);
      if (file.current) file.current.value = "";
    }
  }

  async function remove(p: BoardPhoto) {
    setError(null);
    try {
      await removeBoardPhoto(board.boardId, p.analysisId);
      await onChanged(null);
      showToast({ message: "보드에서 삭제했어요", imageUrl: p.url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "사진을 빼지 못했어요");
    }
  }

  return (
    <section className="board-photos">
      <div className="board-photos-head">
        <h2 className="section-title">
          모은 사진 {board.photos.length > 0 && <span className="muted">{board.photos.length}</span>}
        </h2>
        {board.editable && (
          <>
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPending({ file: f, preview: URL.createObjectURL(f) });
              }}
            />
            {/* 사진이 있으면 올리기 버튼은 왼쪽 사진 줄 맨 위 칸으로 (제목 줄 오른쪽 끝에 동떨어져 있지 않게) */}
          </>
        )}
      </div>
      {error && <p className="alert">{error}</p>}
      {pending && (
        <PhotoKindAsk
          file={pending.file}
          preview={pending.preview}
          onPick={(pick) => void upload(pending.file, pick)}
          onCancel={() => {
            setPending(null);
            replacing.current = null;
            if (file.current) file.current.value = "";
          }}
        />
      )}

      {board.photos.length === 0 ? (
        board.editable ? (
          <button type="button" className="board-upload-empty" disabled={uploading} onClick={() => file.current?.click()}>
            <span className="board-upload-plus" aria-hidden="true">
              +
            </span>
            <strong>{uploading ? <Busy label="올리는 중" /> : "좋아하는 인테리어 사진을 올려 보세요"}</strong>
            <span className="muted">내 취향에 맞는 사진을 모아 두면, 사진 속 가구와 닮은 상품을 찾아 드려요. 사진의 위치 정보는 지우고 저장해요.</span>
          </button>
        ) : (
          <p className="muted">올린 사진이 없어요.</p>
        )
      ) : (
        // 핀터레스트 보드처럼 사진을 높이 제각각 흘려 쌓고, 누르면 큰 창에서 + 로 닮은 상품을 찾는다
        <>
          <BoardMasonry
            leading={
              board.editable ? (
                <button type="button" className="board-tile-add" disabled={uploading} onClick={() => file.current?.click()}>
                  <span aria-hidden="true">+</span>
                  {uploading ? <Busy label="올리는 중" /> : "사진 올리기"}
                </button>
              ) : null
            }
          >
            {board.photos.map((p) => (
              <button key={p.analysisId} type="button" className="board-tile" onClick={() => onSelect(p.analysisId)} aria-label="사진 속 제품 찾기">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                {p.photoKind === "MY_HOME" && (
                  <span className="board-tile-kind" title="우리 집 사진" aria-label="우리 집 사진">
                    <HomeIcon size={14} />
                  </span>
                )}
                {/* 오른쪽 위 "삭제" 알약 (마우스를 올리면). 내가 올린 사진이든 저장해 온 사진이든 같은 모양·같은 동작 */}
                {board.editable && (
                  <span
                    role="button"
                    tabIndex={0}
                    className="board-tile-pill"
                    title="보드에서 삭제"
                    onClick={(e) => {
                      e.stopPropagation();
                      void remove(p);
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      e.stopPropagation();
                      void remove(p);
                    }}
                  >
                    삭제
                  </span>
                )}
                {/* 오른쪽 아래 돋보기: 평소엔 작은 동그라미, 마우스를 올리면 "사진 속 제품 찾기"로 펼쳐진다 (핀터레스트 렌즈처럼) */}
                <span className="board-tile-lens" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="6.5" />
                    <path d="M16 16l4.5 4.5" />
                  </svg>
                  <span>사진 속 제품 찾기</span>
                </span>
              </button>
            ))}
          </BoardMasonry>
          {photo && (
            <PhotoDialog
              onClose={() => onSelect(null)}
            >
              <div className="board-dialog-body">
                <PhotoDetail
                  key={photo.analysisId}
                  board={board}
                  photo={photo}
                  onReplace={board.editable && !photo.saved && !photo.credit ? () => replaceWithAnother(photo.analysisId) : undefined}
                  pickerContainer={side}
                  resultsContainer={results}
                />
                {/* 오른쪽: 맨 위에 이 사진 설정(종류·내 공간·집 구경·빼기), 그 아래 사진 속 + 를 누르면 닮은 상품 */}
                <aside className="board-side" aria-label="닮은 상품">
                  {board.editable && (
                    <PhotoKindBar
                      board={board}
                      photo={photo}
                      own={!photo.saved && !photo.credit}
                      onChanged={() => onChanged(photo.analysisId)}
                    />
                  )}
                  <div ref={setSide} className="board-side-picks" />
                </aside>
              </div>
              {/* 닮은 상품은 창 아래 전체 폭에 (좁은 오른쪽 칸에 넣으면 상품이 작게 보인다) */}
              <div ref={setResults} className="board-dialog-results" />
            </PhotoDialog>
          )}
        </>
      )}
    </section>
  );
}
