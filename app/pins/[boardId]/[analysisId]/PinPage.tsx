"use client";

import { HomeBadge, isMine } from "@/components/PinCards";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PinMasonry, SavePinButton } from "@/components/PinCards";
import { cachedPin, useSavedPin, followMember, getPin, memberHref, similarPins, unfollowMember, type Pin, type PinDetail } from "@/lib/pins";
import { useSession } from "@/lib/session";
import { PhotoDetail } from "@/app/boards/[id]/PhotoDetail";
import { TasteCompare } from "@/app/boards/[id]/TasteCompare";
import { Loading } from "@/components/Loading";

/**
 * 핀 하나: 큰 사진 + 올린 사람(팔로우) + 내 보드에 저장 + 그 보드에서 비슷한 상품 찾기,
 * 아래에는 같은 사람이 올린 다른 사진
 */
export function PinPage({ boardId, analysisId }: { boardId: string; analysisId: string }) {
  const { member } = useSession();
  const [detail, setDetail] = useState<PinDetail | null>(null);
  // 피드에서 넘어오면 이미 아는 핀으로 사진부터 바로 그린다
  const [pin, setPin] = useState<Pin | null>(() => cachedPin(boardId, analysisId));
  const [similar, setSimilar] = useState<Pin[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pickerBox, setPickerBox] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    let stopped = false;
    setDetail(null);
    setPin(cachedPin(boardId, analysisId));
    getPin(boardId, analysisId)
      .then((d) => {
        if (stopped) return;
        setDetail(d);
        setPin(d.pin);
        setFollowing(d.following);
      })
      .catch((e: unknown) => !stopped && setError(e instanceof Error ? e.message : "사진을 불러오지 못했어요"));
    return () => {
      stopped = true;
    };
  }, [boardId, analysisId, member?.interactionKey]);

  useEffect(() => {
    let stopped = false;
    setSimilar(null);
    similarPins(boardId, analysisId)
      .then((v) => !stopped && setSimilar(v))
      .catch(() => !stopped && setSimilar([]));
    return () => {
      stopped = true;
    };
  }, [boardId, analysisId]);

  async function toggleFollow() {
    if (!detail) return;
    if (!member) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }
    setBusy(true);
    try {
      if (following) await unfollowMember(detail.pin.owner.memberId);
      else await followMember(detail.pin.owner.memberId);
      setFollowing(!following);
    } finally {
      setBusy(false);
    }
  }

  if (error && !pin) return <p className="error page-lg">{error}</p>;
  if (!pin) return <Loading label="불러오는 중" className="page-lg" />;
  return <PinView pin={pin} detail={detail} similar={similar} following={following} busy={busy} onFollow={() => void toggleFollow()} pickerBox={pickerBox} setPickerBox={setPickerBox} />;
}

function PinView({
  pin,
  detail,
  similar,
  following,
  busy,
  onFollow,
  pickerBox,
  setPickerBox,
}: {
  pin: Pin;
  detail: PinDetail | null;
  similar: Pin[] | null;
  following: boolean;
  busy: boolean;
  onFollow: () => void;
  pickerBox: HTMLDivElement | null;
  setPickerBox: (el: HTMLDivElement | null) => void;
}) {
  const { member } = useSession();
  const { saveCount } = useSavedPin(pin, member?.interactionKey);
  const [captionBox, setCaptionBox] = useState<HTMLDivElement | null>(null);
  const [comparing, setComparing] = useState(false);
  const mine = detail?.mine ?? isMine(pin, member?.memberId);

  return (
    <div className="page-lg pin-page">
      {/* 핀터레스트처럼: 왼쪽 카드(저장 · 사진과 가구 + · 올린 사람) | 오른쪽 비슷한 사진. 닮은 상품은 그 아래 넓게 */}
      <div className="pin-layout">
        <article className="pin-card-detail">
          {/* 위: 안내 문구 · 오른쪽 저장 (내 사진이면 "내 사진") */}
          <div className="pin-card-top">
            <div ref={setCaptionBox} className="pin-caption-slot" />
            {/* 저장 수는 저장 버튼 옆 알약으로 (0이어도 숫자로) */}
            <div className="pin-top-actions">
              <span className="pin-save-total" title="다른 사람 보드에 저장된 수" aria-label={`${saveCount}번 저장됨`}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M4 2h8a1 1 0 0 1 1 1v11l-5-3-5 3V3a1 1 0 0 1 1-1z" fill="currentColor" />
                </svg>
                {saveCount}
              </span>
              {mine ? <span className="pin-mine static">내 사진</span> : <SavePinButton pin={pin} />}
            </div>
          </div>
          <PhotoDetail
            key={pin.analysisId}
            board={{ boardId: pin.boardId }}
            photo={{ analysisId: pin.analysisId, url: pin.imageUrl, addedAt: pin.addedAt, credit: pin.credit }}
            captionContainer={captionBox}
            pickerContainer={pickerBox}
          />
          {/* 아래: 올린 사람 · 팔로우 … 실제 집 · 저장 수 (0이어도 숫자로) */}
          <div className="pin-card-owner">
            <Link href={memberHref(pin.owner.memberId)} className="pin-owner-link">
              <span className="pin-avatar" aria-hidden="true">
                {pin.owner.nickname.slice(0, 1)}
              </span>
              <span className="pin-detail-owner-name">{pin.owner.nickname}</span>
            </Link>
            {detail && !detail.mine && (
              <button type="button" className={following ? "pin-follow sm on" : "pin-follow sm"} disabled={busy} onClick={onFollow}>
                {following ? "팔로잉" : "팔로우"}
              </button>
            )}
            <span className="pin-owner-right">
              {pin.photoKind === "MY_HOME" && <HomeBadge large />}
              {/* 이 사진과 내 공간 견주기 (로그인한 사람만, 내 사진은 빼고) */}
              {member && !mine && (
                <button type="button" className="button small outline taste-open" onClick={() => setComparing(true)}>
                  내 공간과 비교
                </button>
              )}
            </span>
            {comparing && (
              <TasteCompare boardId={pin.boardId} analysisId={pin.analysisId} photoUrl={pin.imageUrl} onClose={() => setComparing(false)} />
            )}
          </div>
        </article>

        <section className="pin-similar" aria-label="비슷한 사진">
          <h2 className="pin-side-title">비슷한 분위기의 사진</h2>
          {similar === null ? (
            <Loading label="비슷한 사진을 찾는 중이에요" className="small-text" />
          ) : similar.length ? (
            <PinMasonry pins={similar} maxColumns={3} />
          ) : (
            <p className="muted small-text">아직 비슷한 사진이 없어요.</p>
          )}
        </section>
      </div>

      <div ref={setPickerBox} className="pin-picker-slot" />

      {detail && detail.moreFromOwner.length > 0 && (
        <section className="pin-more">
          <div className="pin-section-head">
            <h2 className="section-title-lg">{pin.owner.nickname}님의 다른 사진</h2>
            <Link href={memberHref(pin.owner.memberId)} className="muted small-text">
              모두 보기 ›
            </Link>
          </div>
          <PinMasonry pins={detail.moreFromOwner} />
        </section>
      )}
    </div>
  );
}
