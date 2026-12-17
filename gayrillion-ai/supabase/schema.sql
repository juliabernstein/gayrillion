-- Run this once in Supabase SQL Editor.
create table if not exists public.gayrillion_answer_submissions (
  id bigint generated always as identity primary key,
  question_id text not null,
  canonical_answer text not null,
  submitted_answer text not null,
  created_at timestamptz not null default now()
);

create index if not exists gayrillion_answers_question_canonical_idx
  on public.gayrillion_answer_submissions (question_id, canonical_answer);

-- The service-role key calls this function from the Vercel API only.
create or replace function public.record_gayrillion_answer(
  p_question_id text,
  p_canonical_answer text,
  p_submitted_answer text
)
returns table(answer_count bigint, total_count bigint)
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.gayrillion_answer_submissions
    (question_id, canonical_answer, submitted_answer)
  values (p_question_id, p_canonical_answer, p_submitted_answer);

  return query
    select
      (select count(*) from public.gayrillion_answer_submissions
       where question_id = p_question_id and canonical_answer = p_canonical_answer),
      (select count(*) from public.gayrillion_answer_submissions
       where question_id = p_question_id);
end;
$$;

revoke all on function public.record_gayrillion_answer(text,text,text) from public, anon, authenticated;
grant execute on function public.record_gayrillion_answer(text,text,text) to service_role;

alter table public.gayrillion_answer_submissions enable row level security;
-- No public read/write policies: all writes happen server-side with service_role.
