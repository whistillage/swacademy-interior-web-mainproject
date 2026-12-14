"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FIND_IN_ROOM_EVENT,
  FindInRoom,
  findInBoardPhoto,
  similarToBoardPiece,
  Board,
  BoardPhoto,
} from "@/lib/boards";
import {
  categoryName,
  getAnalysis,
  Item,
  RoomAnalysis,
} from "@/lib/room";
import { josa, PhotoSpots, validBox } from "@/components/PhotoSpots";
import { ShopCard, ShopGrid } from "@/components/ShopCard";
import { Loading, Busy } from "@/components/Loading";
import { FindMorePanel } from "./FindMorePanel";

const POLL_MS = 2000;

/** 사진 하나: 분석이 끝날 때까지 기다렸다가 가구마다 + 를 찍고, 고른 가구와 닮은 상품을 보여 준다 */
export function PhotoDetail({
  board,
  photo,
  onReplace,
  captionContainer,
  resultsContainer,
  pickerContainer,
}: {
  board: Pick<Board, "boardId">;
  photo: BoardPhoto;
  /** 내 보드: 사진 속 제품을 못 찾았을 때 "다른 사진으로 올리기" */
  onReplace?: () => void;
  /** 안내 문구("+ 를 누르면…")를 사진 아래가 아닌 다른 자리에 그리고 싶을 때 */
  captionContainer?: HTMLElement | null;
  /** 닮은 상품 목록만 따로 넓은 자리(창 아래 전체 폭)에 그리고 싶을 때 */
  resultsContainer?: HTMLElement | null;
  /** 닮은 상품 목록을 사진 밑이 아닌 다른 자리(넓은 곳)에 그리고 싶을 때 */
  pickerContainer?: HTMLElement | null;
}) {
  const [analysis, setAnalysis] = useState<RoomAnalysis | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [itemsError, setItemsError] = useState(false);

  // 방금 올린 사진은 분석 중이라 끝날 때까지 묻는다
  useEffect(() => {
    let stopped = false;
    async function poll() {
      try {
        const current = await getAnalysis(photo.analysisId);
        if (stopped) return;
        setAnalysis(current);
        if (current.status !== "DONE" && current.status !== "FAILED") setTimeout(poll, POLL_MS);
      } catch {
        if (!stopped) setAnalysis(null);
      }
    }
    void poll();
    return () => {
      stopped = true;
    };
  }, [photo.analysisId]);

  const furniture = analysis?.profile?.furniture ?? [];
  const spotted = furniture.map((f, index) => ({ f, index })).filter(({ f }) => validBox(f.box));

  // 처음엔 아무 가구도 고르지 않는다 (+ 를 눌러야 닮은 상품이 뜬다)

  // 비교 팝업의 [찾아보기]로 왔으면 "내 공간에 맞춘" 모드: 닮은 상품 중 내 공간 가구와 어울리는 것을 앞세운다
  const [room, setRoom] = useState<{ roomAnalysisId: string; spaceName: string; roomFor: string | null } | null>(null);

  useEffect(() => {
    if (active === null) return;
    let stopped = false;
    setItems(null);
    setItemsError(false);
    similarToBoardPiece(board.boardId, photo.analysisId, active, 12, room ? { inRoom: room.roomAnalysisId, roomFor: room.roomFor } : undefined)
      .then((r) => !stopped && setItems(r.items))
      .catch(() => !stopped && setItemsError(true));
    return () => {
      stopped = true;
    };
  }, [board.boardId, photo.analysisId, active, room]);

  const status = analysis?.status;
  // 사진 속 가구를 못 찾았으면 (내 보드에서) 다른 사진으로 올리기를 권한다
  const notFound = status === "FAILED" || (status === "DONE" && spotted.length === 0);
  const caption = (
    <div className="board-photo-caption">
      <span className="muted small-text">
        {status === "FAILED" || (status === "DONE" && spotted.length === 0)
          ? "사진 속 제품을 못 찾겠어요"
          : status !== "DONE"
            ? <Busy label="사진 속 가구를 읽는 중이에요" />
            : "+ 를 누르면 그 가구와 닮은 상품을 찾아요"}
      </span>
      {notFound && onReplace && (
        <button type="button" className="link-plain small-text" onClick={onReplace}>
          다른 사진으로 올리기
        </button>
      )}
    </div>
  );
  const activeName = active !== null && furniture[active] ? categoryName(furniture[active].category) : null;

  // ── 사진에서 또 찾기 (+ 로 안 찍힌 품목) ──
  const [finding, setFinding] = useState<{ category: string; missed: boolean } | null>(null);
  async function findMore(category: string) {
    setFinding({ category, missed: false });
    try {
      const { index } = await findInBoardPhoto(board.boardId, photo.analysisId, category);
      if (index !== null) {
        setFinding(null);
        setActive(index);
        return;
      }
      // 워커가 찾는 동안 분석을 다시 읽는다. 그 품목이 생기면 바로 그 + 를 고른다 (30초가 지나면 못 찾은 것으로)
      const until = Date.now() + 30_000;
      while (Date.now() < until) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        const current = await getAnalysis(photo.analysisId);
        const found = (current.profile?.furniture ?? []).findIndex((f) => f.category === category && validBox(f.box));
        if (found >= 0) {
          setAnalysis(current);
          setFinding(null);
          setActive(found);
          return;
        }
        // 워커가 못 찾았다고 알려 왔으면 기다리지 않고 바로
        if (current.missedFinds?.includes(category)) break;
      }
      setFinding({ category, missed: true });
    } catch {
      setFinding({ category, missed: true });
    }
  }
  // 비교 팝업의 [찾아보기]: 그 품목을 고르고 내 공간에 맞춘 목록을 연다 (사진에 그 품목이 아직 없으면 찾아 달라고 한 뒤)
  const furnitureRef = useRef(furniture);
  furnitureRef.current = furniture;
  const findMoreRef = useRef(findMore);
  findMoreRef.current = findMore;
  const pickerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<FindInRoom>).detail;
      if (!d || d.analysisId !== photo.analysisId) return;
      setRoom({ roomAnalysisId: d.roomAnalysisId, spaceName: d.spaceName, roomFor: d.roomFor });
      const index = furnitureRef.current.findIndex((f) => f.category === d.category);
      if (index >= 0) setActive(index);
      else void findMoreRef.current(d.category);
      setTimeout(() => pickerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    };
    window.addEventListener(FIND_IN_ROOM_EVENT, on);
    return () => window.removeEventListener(FIND_IN_ROOM_EVENT, on);
  }, [photo.analysisId]);

  const finder =
    status === "DONE" ? (
      <FindMorePanel
        spotted={spotted.map(({ f, index }) => ({ index, label: categoryName(f.category), category: f.category }))}
        active={active}
        onPick={(i) => {
          setFinding(null);
          // 고른 칩을 다시 누르면 해제 (닮은 상품 목록도 닫힌다)
          setActive((cur) => (cur === i ? null : i));
        }}
        finding={finding}
        onFind={(c) => void findMore(c)}
      />
    ) : null;

  const picker = activeName ? (
        <section className="picker list board-picker" ref={pickerRef}>
          <div className="picker-head">
            {room ? (
              <>
                <p className="picker-title">
                  {room.spaceName}에 맞춘 {activeName}
                </p>
                <p className="picker-sub muted small-text">
                  사진 속 {activeName}
                  {josa(activeName, "과", "와")} 닮으면서 내 공간 가구와 어울리는 순서예요
                  <button type="button" className="link-plain" onClick={() => setRoom(null)}>
                    닮은 상품만 보기
                  </button>
                </p>
              </>
            ) : (
              <>
                <p className="picker-title">
                  사진 속 {activeName}
                  {josa(activeName, "과", "와")} 닮은 상품
                </p>
                <p className="picker-sub muted small-text">상품을 누르면 자세히 보고, 어울리는 조합까지 볼 수 있어요</p>
              </>
            )}
          </div>
          {itemsError && <p className="error small-text">상품을 불러오지 못했어요</p>}
          {!items && !itemsError && <Loading label="찾는 중" className="small-text" />}
          {items && items.length === 0 && <p className="muted small-text">닮은 상품이 없어요</p>}
          {items && items.length > 0 && (
            <ShopGrid>
              {items.map((item) => (
                <ShopCard key={item.itemId} product={item} />
              ))}
            </ShopGrid>
          )}
        </section>
  ) : null;

  return (
    <div className="board-photo-detail">
      <div className="board-photo-main">
        <div className="flow-frame">
          <PhotoSpots
            src={photo.url}
            alt="원하는 스타일 사진"
            spots={spotted.map(({ f, index }) => ({
              key: `${f.category}-${index}`,
              box: f.box!,
              label: categoryName(f.category),
              on: active === index,
              onPick: () => setActive((cur) => (cur === index ? null : index)),
            }))}
          />
          {/* 외부 사진(Unsplash)만: 이용 규칙상 작가·출처 표기는 남기되, 사진 구석에 아주 작게 */}
          {photo.credit && (
            <span className="photo-credit-badge">
              <a href={photo.credit.authorUrl} target="_blank" rel="noopener noreferrer">
                {photo.credit.authorName}
              </a>
              {" · "}
              <a href={photo.credit.pageUrl} target="_blank" rel="noopener noreferrer">
                Unsplash
              </a>
            </span>
          )}
        </div>
        {captionContainer ? createPortal(caption, captionContainer) : caption}
      </div>

      {resultsContainer ? (
        <>
          {finder && pickerContainer && createPortal(finder, pickerContainer)}
          {picker && createPortal(picker, resultsContainer)}
        </>
      ) : (
        (finder || picker) &&
        (pickerContainer ? (
          createPortal(
            <>
              {finder}
              {picker}
            </>,
            pickerContainer,
          )
        ) : (
          picker
        ))
      )}
    </div>
  );
}
