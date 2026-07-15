-- ============================================================
-- AI Stock Analyst — Supabase PostgreSQL schema
-- Run this in: Supabase Dashboard > SQL Editor > New query
-- ============================================================

-- 1) Main table
create table if not exists public.stock_analysis (
  id                bigserial primary key,
  symbol            varchar(20)  not null,
  company_name      varchar(100) not null,
  language          varchar(10)  not null check (language in ('ko', 'en')),
  ai_report         jsonb        not null,
  technical_data    jsonb,                       -- NEW: frozen price/MAs/crosses snapshot (null if fetch failed)
  investment_score  integer      not null check (investment_score between 0 and 100),
  created_at        timestamptz  not null default now()
);

-- 2) Add the new column if you ran the v1 schema before (safe no-op on fresh DBs).
alter table public.stock_analysis
  add column if not exists technical_data jsonb;

-- 3) Indexes for fast lookup
create index if not exists idx_stock_analysis_symbol_lang_created
  on public.stock_analysis (symbol, language, created_at desc);

create index if not exists idx_stock_analysis_created_at
  on public.stock_analysis (created_at desc);

-- 4) Row Level Security
alter table public.stock_analysis enable row level security;

-- Public read-only access (anyone can see reports; nobody can write from the client)
drop policy if exists "public read" on public.stock_analysis;
create policy "public read"
  on public.stock_analysis
  for select
  using (true);

-- No insert/update/delete policies — only the service role key can write,
-- and the service role bypasses RLS by design.

-- ============================================================
-- Migration helper for existing deployments (v1 → v2)
-- ============================================================
-- If you already have rows in v1 (without technical_data), the new code
-- gracefully handles technical_data IS NULL and skips the chart section.
-- To backfill old rows from the LLM's text alone, you can re-trigger
-- analysis by deleting those rows:
--   delete from public.stock_analysis where technical_data is null;

-- ============================================================
-- Verification queries (run after seeding)
-- ============================================================
-- select symbol, language, count(*),
--        count(technical_data) as with_tech
--   from public.stock_analysis
--  group by 1,2 order by 1,2;
