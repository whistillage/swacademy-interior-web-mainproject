"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

/** 구글 Identity Services 중 쓰는 부분만 */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
      renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
      /** 다음 방문 때 구글 계정을 자동으로 고르지 않게 (로그아웃) */
      disableAutoSelect(): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

/**
 * 구글이 그려 주는 로그인 버튼. 누르면 구글 창에서 계정을 고르고, ID 토큰(credential)을 onCredential 로 넘긴다.
 * 콘솔의 "승인된 자바스크립트 원본"에 이 사이트 주소(http://localhost:8101, :3000 등)가 있어야 한다.
 */
export function GoogleButton({
  onCredential,
  text = "continue_with",
  width = 320,
}: {
  onCredential: (idToken: string) => void;
  /** 버튼 너비(px). 구글 버튼은 200~400 */
  width?: number;
  /** 버튼 문구: continue_with(로그인), signin(연결) 등 */
  text?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  const [loaded, setLoaded] = useState(false);

  callback.current = onCredential;

  useEffect(() => {
    if (window.google) setLoaded(true); // 다른 페이지에서 이미 불러온 경우
  }, []);

  useEffect(() => {
    if (!loaded || !clientId || !box.current || !window.google) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => callback.current(response.credential),
    });
    window.google.accounts.id.renderButton(box.current, {
      theme: "outline",
      size: "large",
      shape: "pill",
      text,
      width,
      locale: "ko",
    });
  }, [loaded, text, width]);

  if (!clientId) {
    return (
      <button className="button outline wide" disabled>
        Google로 시작하기 (클라이언트 ID 설정 필요)
      </button>
    );
  }
  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={() => setLoaded(true)} />
      <div ref={box} className="google-box" />
    </>
  );
}
