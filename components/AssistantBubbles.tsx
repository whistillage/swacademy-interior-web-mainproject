"use client";

import { ProductSummary } from "@/lib/shopping";
import { useState } from "react";
import { AssistantTurn, parsePickNote, PickNote } from "@/lib/assistant";
import { productHref, won } from "@/lib/room";
import { CartIconButton } from "./ShopCard";
import Link from "next/link";

const RANK_LABEL = ["1위", "2위", "3위", "4위", "5위", "6위", "7위", "8위"];

/**
 * 추천 상품 카드: 순위 · 이름 · 가격 · 한 줄 이유만 보이고, 누르면 장점 · 아쉬운 점 · 이 순위인 까닭이 펼쳐진다.
 * 펼친 곳에서 "더 도움이 필요해요"로 도우미에게 자세한 설명을 듣거나, 상품 페이지로 바로 간다
 */
export function PickCard({
  brief = false,
  product: p,
  rank,
  note,
  busy,
  onAsk,
  onLeave,
}: {
  /** 상품 하나 한눈에 보기: 처음부터 펼쳐서 장점 · 스타일 · 가격 · 어울림 · 아쉬운 점을 나눠 보여 준다 */
  brief?: boolean;
  product: ProductSummary;
  rank: number;
  note: PickNote | null;
  busy: boolean;
  onAsk: () => void;
  onLeave: () => void;
}) {
  const [open, setOpen] = useState(brief);
  return (
    <div className={["assistant-pick", open && "open", brief && "brief"].filter(Boolean).join(" ")}>
      <div className="assistant-product">
        <button type="button" className="assistant-product-image" onClick={() => setOpen(!open)} aria-expanded={open}>
          {!brief && <span className={rank === 1 ? "assistant-rank top" : "assistant-rank"}>{RANK_LABEL[rank - 1] ?? `${rank}위`}</span>}
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.imageUrl} alt={p.name} loading="lazy" />
          ) : null}
        </button>
        <button type="button" className="assistant-product-body" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="assistant-product-name">{p.name}</span>
          {!brief && note?.reason && <span className="assistant-product-note">{note.reason}</span>}
          <span className="assistant-product-meta">
            {p.priceKrw ? <strong className="assistant-product-price">{won(p.priceKrw)}</strong> : null}
          </span>
          {/* 한눈에 보기: 스타일 태그는 상품 이름·가격 바로 아래에 작게 */}
          {brief && note && note.tags.length > 0 && (
            <span className="assistant-brief-tags head">
              {note.tags.map((x) => (
                <span key={x}>#{x}</span>
              ))}
            </span>
          )}
        </button>
        <CartIconButton itemId={p.itemId} />
      </div>
      {/* 한눈에 보기 (v2): 어울림 한 줄 → 장점 2열 → 알아 둘 점 → 상품 페이지 (선·큰 동그라미 없이 가볍게) */}
      {open && brief && note && (
        <div className="assistant-brief v2">
          {note.reason && (
            <p className="brief-fit">
              <span className="brief-fit-label">어울림</span>
              {note.reason}
            </p>
          )}
          {note.pros.length > 0 && (
            <ul className="brief-pros">
              {note.pros.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          {note.con && (
            <p className="brief-con">
              <span aria-hidden="true">!</span>
              {note.con}
            </p>
          )}
          <Link href={productHref(p.itemId)} className="brief-goto" onClick={onLeave}>
            상품 페이지에서 자세히 보기 <span aria-hidden="true">›</span>
          </Link>
        </div>
      )}
      {/* 카드를 누르면 바로 두 갈래: 상세 페이지로 가거나, 도우미에게 한눈에 정리해 달라고 하거나 */}
      {open && !brief && (
        <div className="assistant-pick-actions inline">
          <button type="button" className="assistant-help" disabled={busy} onClick={onAsk}>
            더 도움이 필요해요
          </button>
          <Link href={productHref(p.itemId)} className="assistant-goto" onClick={onLeave}>
            상세 페이지로 이동
          </Link>
        </div>
      )}
    </div>
  );
}

const ASKED = /^「(.+?)」 이 상품 어때요\? \(([A-Za-z0-9_-]{4,32})\)$/;

/** 상품 카드를 눌러 물은 말이면, 앞 답에서 그 상품(카드 정보·순위·이유)을 찾아 둔다 */
export function askedProduct(turns: AssistantTurn[], index: number) {
  const m = ASKED.exec(turns[index].text);
  if (!m) return null;
  const itemId = m[2];
  for (let j = index - 1; j >= 0; j--) {
    const at = turns[j].products?.findIndex((p) => p.itemId === itemId) ?? -1;
    if (at >= 0) {
      const t = turns[j];
      return { product: t.products![at], rank: at + 1, reason: parsePickNote(t.notes?.[itemId])?.reason ?? null };
    }
  }
  return null;
}

/** 내 말풍선 안에 물어본 상품 카드를 작게 넣고, 그 옆에 "이 상품 어때요?" */
/** 말풍선 글: 도우미 답에서 "• " 로 시작하는 줄들은 목록으로 그린다 (아쉬운 점·장점 정리) */
export function BubbleText({ text, list }: { text: string; list: boolean }) {
  if (!list || !text.includes("\n• ")) return <p className="assistant-bubble">{text}</p>;
  const blocks: (string | string[])[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("• ")) {
      const last = blocks[blocks.length - 1];
      if (Array.isArray(last)) last.push(line.slice(2));
      else blocks.push([line.slice(2)]);
    } else if (line.trim()) blocks.push(line);
  }
  return (
    <div className="assistant-bubble rich">
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <ol key={i} className="bubble-points">
            {b.map((x, n) => (
              <li key={x}>
                <span className="bubble-point-no" aria-hidden="true">
                  {n + 1}
                </span>
                <span>{x}</span>
              </li>
            ))}
          </ol>
        ) : (
          // 목록 앞은 요약(굵게), 목록 뒤는 다음 물음(흐리게, 위에 선)
          <p key={i} className={i === 0 ? "bubble-lead" : blocks.slice(0, i).some(Array.isArray) ? "bubble-follow" : undefined}>
            {b}
          </p>
        ),
      )}
    </div>
  );
}

/** 추천한 상품의 상세 페이지에 왔을 때 도우미 말: 작은 상품 카드 + "보러 오셨네요!" */
export function VisitBubble({ product, reason, text }: { product: ProductSummary; reason: string | null; text: string }) {
  return (
    <div className="assistant-bubble visit">
      <Link href={productHref(product.itemId)} className="asked-card visit-card">
        <span className="asked-thumb">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt="" />
          ) : null}
        </span>
        <span className="asked-info">
          <span className="asked-name">{product.name}</span>
          {reason && <span className="asked-reason">✓ {reason}</span>}
          {product.priceKrw != null && <span className="asked-price">{won(product.priceKrw)}</span>}
        </span>
      </Link>
      <span className="visit-text">{text}</span>
    </div>
  );
}

export function AskedBubble({ asked }: { asked: NonNullable<ReturnType<typeof askedProduct>> }) {
  const { product, rank, reason } = asked;
  return (
    <div className="assistant-bubble asked">
      <span className="asked-card">
        <span className="asked-thumb">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt="" />
          ) : null}
          <span className="asked-rank">{rank}위</span>
        </span>
        <span className="asked-info">
          <span className="asked-name">{product.name}</span>
          {reason && <span className="asked-reason">✓ {reason}</span>}
          {product.priceKrw != null && <span className="asked-price">{won(product.priceKrw)}</span>}
        </span>
      </span>
      <span className="asked-text">이 상품에 대해 더 알려줘</span>
    </div>
  );
}
