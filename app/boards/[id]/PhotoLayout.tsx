"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
} from "react";

/** 보드 사진을 높이 제각각으로 쌓는다: 칸 수는 폭으로 정하고, 앞에서부터 칸을 돌아가며 채운다 */
export function BoardMasonry({ leading, children }: { leading: React.ReactNode; children: React.ReactNode[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(5);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setColumns(Math.max(2, Math.min(5, Math.floor((el.clientWidth + 16) / 236))));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // 맨 앞 칸(사진 올리기)에도 key 를 붙인다 (없으면 React 가 목록 key 경고를 낸다)
  const items = [...(leading ? [<Fragment key="leading">{leading}</Fragment>] : []), ...children];
  const lanes: React.ReactNode[][] = Array.from({ length: columns }, () => []);
  items.forEach((item, i) => lanes[i % columns].push(item));
  return (
    <div className="board-masonry" ref={box} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {lanes.map((lane, c) => (
        <div key={c} className="board-lane">
          {lane}
        </div>
      ))}
    </div>
  );
}

/** 사진 크게 보기 창: 바깥·Esc·× 로 닫는다 */
export function PhotoDialog({ onClose, actions, children }: { onClose: () => void; actions?: React.ReactNode; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} className="board-photo-dialog" onClose={onClose} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      {/* 오른쪽 위: [휴지통] [×] 같은 모양 동그라미 두 개 */}
      {actions && <div className="board-dialog-actions">{actions}</div>}
      <button type="button" className="board-dialog-close" aria-label="닫기" onClick={() => ref.current?.close()}>
        {/* 글자 × 는 글꼴에 따라 아래로 치우쳐서 그림으로 가운데에 */}
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {children}
    </dialog>
  );
}
