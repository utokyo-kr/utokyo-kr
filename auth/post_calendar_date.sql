-- =========================================================
--  게시글을 손으로 고른 날짜에 달력(캘린더)에 올립니다.
--
--   글쓰기 · 글 수정 화면의 「📅 캘린더에 올리기」 에서 고른 날이
--   여기에 담깁니다. 지난 날짜도 그대로 달력에 실립니다.
--
--   · cal_date 가 비어 있으면 — 예전처럼 제목·본문의 날짜를 스스로 읽습니다.
--   · cal_date 가 있으면     — 게시판 갈래·글 올린 날과 상관없이 그날에 실립니다.
--
--   실행 : Supabase 대시보드 -> SQL Editor -> 붙여넣기 -> Run
--   ※ 여러 번 실행해도 안전합니다.
--   ※ 「저장하고 앨범 만들기」 단추는 auth/post_album_link.sql 의
--     album_key · album_cat 칸을 씁니다. 아직 안 돌리셨으면 함께 돌려 주세요.
-- =========================================================

alter table public.posts add column if not exists cal_date date;
alter table public.posts add column if not exists cal_time text;

comment on column public.posts.cal_date is '달력에 올릴 날 (글쓴이가 고른 것 — 비어 있으면 글에서 날짜를 읽음)';
comment on column public.posts.cal_time is '그날의 시각 (예: 18:30, 적지 않아도 됨)';

create index if not exists posts_cal_date_idx on public.posts (cal_date)
  where cal_date is not null;

-- 앨범 잇기 칸도 함께 (이미 있으면 그대로 둡니다)
alter table public.posts add column if not exists album_key text;
alter table public.posts add column if not exists album_cat text;

-- 홈페이지가 새 칸을 바로 알아보도록
notify pgrst, 'reload schema';


-- ── 확인 ──
select id, left(title, 40) as "글", cal_date as "달력 날짜", cal_time as "시각"
  from public.posts
 where cal_date is not null
 order by cal_date desc
 limit 20;
