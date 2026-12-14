"use client";

import { useState } from "react";
import { categoryName } from "@/lib/room";
import { josa } from "@/components/PhotoSpots";
import { Loading } from "@/components/Loading";

/** 사진에서 더 찾을 만한 품목 (카탈로그 이름) 과 화면 이름 */
const FIND_CANDIDATES: { category: string; label: string }[] = [
  { category: "Comforter Sets", label: "침구" },
  { category: "Throw Pillow Covers", label: "쿠션" },
  { category: "Throws", label: "블랭킷" },
  { category: "Area Rugs", label: "러그" },
  { category: "Curtains", label: "커튼·블라인드" },
  { category: "Wall Art", label: "벽 그림·포스터" },
  { category: "Wall Mirrors", label: "거울" },
  { category: "Picture Frames", label: "액자" },
  { category: "Wall Clocks", label: "벽시계" },
  { category: "Vases", label: "화병" },
  { category: "Nightstands", label: "협탁" },
  { category: "Dressers", label: "서랍장" },
  { category: "Bookcases", label: "책장" },
];

/** 아직 카탈로그에 상품이 없는 품목: 찾아도 보여 줄 상품이 없어서 바로 알린다 */
const NOT_IN_CATALOG: [RegExp, string][] = [
  [/조명|전등|펜던트|램프|스탠드|무드등/, "조명"],
  [/소파|쇼파/, "소파"],
  [/거실\s*테이블|커피\s*테이블|좌식/, "거실 테이블"],
  [/TV|티비|거실장/i, "TV장"],
];

/** 입력한 말 → 품목 (짧은 별칭도 받는다) */
const FIND_ALIASES: [RegExp, string][] = [
  [/침구|이불|이불커버|베딩|duvet/i, "Comforter Sets"],
  [/쿠션|베개커버/, "Throw Pillow Covers"],
  [/블랭킷|담요|스로우/, "Throws"],
  [/러그|카펫|매트/, "Area Rugs"],
  [/커튼|블라인드|버티컬/, "Curtains"],
  [/액자|사진\s*틀/, "Picture Frames"],
  [/그림|포스터|아트/, "Wall Art"],
  [/시계/, "Wall Clocks"],
  [/화병|꽃병/, "Vases"],
  [/협탁|사이드\s*테이블/, "Nightstands"],
  [/책장|선반|수납장/, "Bookcases"],
  [/침대|프레임/, "Beds"],
  [/의자|체어/, "Chairs"],
  [/책상|데스크/, "Desks"],
  [/서랍/, "Dressers"],
  [/거울/, "Wall Mirrors"],
  [/식탁|테이블/, "Tables"],
];

/**
 * 사진 창 오른쪽: "사진 속 제품 찾기".
 *  ① 사진에서 찾은 것 (+ 와 같은 것, 누르면 그 가구의 닮은 상품)
 *  ② 다른 것도 찾아볼까요? (직접 입력 또는 추천 칩 → 워커가 사진에서 찾아 + 를 새로 찍는다)
 */
export function FindMorePanel({
  spotted,
  active,
  onPick,
  finding,
  onFind,
}: {
  spotted: { index: number; label: string; category: string }[];
  active: number | null;
  onPick: (index: number) => void;
  finding: { category: string; missed: boolean } | null;
  onFind: (category: string) => void;
}) {
  const [text, setText] = useState("");
  const [unknown, setUnknown] = useState(false);
  const [notSold, setNotSold] = useState<string | null>(null);
  const have = new Set(spotted.map((s) => s.category));
  const chips = FIND_CANDIDATES.filter((c) => !have.has(c.category)).slice(0, 9);
  const label = (category: string) => FIND_CANDIDATES.find((c) => c.category === category)?.label ?? categoryName(category);
  const busy = !!finding && !finding.missed;

  function submit() {
    const q = text.trim();
    if (!q) return;
    const missing = NOT_IN_CATALOG.find(([re]) => re.test(q));
    if (missing) {
      setUnknown(false);
      setNotSold(missing[1]);
      return;
    }
    setNotSold(null);
    const hit = FIND_ALIASES.find(([re]) => re.test(q));
    if (!hit) {
      setUnknown(true);
      return;
    }
    find(hit[1]);
  }

  // 새로 찾기 시작하면 앞의 안내(못 찾음·팔지 않음·모르는 말)와 입력을 지운다 (안내는 마지막 것 하나만)
  function find(category: string) {
    setUnknown(false);
    setNotSold(null);
    setText("");
    onFind(category);
  }

  return (
    <section className="photo-side">
      <header className="photo-side-head">
        <p className="photo-side-eyebrow">사진 속 제품 찾기</p>
        <h3>어떤 걸 찾아 드릴까요?</h3>
      </header>

      {spotted.length > 0 && (
        <div className="photo-side-block">
          <p className="photo-side-label">사진에서 찾은 것</p>
          <div className="photo-side-chips">
            {spotted.map((s) => (
              <button key={s.index} type="button" className={active === s.index ? "side-spot on" : "side-spot"} onClick={() => {
                setNotSold(null);
                setUnknown(false);
                onPick(s.index);
              }}>
                <span className="side-spot-dot" aria-hidden="true">+</span>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="photo-side-block">
        <p className="photo-side-label">다른 것도 찾아볼까요?</p>
        <form
          className="photo-side-search"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="노란 침구, 쿠션, 블라인드…" disabled={busy} aria-label="사진에서 찾을 것" />
          <button type="submit" disabled={busy || !text.trim()}>
            찾기
          </button>
        </form>
        {chips.length > 0 && (
          <div className="photo-side-chips">
            {chips.map((c) => (
              <button key={c.category} type="button" disabled={busy} className={finding?.category === c.category && busy ? "suggest on" : "suggest"} onClick={() => find(c.category)}>
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {busy && <Loading className="small-text photo-side-status" label={`사진에서 ${label(finding!.category)}${josa(label(finding!.category), "을", "를")} 찾는 중이에요`} />}
      {finding?.missed && !notSold && !unknown && (
        <p className="photo-side-status miss">
          사진에서 {label(finding.category)}{josa(label(finding.category), "을", "를")} 찾지 못했어요. 다른 걸 골라 보세요.
        </p>
      )}
      {unknown && <p className="photo-side-status miss">어떤 제품인지 모르겠어요. 아래 칩에서 골라 주세요.</p>}
      {notSold && (
        <p className="photo-side-status miss">
          {notSold}{josa(notSold, "은", "는")} 아직 룸메이트에서 팔지 않는 품목이라 닮은 상품을 보여 드릴 수 없어요.
        </p>
      )}
    </section>
  );
}
