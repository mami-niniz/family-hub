-- =====================================================================
-- 🏡 우리 가족 허브 · Supabase 스키마 (schema.sql)
-- ---------------------------------------------------------------------
-- 사용법
--   1) Supabase 대시보드 > 왼쪽 SQL Editor > New query
--   2) 이 파일 내용을 통째로 복사해서 붙여넣기
--   3) 오른쪽 아래 [Run] 클릭 → "Success. No rows returned" 가 나오면 끝!
--
-- 이 스크립트가 만드는 것
--   · 가족 허브 12개 테이블 (채팅·일정·투표·할 일·게임·유튜브·학습)
--   · 가족 코드(family_code)별로 나누어 저장 → config.js 의 FAMILY_CODE 로 구분
--   · 실시간(Realtime) 구독 활성화 → 가족 폰끼리 새 글/투표/구독자 수가 바로 반영
--   · 기본 보안 정책(RLS) — 아래 "보안 안내"를 꼭 읽어 주세요!
--
-- ⚠️ 보안 안내 (꼭 읽어 주세요)
--   · 아래 정책은 "가족끼리만 주소를 공유하는 낮은 담장" 수준의 프로토타입용이에요.
--     anon public 키는 웹페이지 소스에서 누구나 볼 수 있고, 사이트 주소를 아는 사람이면
--     같은 anon 키로 데이터를 읽고 쓸 수 있어요. (family_code 는 정리용 이름표일 뿐, 잠금이 아니에요)
--   · 그래서: ① 주소(URL)는 가족에게만 공유하세요. (검색엔진에 노출되는 공개 게시 금지)
--            ② FAMILY_CODE 는 남이 쉽게 못 맞히는 값으로 정하세요. 예: "byun-family-2026-x7k"
--            ③ 주민등록번호·비밀번호·계좌번호 같은 민감한 개인정보는 절대 적지 마세요.
--   · 진짜 보안이 필요하면(Supabase Auth): Authentication > Providers 에서 Email(매직링크) 등을 켜고,
--     아래 "for all to anon" 정책을 지운 뒤 "to authenticated" 정책으로 바꾸면 돼요.
--     (DEPLOY_GUIDE.md 의 '보안 더 단단하게' 참고)
--   · service_role 키(비밀 키)는 절대 config.js·프론트엔드에 넣지 마세요.
-- =====================================================================

-- =====================================================================
-- 1. 테이블 만들기
-- =====================================================================

-- 가족 구성원 (이름 · 이모지 · 색상)
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  name text not null,
  emoji text not null default '🙂',
  color text not null default '#F26B4D',
  created_at timestamptz not null default now()
);

-- 1) 가족 채팅 / 공지(pinned)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  author_id uuid references public.family_members(id) on delete set null,
  text text not null default '',
  pinned boolean not null default false,
  attachment_url text,                     -- 사진·파일 공개 URL (Supabase Storage chat-media 버킷)
  attachment_type text,                    -- 'image' | 'file' | null
  attachment_name text,                    -- 원본 파일명
  attachment_size bigint,                  -- 바이트 크기
  created_at timestamptz not null default now()
);

-- 이미 만들어 둔 messages 테이블에도 안전하게 첨부 컬럼 추가 (기존 행은 null, 보존)
alter table public.messages add column if not exists attachment_url text;
alter table public.messages add column if not exists attachment_type text;
alter table public.messages add column if not exists attachment_name text;
alter table public.messages add column if not exists attachment_size bigint;
alter table public.messages alter column text set default '';

-- 2) 가족 일정
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  title text not null,
  date date not null,
  time text,                               -- 'HH:MM' 또는 null(종일)
  memo text,
  author_id uuid references public.family_members(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 3) 식당 투표
create table if not exists public.restaurant_polls (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  title text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  winner_option_id uuid,                   -- 당첨 후보 id (동점이면 null). 순환 참조를 피하려 FK 는 걸지 않아요.
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  poll_id uuid not null references public.restaurant_polls(id) on delete cascade,
  name text not null,
  menu text,
  memo text,
  link text,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  poll_id uuid not null references public.restaurant_polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  voter_id uuid not null references public.family_members(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (poll_id, voter_id)               -- 가족 1인 1표!
);

-- 4) 오늘 할 일
create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  title text not null,
  assignee_id uuid references public.family_members(id) on delete set null,
  done boolean not null default false,
  due_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- 5) 가족 게임 개발 보드 (idea → making → test → done)
create table if not exists public.game_tasks (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  title text not null,
  memo text,
  assignee_id uuid references public.family_members(id) on delete set null,
  status text not null default 'idea' check (status in ('idea', 'making', 'test', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6) 유튜브 수익화 트래커
create table if not exists public.youtube_channels (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  owner_id uuid references public.family_members(id) on delete set null,
  name text not null,
  channel_url text,                        -- 채널 URL · @핸들 · 채널 ID (사용자가 적은 그대로)
  channel_id text,                         -- 'UC…' 형태의 채널 ID (자동 추출 가능할 때 저장)
  subscribers bigint not null default 0 check (subscribers >= 0),
  watch_hours numeric not null default 0 check (watch_hours >= 0),      -- 최근 1년 공개 시청시간(시간)
  shorts_views bigint not null default 0 check (shorts_views >= 0),     -- 최근 90일 쇼츠 조회수
  uploads_90d integer not null default 0 check (uploads_90d >= 0),      -- 최근 90일 업로드 수
  memo text,
  last_updated date not null default current_date,
  created_at timestamptz not null default now()
);

-- 7) 학습 보드 — 학원 주간 스케줄
create table if not exists public.academy_schedules (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  child_id uuid not null references public.family_members(id) on delete cascade,
  title text not null,                     -- 과목 · 학원명
  days text[] not null default '{}',       -- ['mon','tue','wed','thu','fri','sat','sun']
  time text,                               -- 'HH:MM'
  memo text,                               -- 장소 · 픽업 메모
  created_at timestamptz not null default now()
);

-- 7) 학습 보드 — 전화영어 · 전화국어 체크
create table if not exists public.phone_classes (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  child_id uuid not null references public.family_members(id) on delete cascade,
  kind text not null default 'english' check (kind in ('english', 'korean', 'other')),  -- 전화영어 / 전화국어 / 기타
  title text,                              -- 수업 이름(선택)
  days text[] not null default '{}',
  time text,
  memo text,                               -- 숙제 · 복습 한 줄
  done_date date,                          -- 오늘 완료 체크한 날짜 (오늘과 같으면 '오늘 완료')
  created_at timestamptz not null default now()
);

-- 7) 학습 보드 — 수학 진도표
create table if not exists public.math_progress (
  id uuid primary key default gen_random_uuid(),
  family_code text not null default 'our-family',
  child_id uuid not null references public.family_members(id) on delete cascade,
  book text not null,                      -- 교재 · 과정명
  units jsonb not null default '[]'::jsonb, -- [{ "id": "...", "title": "일차방정식", "done": false }, ...]
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 2. 조회를 빠르게 하는 인덱스
-- =====================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'family_members','messages','events','restaurant_polls','poll_options','poll_votes',
    'chores','game_tasks','youtube_channels','academy_schedules','phone_classes','math_progress'
  ] loop
    execute format('create index if not exists idx_%I_family_code on public.%I (family_code);', t, t);
  end loop;
end $$;

create index if not exists idx_messages_family_created on public.messages (family_code, created_at);
create index if not exists idx_events_family_date on public.events (family_code, date);
create index if not exists idx_poll_options_poll on public.poll_options (poll_id);
create index if not exists idx_poll_votes_poll on public.poll_votes (poll_id);
create index if not exists idx_chores_family_due on public.chores (family_code, due_date);

-- =====================================================================
-- 3. 행 수준 보안(RLS) — 프로토타입용 "가족끼리만 아는 마당" 정책
--    ⚠️ anon 키로 누구나 접근 가능하므로, 위 "보안 안내"를 꼭 읽어 주세요.
-- =====================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'family_members','messages','events','restaurant_polls','poll_options','poll_votes',
    'chores','game_tasks','youtube_channels','academy_schedules','phone_classes','math_progress'
  ] loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists "family_hub_anon_all" on public.%I;', t);
    execute format(
      'create policy "family_hub_anon_all" on public.%I for all to anon, authenticated using (true) with check (true);',
      t
    );
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated;', t);
  end loop;
end $$;

-- =====================================================================
-- 4. Realtime(실시간) 활성화 — 가족 폰끼리 바로바로 반영되게!
--    Supabase 의 supabase_realtime publication 에 12개 테이블을 추가해요.
-- =====================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'family_members','messages','events','restaurant_polls','poll_options','poll_votes',
    'chores','game_tasks','youtube_channels','academy_schedules','phone_classes','math_progress'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', t);
    end if;
  end loop;
end $$;

-- (참고) 전체 복제(REPLICA IDENTITY FULL)가 필요하면 아래 주석을 풀어 실행하세요.
-- 지금 어댑터는 기본값(PK + 새 행 전체)만으로 동작해요.
-- alter table public.messages replica identity full;
-- alter table public.events replica identity full;
-- alter table public.chores replica identity full;
-- alter table public.game_tasks replica identity full;
-- alter table public.youtube_channels replica identity full;
-- alter table public.poll_votes replica identity full;

-- =====================================================================
-- 4-1. 웹 푸시 구독 (앱을 닫아도 잠금화면 알림 — 무료 VAPID Web Push)
--    · 앱에서 ‘📲 푸시 알림 켜기’를 누른 기기가 자기 구독을 여기에 upsert 해요.
--    · 서버 함수(functions/api/push.js · POST /api/push)가 이 표를 읽어
--      ‘보낸 사람(member_id)이 아닌 기기’의 endpoint로만 푸시를 보내요.
-- =====================================================================
create table if not exists public.push_subscriptions (
  id text primary key,
  family_code text not null,
  member_id text,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_family_idx on public.push_subscriptions (family_code);

alter table public.push_subscriptions enable row level security;

drop policy if exists "family_hub_anon_all" on public.push_subscriptions;
create policy "family_hub_anon_all" on public.push_subscriptions
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.push_subscriptions to anon, authenticated;

-- =====================================================================
-- 4-2. 채팅 사진·파일 저장소 (Supabase Storage 버킷 chat-media · 무료 1GB)
--    · 공개(public) 버킷, 파일 1개 10MB 제한
--    · 경로: chat-media/{family_code}/{timestamp}-{rand}.{ext}
--    · 앱은 anon publishable 키를 쓰므로 anon 에 SELECT·INSERT·UPDATE·DELETE 정책을 열어 둡니다.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', true, 10485760, null)
on conflict (id) do update set public = true, file_size_limit = 10485760;

drop policy if exists "chat_media_anon_select" on storage.objects;
create policy "chat_media_anon_select" on storage.objects for select to anon, authenticated using (bucket_id = 'chat-media');

drop policy if exists "chat_media_anon_update" on storage.objects;
create policy "chat_media_anon_update" on storage.objects for update to anon, authenticated using (bucket_id = 'chat-media') with check (bucket_id = 'chat-media');

drop policy if exists "chat_media_anon_insert" on storage.objects;
create policy "chat_media_anon_insert" on storage.objects for insert to anon, authenticated with check (bucket_id = 'chat-media');

drop policy if exists "chat_media_anon_delete" on storage.objects;
create policy "chat_media_anon_delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'chat-media');

-- =====================================================================
-- 4-3. AI 일일 사용량 카운터 (우리 집 AI 한도 그래프 · /api/chat)
--    · 가족 모두가 오늘(태평양 자정 기준 = 한국 17:00, 서머타임 땐 16:00 리셋) 함께 쓰는 카운트
--    · 서버 함수(functions/api/chat.js)가 anon publishable 키로 읽고 +1 해요.
-- =====================================================================
create table if not exists public.ai_usage_daily (
  family_code text not null,
  quota_date text not null,
  count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (family_code, quota_date)
);

alter table public.ai_usage_daily enable row level security;

drop policy if exists "family_hub_anon_all" on public.ai_usage_daily;
create policy "family_hub_anon_all" on public.ai_usage_daily
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.ai_usage_daily to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_usage_daily'
  ) then
    alter publication supabase_realtime add table public.ai_usage_daily;
  end if;
end $$;

-- 오늘 카운트를 원자적으로 +1 하고 새 값을 돌려주는 함수 (POST /rest/v1/rpc/increment_ai_usage)
create or replace function public.increment_ai_usage(p_family_code text, p_quota_date text)
returns integer
language sql
security invoker
set search_path = public
as $$
  insert into public.ai_usage_daily (family_code, quota_date, count, updated_at)
  values (p_family_code, p_quota_date, 1, now())
  on conflict (family_code, quota_date)
  do update set count = public.ai_usage_daily.count + 1, updated_at = now()
  returning count;
$$;

grant execute on function public.increment_ai_usage(text, text) to anon, authenticated;

-- =====================================================================
-- 5. (선택) 예시 데이터 INSERT — 5인 가족 이름을 미리 넣고 싶을 때만 주석을 풀어 실행하세요.
--    ※ 앱은 "family_members 가 비어 있으면" 처음 열릴 때 기본 5인 가족(엄마·아빠·첫째·둘째·셋째)을
--      자동으로 넣어 줘요. 그래서 보통은 이 부분을 실행하지 않아도 됩니다!
--    ※ 아래 예시는 기본 family_code 'our-family' 기준이에요.
--      config.js 의 FAMILY_CODE 를 바꿨다면 그 값으로 바꿔서 실행하세요.
-- =====================================================================
/*
insert into public.family_members (family_code, name, emoji, color) values
  ('our-family', '엄마', '🌷', '#E8618C'),
  ('our-family', '아빠', '🧢', '#3B82F6'),
  ('our-family', '첫째', '🦊', '#F59E0B'),
  ('our-family', '둘째', '🐰', '#8B5CF6'),
  ('our-family', '셋째', '🐥', '#10B981');

-- 예시: 유튜브 채널 1개 (담당자 id 는 위에서 넣은 구성원 id 로 바꿔 주세요)
-- insert into public.youtube_channels
--   (family_code, owner_id, name, channel_url, subscribers, watch_hours, shorts_views, uploads_90d, memo, last_updated)
-- values
--   ('our-family', (select id from public.family_members where family_code='our-family' and name='아빠' limit 1),
--    '주말 낚시 일기', '@weekend_fishing', 410, 890, 3300000, 5, '쇼츠로 성장 중!', current_date);
*/

-- =====================================================================
-- 끝! 이제 config.js 에 SUPABASE_URL · SUPABASE_ANON_KEY · FAMILY_CODE 를 채우고
-- index.html 을 열어 보세요. (자세한 순서는 DEPLOY_GUIDE.md)
-- =====================================================================
