-- Apply this migration once to an existing Supabase project.
begin;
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
