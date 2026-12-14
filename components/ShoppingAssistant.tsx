"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  askAboutProduct,
  shortName,
  askAssistant,
  deleteConversation,
  listConversations,
  loadConversationId,
  loadTurns,
  openConversation,
  saveConversationId,
  saveTurns,
  activeCriteria,
  TOOL_LABEL,
  AssistantTurn,
  ConversationSummary,
  parsePickNote,
  ANALYZING_EVENT,
  ASK_EVENT,
} from "@/lib/assistant";
import { useSession } from "@/lib/session";
import { Logo } from "./Logo";
import { Loading } from "./Loading";
import { AskedBubble, BubbleText, PickCard, VisitBubble, askedProduct } from "./AssistantBubbles";
import { ANALYZING_KEY, HELP_NUDGE, NEXT_TOPICS, PAGE_SUGGESTIONS, SUGGESTIONS, VISIT_CHOICES, pageKey } from "./assistantTopics";

export function ShoppingAssistant() {
  const [open, setOpen] = useState(false);
  // 추천한 상품의 상세 페이지로 가면 도우미 버튼 위에 띄우는 말풍선 (누르면 대화가 열린다)
  const [nudge, setNudge] = useState<string | null>(null);
  // 사용법 말풍선 (홈·시작 화면): 들어오고 조금 뒤에 한 번, 이 탭에서 한 번 닫았으면 다시 띄우지 않는다
  const [help, setHelp] = useState<string | null>(null);
  const visited = useRef<string | null>(null);
  const pathname = usePathname();
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const { member } = useSession();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [history, setHistory] = useState<ConversationSummary[] | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setTurns(loadTurns());
    setConversationId(loadConversationId());
  }, []);

  // 이전 대화 목록 (로그인 회원만)
  async function openHistory() {
    setShowHistory(true);
    setHistory(null);
    try {
      setHistory(await listConversations());
    } catch {
      setHistory([]);
    }
  }

  async function resume(id: string) {
    try {
      const c = await openConversation(id);
      setTurns(c.turns);
      saveTurns(c.turns);
      setConversationId(c.conversationId);
      saveConversationId(c.conversationId);
      setShowHistory(false);
    } catch {
      setError("대화를 불러오지 못했어요");
    }
  }

  // 지우기는 목록에 그대로 머문다 (지운 대화가 지금 대화여도 새 대화 화면으로 넘기지 않는다)
  async function remove(id: string) {
    try {
      await deleteConversation(id);
    } catch {
      setError("대화를 지우지 못했어요");
      return;
    }
    setHistory((h) => h?.filter((c) => c.conversationId !== id) ?? null);
    if (id === conversationId) {
      setTurns([]);
      saveTurns([]);
      setConversationId(null);
      saveConversationId(null);
    }
  }
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy, open]);

  // 다른 화면이 "이걸 물어봐 줘"라고 하면 도우미를 열고 바로 보낸다 (send 는 매번 새로 만들어지니 최신 것을 ref 로)
  const sendRef = useRef<(text: string) => Promise<void>>(async () => undefined);
  useEffect(() => {
    const on = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      if (!text) return;
      setOpen(true);
      void sendRef.current(text);
    };
    window.addEventListener(ASK_EVENT, on);
    return () => window.removeEventListener(ASK_EVENT, on);
  }, []);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next: AssistantTurn[] = [...turns, { role: "user", text: q }];
    setTurns(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const answer = await askAssistant(next, conversationId);
      if (answer.conversationId) {
        setConversationId(answer.conversationId);
        saveConversationId(answer.conversationId);
      }
      const done: AssistantTurn[] = [...next, { role: "assistant", text: answer.text, products: answer.products, usedTools: answer.usedTools, choices: answer.choices, notes: answer.notes, criteria: answer.criteria ?? null }];
      setTurns(done);
      saveTurns(done);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 503
          ? "버섯집사가 아직 켜져 있지 않아요 (서버에 API 키가 필요해요)"
          : e instanceof Error
            ? e.message
            : "버섯집사가 답하지 못했어요",
      );
      setTurns(turns); // 보내지 못한 질문은 입력 칸으로 되돌린다
      setInput(q);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setTurns([]);
    saveTurns([]);
    setConversationId(null);
    saveConversationId(null);
    setError(null);
    setShowHistory(false);
  }

  // 사진 분석을 기다리는 동안: 버튼은 작게, "기다리는 동안 물어보세요"를 한 번 띄운다
  const [analyzing, setAnalyzing] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setAnalyzing(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(ANALYZING_EVENT, on);
    return () => window.removeEventListener(ANALYZING_EVENT, on);
  }, []);

  const compactFab = (pathname ?? "").startsWith("/start") || analyzing; // 사진으로 시작하기 · 분석 기다리는 중

  // 도우미가 보여 준 상품의 상세 페이지에 왔다 → 대화에 "보러 오셨네요!"를 남기고 궁금한 걸 고르게 한다
  useEffect(() => {
    const m = /^\/products\/([^/?#]+)/.exec(pathname ?? "");
    if (!m) {
      setNudge(null);
      return;
    }
    const id = decodeURIComponent(m[1]);
    if (visited.current === id) return;
    const from = [...turns].reverse().find((t) => t.role === "assistant" && t.products?.some((p) => p.itemId === id));
    const shown = from?.products?.find((p) => p.itemId === id);
    if (!from || !shown) return;
    visited.current = id;
    const name = shortName(parsePickNote(from.notes?.[id])?.reason, shown.name);
    // 말풍선 글에는 상품 이름을 넣지 않는다 (위에 작은 상품 카드로 보여 준다). 서버에는 상품 번호로 알려 준다
    const turn: AssistantTurn = {
      role: "assistant",
      text: "이 상품 보러 오셨네요! 더 궁금한 게 있으면 편하게 물어봐 주세요.",
      choices: VISIT_CHOICES,
      aboutItemId: id,
      about: { product: shown, reason: parsePickNote(from.notes?.[id])?.reason ?? null },
    };
    const next = [...turns, turn];
    setTurns(next);
    saveTurns(next);
    if (!open) setNudge(`「${name}」 더 궁금한 게 있으세요?`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    setHelp(null);
    const page = analyzing ? ANALYZING_KEY : pageKey(pathname);
    const text = HELP_NUDGE[page];
    if (!text) return;
    const key = `roomate.help-nudge:${page}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      return;
    }
    const timer = setTimeout(() => setHelp(text), analyzing ? 1500 : 2500);
    return () => clearTimeout(timer);
  }, [pathname, analyzing]);

  // 도우미를 열었으면 사용법 말풍선은 다시 띄우지 않는다
  useEffect(() => {
    if (open && help) closeHelp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  sendRef.current = send;

  const closeHelp = () => {
    setHelp(null);
    try {
      sessionStorage.setItem(`roomate.help-nudge:${analyzing ? ANALYZING_KEY : pageKey(pathname)}`, "1");
    } catch {
      // 저장소를 못 쓰면 이번만 닫는다
    }
  };

  return (
    <>
      {help && !nudge && !open && (
        <div className={compactFab ? "assistant-nudge compact" : "assistant-nudge"}>
          <button
            type="button"
            className="assistant-nudge-text"
            onClick={() => {
              closeHelp();
              setOpen(true);
            }}
          >
            {help}
          </button>
          <button type="button" className="assistant-nudge-close" aria-label="닫기" onClick={closeHelp}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
      {nudge && !open && (
        <div className={compactFab ? "assistant-nudge compact" : "assistant-nudge"}>
          <button
            type="button"
            className="assistant-nudge-text"
            onClick={() => {
              setNudge(null);
              setOpen(true);
            }}
          >
            {nudge}
          </button>
          <button type="button" className="assistant-nudge-close" aria-label="닫기" onClick={() => setNudge(null)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
      <button
        type="button"
        // 사진으로 시작하기처럼 아래쪽에 다음 버튼이 있는 화면에서는 동그란 버튼으로 작게 (겹치지 않게)
        className={["assistant-fab", open && "open", compactFab && "compact"].filter(Boolean).join(" ")}
        aria-expanded={open}
        aria-label={open ? "버섯집사 닫기" : "버섯집사 열기"}
        onClick={() => {
          setNudge(null);
          setOpen(!open);
        }}
      >
        {open ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <>
            <span className="assistant-fab-logo">
              <Logo size={27} wordmark={false} />
            </span>
            {!compactFab && <span>버섯집사</span>}
          </>
        )}
      </button>

      {open && (
        <section className="assistant-panel" role="dialog" aria-label="버섯집사">
          {/* 메시지 앱처럼: 대화 화면의 ‹ 는 대화 목록으로, 목록에서 대화를 누르면 그 대화로 */}
          <header className="assistant-head">
            {member && !showHistory && (
              <button type="button" className="assistant-back" aria-label="이전 대화 목록" title="이전 대화" onClick={() => void openHistory()}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
            )}
            <div className="assistant-head-text">
              <strong className="assistant-head-title">
                {!showHistory && <Logo size={17} wordmark={false} />}
                {showHistory ? "이전 대화" : "버섯집사"}
              </strong>
              {showHistory && <span className="muted small-text">이어서 볼 대화를 골라 주세요</span>}
            </div>
            {(showHistory || turns.length > 0) && (
              <button type="button" className="assistant-new" onClick={reset} aria-label="새 대화 시작하기" title="새 대화 시작하기">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                새 대화
              </button>
            )}
            {/* 닫기는 창 오른쪽 위에 (보통 창처럼). 열려 있는 동안 아래 둥근 버튼은 감춘다 */}
            <button type="button" className="assistant-close" aria-label="버섯집사 닫기" onClick={() => setOpen(false)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>

          {showHistory && (
            <div className="assistant-history">
              {error && <p className="error small-text">{error}</p>}
              {!history && <Loading label="불러오는 중" className="small-text" />}
              {history && history.length === 0 && <p className="muted small-text">아직 저장된 대화가 없어요.</p>}
              {history?.map((c) => {
                const d = new Date(c.updatedAt);
                return (
                  <div key={c.conversationId} className={c.conversationId === conversationId ? "assistant-history-row on" : "assistant-history-row"}>
                    <button type="button" className="assistant-history-open" onClick={() => void resume(c.conversationId)}>
                      <span className="assistant-history-title">{c.title}</span>
                      <span className="muted small-text">{`${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`}</span>
                    </button>
                    <button
                      type="button"
                      className="assistant-history-delete"
                      aria-label="대화 지우기"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void remove(c.conversationId);
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="assistant-list" ref={list} hidden={showHistory}>
            {turns.length === 0 && (
              <div className="assistant-hello">
                <p>
                  안녕하세요! 룸메이트의 버섯집사예요.
                  <br />
                  스타일·색·가격·어울리는 가구를 말해 주시면 직접 찾아서 골라 드릴게요.
                </p>
                <div className="assistant-suggest">
                  {[...(PAGE_SUGGESTIONS[pageKey(pathname)] ?? []), ...SUGGESTIONS].slice(0, 5).map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={`assistant-turn ${t.role}`}>
                {t.role === "assistant" && !!t.usedTools?.some((x) => TOOL_LABEL[x] !== "") && (
                  <span className="assistant-tools">
                    {t.usedTools.map((x) => TOOL_LABEL[x] ?? x).filter(Boolean).join(" · ")} 확인
                  </span>
                )}
                {/* 상품을 눌러 물은 말의 끝 (상품ID) 는 서버용이라 화면에서는 감춘다 */}
                {t.role === "user" && askedProduct(turns, i) ? (
                  <AskedBubble asked={askedProduct(turns, i)!} />
                ) : t.role === "assistant" && t.about ? (
                  <VisitBubble product={t.about.product} reason={t.about.reason} text={t.text} />
                ) : (
                  <BubbleText text={t.role === "user" ? t.text.replace(/\s\([A-Za-z0-9_-]{4,32}\)$/, "") : t.text} list={t.role === "assistant"} />
                )}
                {!!t.products?.length && (
                  <div className="assistant-products">
                    {t.products!.length > 1 && (
                      <p className="assistant-rank-caption">
                        <b>제가 추천하는 순위예요</b>
                        <span>카드를 누르면 장점을 정리해 드리거나 상세 페이지로 안내해요</span>
                      </p>
                    )}
                    {t.products.map((p, pi) => (
                      <PickCard
                        key={p.itemId}
                        brief={t.products!.length === 1 && !!parsePickNote(t.notes?.[p.itemId])?.pros.length}
                        product={p}
                        rank={pi + 1}
                        note={parsePickNote(t.notes?.[p.itemId])}
                        busy={busy}
                        onAsk={() => void send(askAboutProduct(shortName(parsePickNote(t.notes?.[p.itemId])?.reason, p.name), p.itemId))}
                        onLeave={() => setOpen(false)}
                      />
                    ))}
                  </div>
                )}
                {/* 되묻기 선택지: 마지막 답에만, 누르면 그 말로 이어서 묻는다 */}
                {t.role === "assistant" && i === turns.length - 1 && !busy && (
                  <div className="assistant-choices">
                    {(t.choices?.length ? t.choices : NEXT_TOPICS).map((c) => (
                      <button key={c} type="button" onClick={() => void send(c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div className="assistant-turn assistant">
                <p className="assistant-bubble typing">
                  <span />
                  <span />
                  <span />
                </p>
              </div>
            )}
            {error && <p className="error small-text">{error}</p>}
          </div>

          {(() => {
            // 걸려 있는 상황 기준: 입력창 위 칩으로 보여 주고 × 로 뺀다 (기준을 둘지 묻는 중이면 선택지가 대신한다)
            const active = activeCriteria(turns);
            if (!active || active.asking) return null;
            return (
              <div className="assistant-criteria">
                <span>{active.situation} 기준으로 찾는 중</span>
                <button
                  type="button"
                  aria-label={`${active.situation} 기준 빼기`}
                  onClick={() => {
                    // 지금까지 모든 답에서 기준을 빼고, 마지막 답에 "기준 해제"를 남긴다 (모델이 앞 대화의 상황을 다시 꺼내지 않게)
                    const lastAssistant = turns.map((t) => t.role).lastIndexOf("assistant");
                    const next = turns.map((t, i) => ({ ...t, criteria: null, ...(i === lastAssistant ? { criteriaCleared: true } : {}) }));
                    setTurns(next);
                    saveTurns(next);
                  }}
                >
                  ×
                </button>
              </div>
            );
          })()}
          <form
            className="assistant-input"
            onSubmit={(e) => {
              e.preventDefault();
              // 한글 조합 중 Enter 면 마지막 글자가 아직 상태에 없다 → 입력 칸의 실제 값으로 보낸다
              const field = e.currentTarget.elements.namedItem("q") as HTMLInputElement | null;
              void send(field?.value ?? input);
            }}
          >
            <input
              name="q"
              value={input}
              maxLength={1000}
              placeholder="예: 원목 침대에 어울리는 협탁"
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
            />
            <button type="submit" className="button" disabled={busy || !input.trim()}>
              보내기
            </button>
          </form>
        </section>
      )}
    </>
  );
}
