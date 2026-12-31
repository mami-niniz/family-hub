# 🏡 우리 가족 허브 · 배포 가이드 (비개발자용, 차근차근)

이 앱은 **빌드 과정이 없는 순수 HTML/CSS/JS**예요.
더블클릭하면 바로 열리고, GitHub + Cloudflare Pages(무료)에 올리면 폰·아이패드·PC에서 가족 모두가 함께 쓸 수 있어요.

> **✅ 지금 바로 쓰는 주소 (GitHub Pages에 배포 완료)**
> - 라이브 주소: <https://mami-niniz.github.io/family-hub/>
> - GitHub 저장소: <https://github.com/mami-niniz/family-hub>
> - **갤럭시 폴더에 소리 파일을 따로 넣을 필요 없이**, 위 웹 주소로 열면 `럭키 안녕` / `럭키 안녕하세요` 알림음이 바로 재생돼요. (녹음한 MP3 두 개가 앱과 함께 웹 주소에 들어 있어요)
> - GitHub Pages는 HTML/CSS/JS 정적 파일만 올라가는 **공개** 주소라서 `/api/chat` 서버가 없어요. 그래서 지금은 **AI 탭이 체험(데모) 모드**로 동작하고, 가족 폰끼리 데이터도 자동으로 공유되지 않아요(각 기기의 브라우저에만 저장).
> - 실제 Gemini AI 연결·실시간 공유가 필요할 때는 **이 저장소를 그대로 Cloudflare Pages + Supabase에 연결**하면 돼요. (아래 2번·3번)

> **한눈에 보는 순서**
> 1. 내 PC에서 먼저 열어 보기 (로컬 체험 모드 — 가입 필요 없음)
> 2. (선택) Supabase 연결 → 가족 폰끼리 실시간 공유 + 우리 집 AI
> 3. GitHub에 올리고 → **Cloudflare Pages**로 배포 (지금 쓰는 계정 그대로!) · 이미 올라가 있는 GitHub Pages는 0-A번 참고
> 4. (선택) 우리 집 AI에 Gemini 연결 + YouTube 구독자 자동 불러오기
> 5. 폰·아이패드 홈 화면에 앱 아이콘 추가

---

## 0. 이 앱에 들어 있는 것 (8개 탭)

| 탭 | 하는 일 |
|---|---|
| 💬 채팅 | 가족 대화방 + 공지 고정(📌) |
| 📅 일정 | 월간 캘린더에 가족 일정 추가·수정·삭제 (작성자 태그) |
| 🍽️ 투표 | 식당 후보(메뉴·메모·링크) + 1인 1표 + 득표수 + 마감/당첨 |
| ✅ 할 일 | 집안일·준비물 담당자 지정, 완료 체크, 🎲 오늘 담당자 랜덤 뽑기 |
| 🎮 게임 | 가족 게임 개발 보드 (아이디어 → 만들기 → 테스트 → 완료) |
| 📺 유튜브 | 채널별 구독자·수익화 1단계/2단계 진행률 게이지 (담당자 필터, 숫자 빠른 수정) |
| 📚 학습 | 학원 주간 스케줄 · 전화영어/국어 오늘 완료 체크 · 수학 진도표 |
| 🤖 AI | 우리 집 데이터를 알고 답하는 AI (텍스트 + 🎤 음성 입력 자동 전송 + 🔊 읽어주기) |

**🔔 알림 기능(2차 추가)** — ⚙️ 설정 안에서 켜고 골라요.
- 가족이 새 채팅·공지(📌)를 남기거나, **나에게** 새 할 일을 맡기거나, 새 식당 투표를 열면 **‘따다~’ 알림음 + 화면 위 배너**로 알려 줘요.
- 알림음은 우리 집이 직접 녹음한 **“럭키 안녕” / “럭키 안녕하세요”**, 또는 기본 합성 차임(따다~) 중에서 고를 수 있어요.
- 휴대폰 알림(웹 푸시)의 기본 틀도 들어 있어요. (자세한 건 6-4번)

기본 가족 구성원은 **5인**(`엄마`, `아빠`, `첫째`, `둘째`, `셋째`)으로 들어 있어요.
이름·이모지·색상은 앱 안 **⚙️ 설정**에서 얼마든지 바꾸고, 추가·삭제할 수 있어요.

**파일 구성**

```
family-hub/
├─ index.html            ← 앱 화면 (이 파일을 열면 시작)
├─ styles.css            ← 디자인
├─ app.js                ← 모든 기능 + 저장(로컬/Supabase) + AI/음성/TTS
├─ config.js             ← 연결 설정 (Supabase / FAMILY_CODE / YouTube API 키 / VAPID_KEY)
├─ sw.js                 ← 서비스 워커 (웹 푸시 알림 · 알림 누르면 앱 열기)
├─ sounds/               ← 알림음 MP3 (럭키 안녕 / 럭키 안녕하세요) + README.txt
├─ schema.sql            ← Supabase에 붙여넣을 SQL
├─ manifest.json, icons/ ← 홈 화면 아이콘(앱처럼 설치)·알림 배지용
├─ package.json          ← "type":"module" 표시용 (서버 함수 문법용, 빌드는 없음)
├─ functions/api/chat.js ← Cloudflare Pages용 AI 서버 함수 (배포하면 /api/chat)
├─ api/chat.js           ← (선택) Vercel용 AI 서버 함수
├─ preview.png           ← 모바일 화면 미리보기 스크린샷
└─ DEPLOY_GUIDE.md       ← 지금 보고 있는 이 문서
```

---

## 0-A. GitHub Pages 주소로 바로 열기 (이미 배포 완료)

1. 폰·아이패드·PC 브라우저에서 <https://mami-niniz.github.io/family-hub/> 를 열어요.
2. 처음에는 **“나는 누구?”** 화면이 나와요. `엄마`~`셋째` 중 하나를 고르면 바로 체험 모드로 시작해요.
3. ⚙️ 설정 → 🔔 알림 설정 → **🔊 알림음 테스트 (따다~)** 를 누르면 `럭키 안녕` / `럭키 안녕하세요` 목소리가 그대로 재생돼요.
   - 녹음 파일(`sounds/lucky-annyeong.mp3`, `sounds/lucky-annyeonghaseyo.mp3`)이 앱과 같은 주소에 있어서, 폰 폴더에 따로 복사하지 않아도 돼요.
   - 갤럭시 폰의 **알림 소리**로도 쓰고 싶을 때만(선택) `Notifications` 폴더에 복사하는 팁이 6-4번 ③에 있어요.
4. 지금 이 주소에서는:
   - ✅ 채팅·일정·투표·할 일·게임·유튜브·학습·알림음·AI 체험(데모) 모드가 모두 동작해요.
   - ⚠️ `/api/chat` 서버가 없어서 AI 탭은 **체험(데모) 모드**로 답해요. (실제 Gemini 답변은 3번 Cloudflare Pages 연결 + `GEMINI_API_KEY` 등록 후)
   - ⚠️ Supabase를 아직 연결하지 않아 데이터는 **그 기기의 브라우저(localStorage)에만** 저장돼요. 2번대로 Supabase 무료 프로젝트를 만들어 `config.js`에 값을 채워 GitHub에 다시 올리면 이 GitHub Pages 주소에서도 가족끼리 실시간 공유가 돼요. (Gemini AI 서버 `/api/chat`만 Cloudflare Pages 또는 Vercel이 필요해요)
   - ⚠️ GitHub Pages 주소는 **공개 저장소** 기반이라 주소만 알면 누구나 열 수 있어요. 개인정보·비밀번호는 적지 말아 주세요.

---

## 1. 내 PC에서 먼저 열어 보기 (로컬 체험 모드)

1. `family-hub` 폴더를 내 컴퓨터에 내려받아요.
2. 폴더 안의 **`index.html`을 두 번 클릭** → 크롬/엣지/사파리 브라우저에서 바로 열려요.
3. 처음에는 **“나는 누구?”** 화면이 나와요. `엄마`~`셋째` 중 하나를 골라 주세요. (오른쪽 위 이름을 누르면 언제든 바꿔요)
4. 예시 데이터(메시지, 일정, 투표, 할 일, 게임 9개, 유튜브 채널 6개, 학습 데이터)가 들어 있어 바로 체험할 수 있어요.
   - **⚙️ 설정 → 🔄 예시 데이터로 되돌리기** : 언제든 처음 예시 상태로 돌아가요.
   - **🧹 내용만 모두 지우기** : 가족 이름은 두고 내용만 비워 새로 시작해요.

> 💡 **로컬 체험 모드란?**
> 지금은 `config.js`가 비어 있어서 데이터가 **이 컴퓨터의 이 브라우저(localStorage)에만** 저장돼요.
> 같은 브라우저의 탭 여러 개끼리는 자동으로 맞춰지지만, **다른 폰·태블릿과는 공유되지 않아요.**
> 가족 모두가 함께 쓰려면 아래 2번(Supabase)만 하면 돼요.
>
> 💡 **우리 집 AI**는 로컬(파일 더블클릭/`localhost`)에서는 서버 없이도 **가족 데이터를 직접 계산한 “체험(데모) 모드” 답변**을 돌려줘요. 마이크 버튼·읽어주기·자동 전송도 여기서 바로 테스트할 수 있어요.

---

## 2. (선택·추천) Supabase 무료로 연결 — 가족 모두 실시간 공유

Supabase는 무료로 쓸 수 있는 온라인 데이터베이스예요. 이걸 연결하면 가족 각자의 폰에서 올린 채팅·투표·할 일이 **실시간으로** 서로에게 보여요.

### 2-1. 무료 프로젝트 만들기
1. <https://supabase.com> 접속 → **Start your project** → GitHub 또는 이메일로 가입/로그인
2. **New project**
   - Name: `family-hub` (아무 이름이나 OK)
   - Database Password: 자동으로 만들어 주는 비밀번호 그대로 두면 돼요 (따로 적어 둘 필요 없음)
   - Region: **Northeast Asia (Tokyo)** 또는 **Seoul** 중 보이는 곳
   - Plan: **Free**
3. **Create new project** → 1~2분 기다리면 프로젝트가 열려요.

### 2-2. `schema.sql` 적용하기
1. 왼쪽 메뉴에서 **SQL Editor** (아이콘 `</>` 모양) 클릭 → **New query**
2. 이 폴더의 **`schema.sql` 파일을 메모장으로 열어 전체 복사** → SQL 창에 붙여넣기
3. 오른쪽 아래 **Run** 버튼 클릭
4. `Success. No rows returned` 가 나오면 끝! (테이블 12개 + 실시간 구독 + 기본 보안 정책이 만들어져요)

> ⚠️ `schema.sql` 맨 위의 **보안 안내**를 꼭 한 번 읽어 주세요. 가족끼리 쓰는 낮은 담장 수준의 설정이에요.

### 2-3. `config.js`에 값 3개 채우기
1. Supabase 대시보드에서 **Project Settings(⚙️) → API** 로 가요.
   (화면에 따라 **Connect** 나 **Data API** 쪽에 있을 수 있어요)
2. 아래 두 값을 복사해요.
   - **Project URL** → `https://abcdefghijklmnop.supabase.co` 모양
   - **anon / public** 키 → `eyJ…` 로 시작하는 긴 문자열
3. `family-hub/config.js` 파일을 **메모장(또는 VS Code)** 으로 열어 아래처럼 붙여넣고 저장해요.

```js
window.FAMILY_HUB_CONFIG = {
  SUPABASE_URL: "https://abcdefghijklmnop.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOi...여기에_anon_public_키...",
  FAMILY_CODE: "byun-family-2026-x7k",   // 우리 가족만 아는 코드로! (영문·숫자·하이픈, 공백 없이)
  YOUTUBE_API_KEY: ""                    // (선택) 4번에서 설명
};
```

- ❗ **`service_role` 키는 절대 넣지 마세요.** (그건 서버 전용 비밀 키예요. `anon public` 키만 사용!)
- `FAMILY_CODE`는 가족끼리만 아는 값으로 정하세요. 테이블 한가운데에 같이 저장되는 “우리 가족 이름표”예요.

4. `index.html`을 다시 열면… 첫 실행 시 **기본 5인 가족(엄마·아빠·첫째·둘째·셋째)** 이 Supabase에 자동 등록되고, 내용은 깨끗한 빈 상태로 시작해요. (⚙️ 설정 → 가족 구성원에서 이름을 우리 가족에 맞게 바꿔 보세요. 예시 내용을 보고 싶으면 “🔄 예시 데이터로 되돌리기” 또는 로컬 모드에서 먼저 구경!)
5. 이제 두 기기에서 같은 주소(배포 후)로 열면 채팅·투표·구독자 수가 **서로 실시간**으로 반영돼요. ⚙️ 설정의 “저장 방식”에 `☁️ Supabase 실시간 모드 · 실시간 연결됨 🟢` 이 보이면 성공!

---

## 3. GitHub + Cloudflare Pages로 무료 배포 (AI 서버·실시간 공유까지 쓰는 방법)

이미 쓰고 있는 **GitHub + Cloudflare** 계정 그대로 배포할 수 있어요. (서버도 무료, 카드 등록 없음)

> 💡 GitHub Pages(`https://mami-niniz.github.io/family-hub/`)만으로는 이미 앱이 열려요. Cloudflare Pages는 **`/api/chat` Gemini AI 서버**까지 쓰고 싶을 때 이어서 연결하면 돼요. (`mami-niniz/family-hub` 저장소를 그대로 선택)
> 💡 가족에게만 공유하고 싶으면 Cloudflare 쪽 주소를 쓰고 7번의 **Cloudflare Access**로 초대한 이메일만 들어오게 잠그면 돼요.

### 3-1. GitHub에 폴더 올리기
> ✅ 이미 `mami-niniz/family-hub` 저장소가 만들어져 있으니, 그 저장소를 쓸 때는 이 3-1을 건너뛰고 바로 3-2로 가면 돼요.
1. <https://github.com> 로그인 → 오른쪽 위 **+ → New repository**
   - Repository name: `family-hub` → **Private**(비공개) 추천 → **Create repository**
2. 새 저장소 화면에서 **uploading an existing file** 링크 클릭
3. `family-hub` 폴더 안의 **파일과 폴더 전체**(`index.html`, `styles.css`, `app.js`, `config.js`, `schema.sql`, `manifest.json`, `package.json`, `icons` 폴더, `functions` 폴더, `api` 폴더, `DEPLOY_GUIDE.md`, `preview.png`)를 끌어다 놓기
   - ⚠️ `functions/api/chat.js` 가 꼭 `functions` → `api` → `chat.js` 구조 그대로 올라가야 해요. (AI 서버가 이 단계에서 자동 인식돼요)
   - ⚠️ `config.js`에 채운 값도 이때 함께 올라가요. (anon 키는 공개되어도 되는 키예요)
4. 아래 초록색 **Commit changes** 클릭

### 3-2. Cloudflare Pages 연결
1. <https://dash.cloudflare.com> 로그인 → 왼쪽 메뉴 **Workers & Pages** (또는 Compute) 클릭
2. **Create** → **Pages** 탭 → **Connect to Git**
3. GitHub 연결을 허용하고 **`family-hub` 저장소**를 선택 → **Begin setup**
4. 설정을 아래처럼 채워요.
   - Project name: `family-hub` (주소가 `family-hub.pages.dev` 가 돼요. 겹치면 뒤에 숫자를 붙이세요)
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: **비워 두기**
   - Build output directory: **`/`** (슬래시 하나)
5. **Save and Deploy** → 1분쯤 기다리면 `https://family-hub.pages.dev` 주소가 나와요! 🎉

> 💡 **수정할 때마다**: GitHub에서 해당 파일을 고쳐 Commit하면 Cloudflare가 자동으로 다시 배포해요.
> 💡 **AI 서버 함수(`functions/api/chat.js`)** 는 이 저장소 구조 그대로 두면 `https://…pages.dev/api/chat` 주소로 자동 연결돼요. (환경변수는 바로 아래 3-3)
> 💡 **주소는 가족에게만** 공유하세요. (검색에 노출되지 않게)

### 3-3. 우리 집 AI(Gemini) 환경변수 등록 — Cloudflare Pages 안에서
1. Cloudflare 대시보드 → **Workers & Pages → family-hub** → **Settings** 탭 → **Variables and Secrets** (또는 Environment variables)
2. **Add** →
   - Variable name: `GEMINI_API_KEY`
   - Value: 4번에서 받은 Google AI Studio 키 (`AIza…`) → **Secret(암호)** 으로 저장
   - (선택) Variable name: `GEMINI_MODEL`, Value: `gemini-2.5-flash` (비워 두면 기본값이 이 모델이에요)
   - Environment: **Production**(과 필요하면 Preview) 모두 체크
3. **Save** → 위쪽 **Deployments** 탭 → 최신 배포 오른쪽 **⋯ → Retry deployment** (또는 파일 하나를 아무것이나 다시 Commit) → 새 배포가 되야 환경변수가 적용돼요.
4. 배포 주소에서 **🤖 AI 탭**에 들어가 질문해 보세요. 답변 아래에 `✨ Gemini` 배지가 뜨고, 대화에 “일정·할 일·식당 투표·게임 보드·유튜브 구독자·수익화 진행률·학원·전화수업·수학 진도” 데이터가 함께 전달돼요.

- ❗ **API 키는 `config.js`(프론트엔드)에 절대 넣지 마세요.** 키는 Cloudflare 서버 함수(`functions/api/chat.js`) 안에서만 `context.env.GEMINI_API_KEY`로 읽어요.

---

## 4. (선택) YouTube 구독자 자동 불러오기 + 수익화 기준

### 4-1. 수익화 기준 (유튜브 YPP, 앱이 자동 계산)
- **1단계 (팬 펀딩·쇼핑 등)**: 구독자 **500명** + 최근 90일 업로드 **3개** + (최근 1년 공개 시청시간 **3,000시간** 또는 최근 90일 쇼츠 조회수 **300만 회**)
- **2단계 (광고 수익 창출)**: 구독자 **1,000명** + (최근 1년 공개 시청시간 **4,000시간** 또는 최근 90일 쇼츠 조회수 **1,000만 회**)

앱은 각 채널 카드에서 ①구독자 ②시청시간 ③쇼츠 중 **달성률이 더 높은 기준(자동)** 으로 진행률을 계산하고, `남은 구독자 N명 · 시청시간 N시간` 처럼 남은 양을 보여줘요.
카드 오른쪽 위 **`자동 / 시청시간 / 쇼츠`** 토글로 기준을 직접 고정할 수도 있어요.

- 📺 기본 예시 채널 6개: 엄마 1 · 아빠 2 · 첫째 1 · 둘째 1 · 셋째 1 (5인 전원)
- 담당자 필터(전체/엄마/아빠/첫째/둘째/셋째)로 모아 볼 수 있어요.
- 카드의 **⚡ 숫자 빠른 수정**에서 구독자/시청시간/쇼츠/업로드를 숫자만 고쳐 **[저장]** → 마지막 업데이트일이 **오늘 날짜로 자동 갱신**돼요.
- **“350만”, “1.2만”, “1,200”** 처럼 만 단위 입력도 알아서 바꿔 줘요. (시청시간은 시간 단위 그대로, 소수 가능)

### 4-2. (선택) YouTube Data API 키 만들기 — **구독자 수만** 자동으로
> ⚠️ 꼭 알아 두세요: **YouTube Data API로 가져올 수 있는 건 “구독자 수(공개 통계)”뿐이에요.**
> **시청시간 · 쇼츠 조회수 · 최근 90일 업로드 수는 YouTube Studio의 비공개 분석 지표**라서 API로 가져올 수 없어요.
> → 이 숫자들은 **YouTube Studio에서 직접 확인해 유튜브 탭의 ⚡ 빠른 수정으로 입력**해 주세요.
> (YouTube Studio > 분석 > 개요 / 콘텐츠 / 범위별 기간 설정: 최근 365일 시청시간·최근 90일 쇼츠 조회수, 콘텐츠에서 최근 90일 올린 영상 개수)

1. <https://console.cloud.google.com> 로그인 → 위쪽 **프로젝트 선택 → 새 프로젝트** (이름 예: `family-hub`)
2. 왼쪽 메뉴 **API 및 서비스 → 라이브러리** → 검색창에 `YouTube Data API v3` → **사용 설정(Enable)**
3. **API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키** → 키 복사 (`AIza…`)
4. (권장) 만든 키를 클릭 → **API 제한**에서 `YouTube Data API v3`만 체크, **애플리케이션 제한 → HTTP 리퍼러(웹사이트)** 에 배포 주소(`https://mami-niniz.github.io/family-hub/*`, Cloudflare 연결 시 `https://family-hub.pages.dev/*`) 추가 → 저장
5. `config.js`의 `YOUTUBE_API_KEY: ""` 안에 키를 붙여넣고 저장 → GitHub에 다시 Commit → 재배포
6. 이제 유튜브 탭 채널 카드 아래에 **🔄 구독자 수 자동 불러오기 (YouTube Data API)** 버튼이 생겨요.
   - 채널 주소가 `@핸들` 또는 `https://youtube.com/@핸들` 또는 `UC…` 채널 ID 형태면 동작해요.
   - 구독자 수를 비공개로 설정한 채널은 불러올 수 없어요 → 직접 입력!
   - 무료 할당량: 하루 10,000 units (channels.list 1회 = 1 unit, 넉넉해요)

---

## 5. 폰 · 아이패드 홈 화면에 앱 아이콘으로 추가

배포 주소(`https://mami-niniz.github.io/family-hub/`, Cloudflare를 연결했다면 `https://family-hub.pages.dev`)를 각 기기에서 한 번씩 열고 아래를 따라 하세요.

- **아이폰 / 아이패드 (Safari)**: 아래 공유 버튼(⬆️) → **홈 화면에 추가** → 이름 `우리 가족 허브` 확인 → **추가**
  - ※ 크롬 앱이 아닌 **Safari**에서 해야 해요. (아이패드도 동일)
- **안드로이드 (Chrome)**: 주소창 오른쪽 **⋮ 메뉴** → **홈 화면에 추가** (또는 **앱 설치**) → **추가**
- **PC 크롬/엣지**: 주소창 오른쪽 설치 아이콘(⊕ 모니터 모양) 또는 메뉴 → **앱으로 설치**

홈 화면의 🏡 아이콘을 누르면 브라우저 주소창 없이 앱처럼 열려요. (인터넷만 연결돼 있으면 돼요)

---

## 6. 우리 집 AI(Gemini) · 음성 입력 · 읽어주기 자세히

### 6-1. Google AI Studio 무료 키 발급 → Cloudflare 환경변수 등록
1. <https://aistudio.google.com/apikey> 접속 (Google 계정 로그인)
2. **API 키 만들기 / Create API key** → 프로젝트 선택 → 키 생성 → `AIza…` 복사
3. Cloudflare Pages → 프로젝트 → **Settings → Variables and Secrets** → `GEMINI_API_KEY` (Secret) 로 등록 → **Retry deployment** (3-3과 동일)
4. 무료 한도가 있어요. 한도를 넘으면 “오늘은 무료 사용 한도를 넘었어요” 안내가 뜨고, 앱은 에러 대신 **체험(데모) 모드 답변**으로 자동 전환돼요.

> 💡 로컬 파일(`index.html` 더블클릭)이나 `localhost`에서는 원래 `/api/chat` 서버가 없어서 **항상 체험(데모) 모드**로 답해요.
> 체험 모드도 실제 앱 데이터를 계산해서 답해요: “수익화 제일 가까운 채널?”, “오늘 할 일 정리”, “식당 후보 골라줘”, “게임 아이디어 추천”, “오늘 애들 학원 몇 시야?”, “첫째 수학 진도 얼마나 나갔어?” 등.
> 배포 후 서버 AI가 연결되지 않으면 화면에 `🟠 체험(데모) 모드` 배지가 뜨고 답변 아래에 그 이유가 표시돼요.

### 6-2. 🎤 마이크 버튼 — 말이 끝나면 **자동 전송**
- AI 탭 입력창 왼쪽 **🎤** 버튼을 누르고 말하면, 말이 끝나는 순간 인식된 문장이 **채팅으로 자동 전송**돼요. (전송 버튼을 따로 누를 필요 없음)
- 듣는 동안에는 버튼이 **⏹** 로 바뀌고, 한 번 더 누르면 멈춰요.
- 처음 한 번은 브라우저가 “마이크 권한 허용”을 물어봐요 → **허용**을 눌러 주세요.
- 마이크는 **HTTPS(보안 연결)** 에서만 동작해요. GitHub Pages(`https://mami-niniz.github.io/family-hub/`)와 Cloudflare Pages 주소는 자동으로 HTTPS예요.

**브라우저별 음성 인식 참고사항**

| 기기/브라우저 | 음성 인식(🎤) | 메모 |
|---|---|---|
| **아이폰·아이패드 Safari** | 대체로 됨 (iOS 14.5+, 최신 Safari 권장) | iOS 버전에 따라 결과 전달이 늦거나 자주 끊길 수 있어요. 안 되면 키보드의 🎤 받아쓰기(음성 입력)로 질문을 적어도 돼요. |
| **안드로이드 Chrome** | 잘 됨 | 마이크 권한 허용 필요 |
| **PC Chrome / Edge** | 잘 됨 | PC 마이크 필요 |
| **Firefox / 인앱 브라우저**(카카오톡·네이버·인스타 앱 안에서 열기) | 안 될 수 있음 | 앱에 안내 문구가 뜨고, **Chrome 또는 Safari에서 열기**로 해결 |
| **http(비보안) 주소** | 동작 안 함 | 반드시 `https://mami-niniz.github.io/family-hub/` 같은 HTTPS 주소로 접속 |

- 브라우저가 음성 인식을 지원하지 않으면 앱이 “이 브라우저는 음성 인식을 지원하지 않아요…” 안내를 보여 주고, 마이크 버튼 대신 **채팅으로 질문**하면 그대로 쓸 수 있어요. (에러로 멈추지 않아요)

### 6-3. 🔊 답변 읽어주기(TTS)
- AI 탭 위쪽 **🔊 읽어주기 ON/OFF** 버튼으로 켜고 끌 수 있어요. (기본 ON)
- 답을 말하는 동안 **⏹ 읽기 중지** 버튼이 나타나요. 새 질문을 보내면 읽던 소리는 자동으로 멈춰요.
- 기기/브라우저에 **한국어 음성 엔진**이 설치돼 있어야 자연스럽게 읽어요. (아이폰/안드로이드 기본 TTS, PC 크롬은 Windows·Mac의 한국어 음성 사용)
- 지원하지 않는 브라우저에서는 안내 문구가 뜨고 나머지 기능은 그대로 동작해요.

### 6-4. 🔔 알림음(‘따다~’ · 럭키 목소리) · 휴대폰 알림(웹 푸시)
**① 알림음 고르기 — ⚙️ 설정 → 🔔 알림 설정**
- **🔔 알림음 켜기/끄기** : 기본은 켜짐(ON). 끄면 배너만 보이고 소리는 나지 않아요.
- **알림음 선택** : 세 가지 중에 고르면 이 기기의 브라우저(`localStorage`)에 기억돼요.
  1. **럭키 안녕** → `sounds/lucky-annyeong.mp3` (약 0.68초, 기본값)
  2. **럭키 안녕하세요** → `sounds/lucky-annyeonghaseyo.mp3` (약 0.75초)
  3. **기본 차임** → 앱이 그 자리에서 만드는 합성 ‘따다~’ (파일이 없거나 재생이 막힐 때도 이 소리로 대신 울려요)
- **알림 대상** : `💬 채팅·📌 공지` / `✅ 할 일` / `🍽️ 투표` 를 각각 켜고 끌 수 있어요. (기본 모두 켜짐)
- **🔊 알림음 테스트 (따다~)** : 지금 고른 알림음을 바로 재생하고, 화면 위에 배너 미리보기를 띄워요.
- 💡 소리는 브라우저 규칙 때문에 **화면을 한 번 톡 누른 뒤부터** 울려요. (처음 한 번만 누르면 알아서 준비돼요)
- 💡 `sounds/` 안의 MP3 두 개는 앱과 함께 GitHub Pages 주소에 들어 있어요. 그래서 웹 주소로 열면 폰 폴더에 따로 넣지 않아도 그대로 재생돼요.
- 💡 휴대폰 녹음 파일을 바꿔 끼우고 싶으면 `sounds/` 안의 같은 이름 MP3를 새 녹음으로 덮어쓰고 다시 배포하면 돼요. (1~2초 · 앞뒤 무음 0.06~0.1초만 남기기 · MP3)

**② 휴대폰 알림(웹 푸시) 켜기 — ⚙️ 설정 → 📲 휴대폰 알림 (웹 푸시)**
- 상태 표시: **허용됨 ✅ / 차단됨 🚫 / 아직 안 켬 / HTTPS 배포 후 사용 가능**
- **📲 휴대폰 알림(웹 푸시) 켜기**를 누르면 브라우저가 알림 권한을 물어봐요 → **허용**을 눌러 주세요. 허용되면 그 자리에서 테스트 알림을 한 번 보내요.
- ⚠️ 웹 푸시는 **HTTPS 주소에서만** 동작해요. GitHub Pages(`https://mami-niniz.github.io/family-hub/`)·Cloudflare Pages(`https://…pages.dev`) 주소는 자동으로 HTTPS예요. PC에서 `index.html`을 더블클릭(`file://`)했을 땐 “HTTPS 배포 후 사용 가능”이라고 표시돼요.
- 지금 단계에서는 **앱이 열려 있을 때** 알림음·배너가 울려요. **화면이 꺼져 있어도** 폰 알림을 받으려면(다음 단계):
  1. 웹 푸시 키(VAPID)를 만들어 `config.js`의 `VAPID_PUBLIC_KEY`에 붙여넣기 (공개 키라 괜찮아요)
  2. 푸시를 보내 줄 작은 서버(Cloudflare Worker 등)를 붙이고, 그 서버가 `sw.js`의 `push` 알림 모양 `{title, body, icon, badge, tag, url, kind}` 으로 보내 주면 돼요.
  - `sw.js`는 이미 준비돼 있어요: 알림을 누르면 앱 창을 앞으로 가져오고(`notificationclick`), `kind`가 `chat`/`chore`/`poll`이면 그 탭으로 옮겨 줘요.
- 아이폰은 **Safari에서 홈 화면에 추가한 앱**만 웹 푸시를 받을 수 있어요(iOS 16.4 이상). 안드로이드 Chrome이 가장 간단해요.

**③ 📱 (선택) 갤럭시 폰 알림 소리로 ‘럭키 목소리’ 쓰는 꿀팁**
- 앱 안 알림음은 폰 폴더에 넣지 않아도 웹 주소로 열면 바로 울려요. (갤럭시 폴더 복사는 **필수가 아닌 선택 사항**이에요)
- 폰의 다른 앱 알림 소리로도 쓰고 싶을 때만, 폰의 **내 파일 → 저장공간 → `Notifications` 폴더**에 `sounds/lucky-annyeong.mp3`, `sounds/lucky-annyeonghaseyo.mp3` 파일을 복사해 넣어요.
- 폰 **설정 → 알림 → 고급 설정(또는 앱별 알림)** 에서 알림음을 직접 고르면, 화면이 꺼져 있을 때도 그 목소리로 울려요.

---

## 7. 보안 더 단단하게 (나중에 여유 있을 때)

- 지금 설정은 **“가족끼리만 주소를 아는 낮은 담장”** 이에요. (`anon public` 키는 소스에서 누구나 볼 수 있고, `schema.sql`의 RLS 정책은 anon 키 접근을 허용해요)
- ⚠️ GitHub Pages(`mami-niniz/family-hub`)는 **공개 저장소**예요. 앱 소스와 함께 녹음한 `럭키 안녕` / `럭키 안녕하세요` MP3 2개도 공개 주소로 접근할 수 있어요. (주소를 아는 사람은 누구나 열 수 있어요)
- 지킬 것: ① 배포 주소는 가족에게만 공유 ② `FAMILY_CODE`는 남이 못 맞히게 ③ 민감한 개인정보(주민번호·비밀번호·계좌 등)는 적지 않기 ④ 가족 입장 잠금(PIN)은 장난 방지용 “커튼”이라는 점 알기
- **Supabase Auth로 진짜 잠그기(개념)**: Supabase 대시보드 > Authentication > Providers에서 Email(매직링크) 켜기 → `schema.sql`의 `family_hub_anon_all` 정책을 지우고 `for all to authenticated using (true) with check (true)` 정책으로 바꾸기 → 앱 로그인 화면은 Supabase Auth 문서의 매직링크 예제를 참고해 추가.
- **Cloudflare Access**로 배포 주소 자체에 이메일 확인을 거는 방법도 있어요. (Workers & Pages > 프로젝트 > Settings > Access Policy)

---

## 8. 문제 해결 (FAQ)

**Q. `schema.sql` 실행에서 오류가 나요.**
- 대부분 “already exists” 계열이면 이미 만든 것이라 괜찮아요. `Success`가 아니라 빨간 오류가 났다면 메시지 첫 줄을 확인해 주세요. (예: `supabase_realtime` publication 이 없는 프로젝트라면 `alter publication …` 부분만 건너뛰어도 앱은 동작해요 — 30초 자동 새로고침으로 맞춰져요)

**Q. 가족 폰에서 같은 데이터가 안 보여요.**
- `config.js`의 `SUPABASE_URL`·`SUPABASE_ANON_KEY`·`FAMILY_CODE`가 두 기기 모두 같은지 확인 → 페이지 새로고침 → ⚙️ 설정의 “저장 방식”이 `☁️ Supabase 실시간 모드`인지 확인. (값을 고친 뒤에는 GitHub에 다시 올려야 배포에 반영돼요)

**Q. 유튜브 “구독자 수 자동 불러오기” 버튼이 안 보여요.**
- `config.js`의 `YOUTUBE_API_KEY`가 `AIza…` 형식으로 채워졌는지 확인하세요. 비워 두면 버튼이 숨겨지고, 모든 수동 입력 기능은 그대로 동작해요.
- 버튼을 눌렀는데 “찾지 못했어요”가 나오면 채널 주소(`@핸들` 또는 `UC…` ID)와 구독자 수 공개 설정을 확인하세요.

**Q. AI가 계속 “체험(데모) 모드”로 답해요.**
- 로컬 파일/localhost는 원래 데모 모드예요.
- 배포 주소에서는: Cloudflare에 `GEMINI_API_KEY`가 등록됐는지, 저장 후 **Retry deployment** 했는지 확인하세요. (키 오류면 답변 아래에 `⚠️ 서버 AI: …` 이유가 보여요)

**Q. 마이크 버튼을 눌러도 아무 일이 없어요.**
- HTTPS 주소인지(Cloudflare 주소는 OK), 마이크 권한을 허용했는지, 인앱 브라우저가 아닌 Chrome/Safari인지 확인하세요. 아이폰 사파리는 최신 iOS로 업데이트해 보세요.

**Q. PIN을 잊어버렸어요.**
- 잠금 화면 아래 **“PIN을 잊었어요”** → “잠금 끄고 열기”로 들어간 뒤 ⚙️ 설정에서 다시 켜면 돼요. (간단 잠금이라 이렇게 풀 수 있어요)

**Q. 실수로 다 지웠어요 / 백업하고 싶어요.**
- ⚙️ 설정 → **📤 JSON으로 내보내기** 로 지금 데이터 전체를 파일 하나로 받을 수 있어요. (다시 불러오는 기능은 아직 없어요)

**Q. 알림음이 안 들려요 / 알림이 안 울려요.**
- ⚙️ 설정 → 🔔 알림 설정에서 **알림음 켜기**가 ON인지, **알림 대상**(채팅·공지 / 할 일 / 투표)이 켜져 있는지 확인해 주세요.
- 소리는 **화면을 한 번 톡 누른 뒤부터** 울려요. (휴대폰 무음 모드·앱 알림 권한도 확인)
- 알림은 **다른 가족이** 남긴 글·공지, **나에게 맡긴** 새 할 일, 새 식당 투표가 열릴 때 울려요.
- 그래도 안 나면 **🔊 알림음 테스트 (따다~)** 버튼으로 지금 고른 소리를 확인해 보세요.

**Q. 휴대폰 알림이 “차단됨”으로 나와요.**
- 브라우저 주소창 옆 자물쇠/사이트 설정 → 알림 → **허용**으로 바꾸고 새로고침한 뒤, ⚙️ 설정에서 다시 **📲 휴대폰 알림(웹 푸시) 켜기**를 눌러 주세요.
- `file://`로 연 경우에는 “HTTPS 배포 후 사용 가능”으로 표시돼요 — 배포 주소로 열면 켜져요.

**Q. 돈이 나가나요?**
- GitHub Pages(공개 저장소)·Cloudflare Pages·Supabase Free·Gemini 무료 한도·YouTube Data API 무료 할당량(하루 10,000 units) 안에서 쓰면 **비용 0원**이에요. 사용량이 아주 많아지면 각 서비스의 유료 안내가 먼저 떠요.

---

## 9. (선택) Vercel로 배포하고 싶다면 — 짧게

Cloudflare 대신 Vercel을 쓸 수도 있어요. (같은 GitHub 저장소를 그대로 Import)

1. <https://vercel.com> 가입 → **Add New → Project** → GitHub 저장소 `family-hub` Import
2. Framework Preset: **Other**, Build Command·Output Directory: **비워 두기** (또는 Root Directory 그대로) → **Deploy**
3. 프로젝트 **Settings → Environment Variables** 에 `GEMINI_API_KEY` (와 선택 `GEMINI_MODEL`) 추가 → **Redeploy**
4. 이 저장소의 `api/chat.js` 가 Vercel 서버리스 함수로 자동 인식돼 `https://…vercel.app/api/chat` 으로 동작해요. (`package.json`의 `"type": "module"` 덕분에 최신 문법 그대로 OK)
5. 나머지(Supabase·config.js·YouTube 키·홈 화면 추가)는 위와 완전히 동일해요.

---

## 10. 다음 단계로 AI 도우미 기능 붙이는 팁

지금도 `functions/api/chat.js`(또는 `api/chat.js`)에서 Gemini를 불러 가족 데이터 컨텍스트를 함께 보내요. 여기에 살을 붙여 보세요.

- **시스템 프롬프트 다듬기**: 두 서버 파일 위쪽 `SAFE_FAMILY_TONE` 에 우리 집 규칙을 추가(예: “답변은 3줄 이내”, “아이들에게 칭찬 한 마디 꼭 넣기”). `api/chat.js` 와 `functions/api/chat.js` 를 **둘 다** 고쳐야 두 배포판이 같아져요.
- **아침/저녁 요약 알림**: Cloudflare **Cron Triggers** + Workers 로 “오늘 일정·할 일 요약”을 만들어 채팅 탭에 넣는 아이디어.
- **새 도우미 기능 예시**: “오늘 저녁 메뉴 추천 후보 자동 만들기”, “게임 아이디어를 더 구체적으로 다듬어 주기”, “할 일 담당자를 지난주 기록까지 보고 공평하게 나누기”, “유튜브 다음 영상 제목 5개 제안”.
- **비밀 지키기 규칙**: API 키는 항상 **서버 환경변수**에만! (`config.js` 에는 절대 X) 새 외부 API를 붙일 때도 같은 방식(`functions/api/xxx.js`)으로 서버에서만 키를 읽으세요.
- **비용 관리**: Gemini 무료 한도를 넘지 않게 `MAX_MESSAGES`·`MAX_CONTEXT_CHARS`·`maxOutputTokens` 를 조절하고, 오늘의 AI 질문 수를 살짝 제한해도 좋아요.
- **안전**: 아이들이 함께 쓰니, 새 기능 프롬프트에도 “무섭거나 위험한 내용 거절, 개인정보 묻지 않기” 규칙을 그대로 유지해 주세요.

---

### 🎉 완료 체크리스트
- [ ] `index.html` 더블클릭 → 로컬 모드로 8개 탭 모두 동작
- [ ] (선택) Supabase `schema.sql` 실행 + `config.js` 3개 값 → 실시간 동작
- [ ] GitHub 저장소 업로드 → GitHub Pages(`https://mami-niniz.github.io/family-hub/`) 열림
- [ ] (선택) Cloudflare Pages 연결 → `https://…pages.dev` 열림
- [ ] (선택) `GEMINI_API_KEY` 등록 → AI 탭에 `✨ Gemini` 답변
- [ ] (선택) `YOUTUBE_API_KEY` 등록 → 구독자 자동 불러오기 버튼
- [ ] 폰·아이패드 홈 화면에 🏡 아이콘 추가
- [ ] ⚙️ 설정 → 🔔 알림 설정 → **🔊 알림음 테스트 (따다~)** 로 ‘럭키 안녕 / 럭키 안녕하세요’ 소리 확인

즐거운 가족 허브 생활 되세요! 🏡
