"use client";

import { PhotoKindCounts } from "@/components/KindIcons";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  deleteBoard,
  getBoard,
  renameBoard,
  unpinProduct,
  Board,
} from "@/lib/boards";
import { categoryName, productHref } from "@/lib/room";
import { Loading } from "@/components/Loading";
import Link from "next/link";
import { PhotoSection } from "./PhotoSection";

/**
 * 보드 하나 (나만 보는 아카이브: 주인만 본다. 집 구경 공개는 사진마다 정한다).
 * 주인이면 이름을 바꾸고, 상품을 빼고, (추구미 보드면) 사진을 올리고 뺄 수 있다
 */
export function BoardView({ boardId }: { boardId: string }) {
  const router = useRouter();
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // ⋯ 메뉴: 바깥을 누르거나 Esc 면 닫는다
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function reload() {
    const next = await getBoard(boardId);
    setBoard(next);
    return next;
  }

  useEffect(() => {
    let stopped = false;
    getBoard(boardId)
      .then((b) => {
        if (stopped) return;
        setBoard(b);
        // 집 구경 사진에서 넘어오면(?photo=) 그 사진 창을 바로 연다. 아니면 목록만 보여 준다
        const wanted = new URLSearchParams(window.location.search).get("photo");
        const first = b.photos.find((p) => p.analysisId === wanted);
        if (first) setSelected(first.analysisId);
      })
      .catch((e: unknown) => {
        if (stopped) return;
        setError(e instanceof ApiError && e.status === 404 ? "보드를 찾을 수 없어요" : "보드를 불러오지 못했어요");
      });
    return () => {
      stopped = true;
    };
  }, [boardId]);

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await work();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "처리하지 못했어요");
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <section className="panel narrow center">
        <p className="error">{error}</p>
        <Link href="/boards" className="button">
          내 보드로
        </Link>
      </section>
    );
  }
  if (!board) return <Loading label="불러오는 중" />;


  return (
    <div className="board-page">
      {board.editable && (
        <Link href="/boards" className="back-link">
          <span aria-hidden="true">←</span> 내 보드
        </Link>
      )}

      <section className="board-top v2">
        <div className="board-top-text">
          <p className="eyebrow">내 취향 보드</p>
          {editingTitle ? (
            <div className="input-row">
              <input
                value={title}
                maxLength={40}
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void saveTitle()}
              />
              <button type="button" className="button small" disabled={busy} onClick={() => void saveTitle()}>
                저장
              </button>
              <button type="button" className="button small ghost" onClick={() => setEditingTitle(false)}>
                취소
              </button>
            </div>
          ) : (
            // 제목 옆에 사진 수 (집·별 아이콘). 보드는 나만 보는 아카이브라 저장 수는 보이지 않는다
            <div className="board-title-row">
              <h1 className="display-sm board-title">{board.title}</h1>
              <PhotoKindCounts total={board.photos.length} home={board.photos.filter((p) => p.photoKind === "MY_HOME").length} />
            </div>
          )}
          {board.owner && !board.editable && (
            <div className="board-meta">
              <span>{board.owner.nickname}님의 보드</span>
            </div>
          )}
        </div>
        {/* 오른쪽: ⋯ 메뉴 (보드는 나만 보는 아카이브라 공개 여부는 없다. 집 구경 공개는 사진마다) */}
        {board.editable && !editingTitle && (
          <div className="board-actions">
            {/* 이름 바꾸기·삭제는 자주 쓰지 않으니 ⋯ 메뉴 안에 */}
            <div className="board-more" ref={menuRef}>
              <button
                type="button"
                className="board-more-button"
                aria-label="보드 설정"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.8" />
                  <circle cx="12" cy="12" r="1.8" />
                  <circle cx="19" cy="12" r="1.8" />
                </svg>
              </button>
              {menuOpen && (
                <div className="board-more-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setTitle(board.title);
                      setEditingTitle(true);
                    }}
                  >
                    이름 바꾸기
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="danger"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDelete(true);
                    }}
                  >
                    보드 삭제
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {confirmDelete && (
        <div className="confirm-box">
          <p>
            <strong>{board.title}</strong> 보드를 지울까요?
          </p>
          <p className="muted small-text">
            올린 사진 {board.photos.length}장(사진 파일과 분석까지){board.items.length > 0 ? `과 예전에 담은 상품 ${board.items.length}개` : ""}이 함께 지워지고 되돌릴 수
            없어요.
          </p>
          <div className="confirm-actions">
            <button type="button" className="button small ghost" onClick={() => setConfirmDelete(false)}>
              취소
            </button>
            <button
              type="button"
              className="button small"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await deleteBoard(board.boardId);
                  router.replace("/boards");
                })
              }
            >
              지우기
            </button>
          </div>
        </div>
      )}
      {message && <p className="alert">{message}</p>}

      {(
        <PhotoSection
          board={board}
          selected={selected}
          onSelect={setSelected}
          onChanged={async (nextSelected) => {
            const next = await reload();
            // 사진을 올리거나 뺀 뒤에는 창을 닫아 둔다 (올린 사진의 제품 찾기는 알림 버튼이나 사진을 눌러서)
            setSelected(nextSelected && next.photos.some((p) => p.analysisId === nextSelected) ? nextSelected : null);
          }}
        />
      )}

      {board.items.length > 0 && (
      <section className="board-items">
        <h2 className="section-title">
          예전에 담은 상품 <span className="muted">{board.items.length}</span>
        </h2>
        <p className="muted small-text">이제 마음에 든 상품은 북마크·장바구니에 담아요. 보드는 좋아하는 인테리어 사진을 모으는 곳이에요.</p>
        {board.items.length > 0 && (
          <div className="cards">
            {board.items.map((item) => (
              <article key={item.itemId} className="card">
                <Link href={productHref(item.itemId)} className="card-image">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.imageUrl} alt={item.name} loading="lazy" />
                  ) : (
                    <span className="muted small-text">사진 없음</span>
                  )}
                </Link>
                <div className="card-body">
                  <p className="eyebrow">{categoryName(item.category)}</p>
                  <h3 className="card-name" title={item.name}>
                    <Link href={productHref(item.itemId)}>{item.name}</Link>
                  </h3>
                  {board.editable && (
                    <div className="card-actions">
                      <button
                        type="button"
                        className="link-plain small-text"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await unpinProduct(board.boardId, item.itemId);
                            setBoard({ ...board, items: board.items.filter((i) => i.itemId !== item.itemId) });
                          })
                        }
                      >
                        보드에서 빼기
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      )}
    </div>
  );

  async function saveTitle() {
    const value = title.trim();
    if (!value) {
      setMessage("보드 이름을 적어 주세요");
      return;
    }
    await act(async () => {
      setBoard(await renameBoard(board!.boardId, value));
      setEditingTitle(false);
    });
  }
}
