# interior-web

룸메이트 웹 서비스 (Next.js 16 · React 19). 내 방 사진과 좋아하는 인테리어 사진(추구미)을 올리면 어울리는 가구를 찾아 주고, 그대로 쇼핑·결제까지 하는 서비스다.

API·추천 모델·사진 분석은 [interior-api](../interior-api) (Spring + 파이썬 워커) 가 맡고, 이 저장소는 화면만 다룬다.

## 주요 기능

| 메뉴 | 내용 |
| --- | --- |
| **쇼핑** (`/`) | 전체 상품 목록, 카테고리·브랜드·태그 페이지, 상품 상세와 리뷰, 지금 많이 담는 상품 순위. 로그인 없이도 본다 |
| **집 구경** (`/homes`) | 공개 추구미 보드에 올라온 사진(핀) 피드, 핀 상세에서 비슷한 상품 찾기, 회원 팔로우, 큐레이터가 꾸민 방 |
| **내 집 꾸미기** (`/start`) | 내 방 사진 + 추구미 사진 올리기 → 분석(비동기) → 사진 속 가구마다 닮은 상품, 내 방에 어울리는 순으로 보기 |
| **보드** (`/boards`) | 우리 집(HOME): 마음에 든 상품 모음 / 추구미(INSPIRATION): 상품 + 인테리어 사진. 기본 비공개 |
| **장바구니·결제** (`/cart`) | 토스페이먼츠 주문서형 결제 (테스트 키), 주문 → 상품 준비중 → 배송중 → 배송 완료, 배송 조회(시연용) |
| **마이페이지** (`/me`) | 내 공간, 구매 기록, 내 리뷰, 북마크, 계정 설정(로그인 방법 연결·옮기기) |
| **쇼핑 도우미** | 화면 구석의 대화 창. 상황을 물어보고 상품을 골라 준다 (대화는 localStorage) |
| **추천 체험** (`/reviewers`) | 모델을 학습시킨 익명 아마존 리뷰어 한 명을 골라 모델(SPiKE) 추천 보기 |

## 실행

```bash
cp .env.example .env.local   # 값 채우기 (구글 웹 클라이언트 ID 등)
npm install
npm run dev                  # http://localhost:3000
```

Spring 서버는 `devlogin` 프로필로 8080 에서 켜 둔다. `/api/*` 는 Next 가 서버로 넘긴다 (next.config.ts).
큐레이터·쇼핑 도우미 응답은 30초를 넘길 수 있어 프록시 시간 제한을 120초로 늘려 두었다.

| 명령 | |
| --- | --- |
| `npm run dev` | 개발 서버 (3000) |
| `npm run build` / `npm start` | 운영 빌드 / 실행 |
| `npm run typecheck` | 타입 검사 |

### 환경변수 (`.env.local`)

| 이름 | 설명 |
| --- | --- |
| `API_ORIGIN` | Spring 서버 주소 (`/api` 프록시 대상). 기본 `http://localhost:8080` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | 구글 웹 클라이언트 ID (서버 `INTERIOR_GOOGLE_CLIENT_IDS` 와 같은 값) |
| `NEXT_PUBLIC_TOSS_CLIENT_KEY` | 토스페이먼츠 클라이언트 키 (`test_ck_…`). 시크릿 키는 서버의 `TOSS_SECRET_KEY` 에만 둔다 |
| `NEXT_PUBLIC_DEV_LOGIN` | `true` 면 개발용 테스트 로그인 버튼을 보인다 (서버 `devlogin` 프로필일 때만 동작) |

## 폴더 구조

```
app/          화면 (App Router). 폴더 하나가 주소 하나, page.tsx 는 얇게 두고 화면은 같은 폴더의 컴포넌트에
components/   여러 화면이 같이 쓰는 컴포넌트 (머리글, 상품 카드, 결제 시트, 쇼핑 도우미 …)
lib/          API 호출과 상태 (api.ts 공통 호출, session.tsx 로그인 상태, shopping.ts 장바구니·북마크 저장소 …)
public/       정적 파일
```

## 로그인 구조

- 세션은 서버가 주는 `SESSION` 쿠키(HttpOnly). 화면 자바스크립트는 세션 번호를 모른다.
- 상태를 바꾸는 요청에는 `XSRF-TOKEN` 쿠키 값을 `X-XSRF-TOKEN` 헤더로 보낸다 (lib/api.ts).
- 서버 에러는 RFC 7807 모양이고, 화면은 메시지가 아니라 `code` 로 분기한다.
- 카카오: `/api/v1/auth/kakao/web/authorize-url` → 카카오 로그인 → `/auth/kakao/callback` → `POST /api/v1/auth/web/kakao`
- 구글: 구글 버튼 → ID 토큰 → `POST /api/v1/auth/web/google`
- 이메일: 가입·비밀번호 재설정은 메일로 받은 코드로 확인한다.

## 결제 흐름

1. 결제하기 → 서버가 결제 대기 주문을 만들고 주문번호·금액을 준다 (금액은 서버가 정한다)
2. 토스 결제창에서 결제 → `/cart/payment/success?paymentKey&orderId&amount` 로 돌아온다
3. 성공 화면이 서버에 승인 요청 → 서버가 금액을 주문과 맞춰 보고 시크릿 키로 토스에 최종 승인

배송 단계는 시연용으로 서버가 시간이 지나면 넘긴다 (배송 시작 2분 → 완료 5분).

## 콘솔 설정 (로컬)

- 카카오: REST API 키 > 카카오 로그인 리다이렉트 URI 에 `http://localhost:8101/auth/kakao/callback` (docker compose)과
  `http://localhost:3000/auth/kakao/callback` (npm run dev)
  (서버 `INTERIOR_KAKAO_WEB_REDIRECT_URIS` 에도 같은 값, 쉼표로)
- 구글: 웹 클라이언트 > 승인된 자바스크립트 원본에 `http://localhost:8101` (docker compose)과 `http://localhost:3000` (npm run dev)
- 토스페이먼츠: 개발자센터의 테스트 클라이언트 키를 `NEXT_PUBLIC_TOSS_CLIENT_KEY` 에
