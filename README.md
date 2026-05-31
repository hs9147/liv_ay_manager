# Liv-ay 관리자 콘솔 (liv_ay_manager)

React + Firebase 기반 관리자 웹 애플리케이션입니다.  
백엔드 API를 거치지 않고 Firebase에 직접 접근합니다.

---

## 요구 사항

| 도구 | 버전 |
|------|------|
| Node.js | 18 이상 |
| npm | 9 이상 |

---

## 설치 및 실행

### 1. 저장소 클론

```bash
git clone https://github.com/hs9147/liv_ay_manager.git
cd liv_ay_manager
git checkout claude/admin-website-development-CP44n
```

### 2. 의존성 설치

```bash
npm install
```

### 3. 개발 서버 실행

```bash
npm run dev
```

브라우저에서 `http://localhost:5173` 접속

### 4. 프로덕션 빌드

```bash
npm run build
```

빌드 결과물은 `dist/` 폴더에 생성됩니다.

### 5. 빌드 결과 미리보기

```bash
npm run preview
```

---

## Firebase 설정

`src/firebase.ts`에 Firebase 웹 SDK 설정이 포함되어 있습니다.  
연결된 프로젝트: **liv-ay** (`liv-ay.firebaseapp.com`)

```
Project ID:   liv-ay
Auth Domain:  liv-ay.firebaseapp.com
Storage:      liv-ay.firebasestorage.app
```

> Firebase 설정 변경이 필요한 경우 `src/firebase.ts`의 `firebaseConfig` 값을 수정하세요.

---

## 관리자 계정 설정 (필수)

이 앱은 Firebase Authentication의 **이메일/비밀번호** 로그인을 사용합니다.

### Step 1 — Firebase 관리자 계정 생성

Firebase 콘솔 → Authentication → Users → 사용자 추가  
이메일/비밀번호로 관리자 계정을 생성합니다.

### Step 2 — Custom Claim 설정 (`admin: true`)

Firebase Admin SDK 또는 Cloud Functions에서 아래 코드를 **한 번** 실행합니다.

```javascript
// Node.js (Firebase Admin SDK)
const admin = require('firebase-admin');
admin.initializeApp();

await admin.auth().setCustomUserClaims('<UID>', { admin: true });
console.log('Admin claim set');
```

또는 Firebase CLI를 통해 실행:

```bash
firebase functions:shell
```

```javascript
admin.auth().setCustomUserClaims('YOUR_ADMIN_UID', { admin: true })
```

### Step 3 — Firestore 보안 규칙 업데이트

`firestore.rules` (liv_ay_backend 저장소)에 아래 규칙을 추가합니다.

```js
// 헬퍼 함수 추가
function isAdmin() {
  return request.auth != null && request.auth.token.admin == true;
}

// 각 컬렉션에 관리자 예외 추가
match /shopItems/{doc} {
  allow read, write: if isAdmin();
}

match /transactions/{doc} {
  allow read: if isAdmin();
  allow write: if false;
}

match /cashouts/{doc} {
  allow read: if isAdmin();
  allow write: if false;
}

match /revenue/{doc=**} {
  allow read: if isAdmin();
  allow write: if false;
}

match /purchases/{doc} {
  allow read: if isAdmin();
  allow write: if false;
}
```

규칙 배포:

```bash
# liv_ay_backend 디렉토리에서
firebase deploy --only firestore:rules
```

### Step 4 — Firebase Storage 규칙 (미리보기 파일 업로드용)

상품 미리보기 파일을 Storage에 업로드하려면 `storage.rules`에 관리자 쓰기 권한을 추가합니다.

```js
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /shop_previews/{allPaths=**} {
      allow read: if true;          // 앱에서 미리보기 URL 접근
      allow write: if request.auth.token.admin == true;
    }
  }
}
```

---

## 화면 구성

```
/                          → /products/ui_set 리다이렉트
/login                     로그인
/products/ui_set           UI 세트 관리
/products/sfx_set          효과음 세트 관리
/products/bgm_set          배경음악 세트 관리
/products/character_bgm_set  캐릭터 배경음악 세트 관리
/products/voice_concept    음성 컨셉 관리
/history/cash-payments     현금결제 내역
/history/product-purchases 상품구매 내역
/history/creator-settlements 크리에이터 정산 내역
```

---

## 상품 관리 기능

| 기능 | 설명 |
|------|------|
| 목록 조회 | Firestore `shopItems` 컬렉션에서 카테고리별 필터 조회 |
| 상품 등록 | 이름, 설명, 보석 가격, 미리보기 파일, 카탈로그 ID 목록 입력 |
| 상품 수정 | 등록 정보 전체 수정 가능 |
| 상품 삭제 | 확인 후 Firestore 문서 삭제 |
| 파일 업로드 | Firebase Storage `shop_previews/{category}/` 경로에 업로드 후 URL 자동 저장 |

### Firestore `shopItems` 문서 구조

```
shopItems/{item_id}
  name:          string
  description:   string
  category:      "ui_set" | "sfx_set" | "bgm_set" | "character_bgm_set" | "voice_concept"
  gem_cost:      number   (최소 1)
  preview_url:   string?  (선택)
  catalog_items: string[] (audio_catalog item_id 목록)
  is_available:  boolean
```

---

## 이력 확인 기능

| 화면 | 컬렉션 | 필터 |
|------|--------|------|
| 현금결제 내역 | `transactions` | `type in [cash_purchase_gem, cash_purchase_coin]` |
| 상품구매 내역 | `transactions` | `type == item_purchase` |
| 크리에이터 정산 내역 | `cashouts` | 전체, `created_at` 내림차순 |

모든 이력 화면은 50건씩 페이지네이션("더 보기") 방식으로 로드합니다.

### 필요한 Firestore 복합 인덱스

현금결제 내역 조회 시 복합 인덱스가 필요합니다. Firebase 콘솔 또는 아래 CLI로 생성하세요.

```json
// firestore.indexes.json 에 추가 (liv_ay_backend)
{
  "collectionGroup": "transactions",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "type", "order": "ASCENDING" },
    { "fieldPath": "created_at", "order": "DESCENDING" }
  ]
}
```

```bash
firebase deploy --only firestore:indexes
```

---

## 프로젝트 구조

```
liv_ay_manager/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
└── src/
    ├── main.tsx             진입점
    ├── App.tsx              라우터
    ├── firebase.ts          Firebase 초기화
    ├── index.css            Tailwind CSS
    ├── types/
    │   └── index.ts         공통 타입 정의
    ├── hooks/
    │   └── useAuth.ts       인증 상태 훅
    ├── components/
    │   ├── Layout.tsx        사이드바 + 메인 레이아웃
    │   ├── Sidebar.tsx       네비게이션 사이드바
    │   └── ProtectedRoute.tsx 인증 보호 래퍼
    └── pages/
        ├── Login.tsx
        ├── products/
        │   ├── ProductList.tsx   상품 목록 + CRUD
        │   └── ProductForm.tsx   등록/수정 모달
        └── history/
            ├── CashPayments.tsx
            ├── ProductPurchases.tsx
            └── CreatorSettlements.tsx
```

---

## 기술 스택

| 라이브러리 | 용도 |
|-----------|------|
| React 18 | UI 프레임워크 |
| TypeScript | 타입 안전성 |
| Vite | 빌드 도구 |
| Firebase JS SDK v10 | Auth / Firestore / Storage |
| React Router v6 | 클라이언트 사이드 라우팅 |
| Tailwind CSS v3 | 스타일링 |
