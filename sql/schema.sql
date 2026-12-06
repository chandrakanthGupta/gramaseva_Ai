-- Smart Grama Seva Portal - Supabase Postgres Schema & Storage Setup
begin;

create table if not exists public.schemes (
    id text primary key,
    name_en text not null,
    name_te text not null,
    eligibility_en text not null,
    eligibility_te text not null,
    benefits_en text not null,
    benefits_te text not null,
    documents_en text not null,
    documents_te text not null,
    how_to_apply_en text not null,
    how_to_apply_te text not null,
    official_url text not null default '',
    min_age integer not null default 0 check (min_age >= 0),
    max_age integer not null default 125 check (max_age >= min_age),
    gender text not null default 'all',
    occupation text not null default 'all',
    max_income bigint check (max_income >= 0),
    state text not null default 'All India'
);

create table if not exists public.reports (
    id uuid primary key default gen_random_uuid(),
    category text not null check (category in ('garbage_dump', 'drainage', 'open_defecation', 'water_stagnation', 'other')),
    description text not null check (length(trim(description)) > 0),
    photo_url text not null default '',
    photo_path text not null unique,
    location text not null check (length(trim(location)) > 0),
    status text not null default 'Pending' check (status in ('Pending', 'Resolved')),
    created_at timestamptz not null default now()
);

create table if not exists public.scores (
    id uuid primary key default gen_random_uuid(),
    game text not null check (game in ('phishing', 'otp')),
    score integer not null check (score >= 0 and score <= 10),
    created_at timestamptz not null default now()
);

create index if not exists reports_newest on public.reports (created_at desc, id desc);
create index if not exists scores_newest on public.scores (created_at desc, id desc);

alter table public.schemes enable row level security;
alter table public.reports enable row level security;
alter table public.scores enable row level security;

revoke all on public.schemes, public.reports, public.scores from public, anon, authenticated;
grant select on public.schemes to service_role;
grant select, insert, update, delete on public.reports to service_role;
grant select, insert on public.scores to service_role;

-- Private storage bucket; backend issues expiring signed URLs when listing reports.
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', false)
on conflict (id) do update set public = excluded.public;

create table if not exists public.residents (
 id uuid primary key, username text not null unique, password_hash text,
 salt text, token_hash text unique, expires_at timestamptz,
 suspended boolean not null default false, reason text not null default ''
);
alter table public.residents alter column password_hash drop not null, alter column salt drop not null;
alter table public.residents add column if not exists phone text unique;
alter table public.residents enable row level security;
revoke all on public.residents from public, anon, authenticated;
grant select, insert, update on public.residents to service_role;
alter table public.reports add column if not exists resident_id uuid references public.residents(id);
alter table public.reports add column if not exists review_note text not null default '';
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check
 (status in ('Pending','Accepted','NeedsPhoto','SiteCheck','Resolved'));
create index if not exists resident_reports_by_date on public.reports(resident_id,created_at);
create or replace function public.check_resident_report() returns trigger
language plpgsql set search_path=public as $$
declare blocked boolean;
begin
 select suspended into strict blocked from public.residents where id=new.resident_id for update;
 if blocked then raise exception using errcode='P0001', message='reportSuspended'; end if;
 if tg_op='INSERT' and (select count(*) from public.reports where resident_id=new.resident_id
    and created_at >= (date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')) >=5
 then raise exception using errcode='P0001', message='dailyLimit'; end if;
 return new;
end $$;
drop trigger if exists enforce_resident_reports on public.reports;
create trigger enforce_resident_reports before insert or update of photo_path on public.reports
 for each row execute function public.check_resident_report();
commit;
