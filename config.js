/* =====================================================================
   우리 가족 허브 · config.js  (연결 설정 파일)
   ---------------------------------------------------------------------
   ★ 여기에 적는 값은 누구나 웹페이지 소스를 보면 볼 수 있어요.
     그래서 "공개되어도 되는 값"만 넣습니다.
     · SUPABASE_ANON_KEY  → 공개용(anon public) 키만!  service_role 키는 절대 금지!
     · GEMINI_API_KEY     → 여기에는 절대 넣지 마세요! 서버(Cloudflare/Vercel) 환경변수에만 넣습니다.
     · YOUTUBE_API_KEY    → 아래 선택 항목. 비워 두면 구독자 자동 불러오기 기능이 꺼진 채로 동작해요.

   ▶ 비워 두면?  "로컬 체험 모드"로 열려요.
     이 기기의 브라우저(localStorage)에만 저장되고, 예시 데이터로 모든 기능을 바로 체험할 수 있어요.
   ▶ 값을 채우면? "Supabase 실시간 모드"로 열려요.
     가족 각자의 폰·태블릿·PC가 같은 데이터를 실시간으로 함께 봐요.
     자세한 순서는 같은 폴더의 DEPLOY_GUIDE.md 를 따라 하세요.
   ===================================================================== */

window.FAMILY_HUB_CONFIG = {

  /* [1] Supabase 프로젝트 주소
     Supabase 대시보드 > Project Settings > API 에서 "Project URL" 복사
     예: "https://abcdefghijklmnop.supabase.co" */
  SUPABASE_URL: "https://ybypgubqnanjrjopfrke.supabase.co",

  /* [2] Supabase 공개(anon public) 키
     같은 화면의 "anon public" 키를 복사해서 붙여넣기
     ※ service_role 키는 절대 여기에 넣지 마세요! (서버 전용 비밀 키예요) */
  SUPABASE_ANON_KEY: "sb_publishable_mwvQqx8toM9bJkxAR0lGWQ_ZGXue7Qc",

  /* [3] 우리 가족만 아는 코드 (영문 소문자·숫자·하이픈, 공백 없이)
     Supabase 테이블의 family_code 칸에 이 값이 저장돼요.
     다른 가족과 구분하는 이름표 같은 값이니, 남이 쉽게 못 맞히는 코드로 정하세요.
     비워 두면 기본값 "our-family"가 돼요.  예: "byun-family-2026" */
  FAMILY_CODE: "byun-family-2026",

  /* [4] (선택) YouTube Data API 키 — 구독자 수 자동 불러오기 전용
     Google Cloud Console > YouTube Data API v3 사용 설정 > API 키 만들기
     비워 두어도 앱의 모든 기능은 그대로 동작하고, 구독자 수도 직접 입력하면 돼요.
     ※ 시청시간·쇼츠 조회수·업로드 수는 YouTube Studio의 비공개 분석 지표라서
       API로 가져올 수 없어요. → 유튜브 탭의 '⚡ 숫자 빠른 수정'으로 직접 입력하세요. */
  YOUTUBE_API_KEY: "",

  /* [5] (선택) 웹 푸시 VAPID 공개 키 — 화면이 꺼져 있어도 폰 알림 받기용
     지금은 비워 두어도 돼요. 비워 두면 앱을 열고 있을 때만 알림음이 울려요.
     ※ VAPID 공개 키는 공개되어도 되는 값이에요. (비밀 키·서버 키는 절대 여기에 넣지 마세요!)
     나중에 Cloudflare Pages + 푸시 서버를 연결할 때 여기에 붙여넣으면
     ⚙️ 설정의 ‘📲 휴대폰 알림(웹 푸시) 켜기’가 백그라운드 푸시 구독까지 준비해요. */
  VAPID_PUBLIC_KEY: "BCZFbtlelcLPtE9V1MU24wvpucj5qNJCV0oeHOmRheb1FnovwAXYYem3VGD0c51ffpWj2_lxOaSVvlno7y2Wf40"

};
