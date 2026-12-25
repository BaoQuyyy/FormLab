-- ============================================================================
-- FormLab PT — Supabase Postgres Schema & RLS Policies (v2.0 HARDENED)
-- Matches REQUIREMENTS.md v1.2-locked:
--   • Strictly numeric sync (reps, angles, scores, flags) — NO raw video storage
--   • Dual-role B2B: 'pt' (coach) <-> 'client' (athlete) via secure invite RPC
--   • Offline-first idempotency keys (client_event_id) prevent duplicate sets
--   • Security hardened: immutable role, safe SECURITY DEFINER search_path,
--     explicit consent audit trail (Law 91/2025/QH15, VN)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'client' check (role in ('client', 'pt')),
  display_name text not null,
  locale text not null default 'vi' check (locale in ('vi', 'en')),
  consent_version text,
  consent_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent users from self-escalating role from 'client' to 'pt'
create or replace function public.prevent_role_self_escalation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.role() = 'authenticated' then
    raise exception 'Role cannot be changed by authenticated client.';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_change on public.profiles;
create trigger trg_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- Auto-create profile row on signup (defaults safely to 'client')
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, display_name, locale)
  values (
    new.id,
    'client',
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), 'Athlete'),
    case when (new.raw_user_meta_data->>'locale') = 'en' then 'en' else 'vi' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. PT <-> Client relationship (supports invite code onboarding)
create table if not exists public.pt_client_links (
  id uuid primary key default gen_random_uuid(),
  pt_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid references public.profiles(id) on delete cascade,
  invite_code text not null unique,
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  constraint chk_active_has_client check (status <> 'active' or client_id is not null)
);

create index if not exists idx_links_pt on public.pt_client_links(pt_id);
create index if not exists idx_links_client on public.pt_client_links(client_id);

-- 3. Exercise catalog (MVP 4 locked lifts)
create table if not exists public.exercises (
  slug text primary key check (slug in ('squat', 'deadlift', 'bench', 'pullup')),
  name_en text not null,
  name_vi text not null,
  recommended_camera text not null,
  is_simplified_check boolean not null default false
);

insert into public.exercises (slug, name_en, name_vi, recommended_camera, is_simplified_check)
values
  ('squat', 'Squat', 'Squat', '90° sagittal (hip height)', false),
  ('deadlift', 'Deadlift', 'Deadlift', '90° sagittal (full ROM)', false),
  ('bench', 'Bench Press', 'Bench Press', 'Limited view (occlusion-prone)', true),
  ('pullup', 'Pull-up', 'Pull-up', '0° frontal (chest height)', false)
on conflict (slug) do nothing;

-- 4. Workout plan items assigned by PT (or self-created by client)
create table if not exists public.workout_plan_items (
  id uuid primary key default gen_random_uuid(),
  client_event_id uuid unique, -- offline idempotency key
  client_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  exercise_slug text not null references public.exercises(slug),
  target_sets int not null check (target_sets between 1 and 20),
  target_reps int not null check (target_reps between 1 and 100),
  coaching_cue text,
  scheduled_date date,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_plan_client on public.workout_plan_items(client_id, scheduled_date desc);

-- 5. Logged workout sets (STRICTLY NUMERIC — no video URL / raw bytes column)
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  client_event_id uuid not null unique, -- prevents duplicates on offline sync retries
  client_id uuid not null references public.profiles(id) on delete cascade,
  exercise_slug text not null references public.exercises(slug),
  source_mode text not null check (source_mode in ('live_camera', 'local_video', 'manual')),
  load_kg numeric(6,2) not null default 0 check (load_kg >= 0),
  rep_count int not null check (rep_count >= 0),
  avg_form_score int not null check (avg_form_score between 0 and 100),
  min_visibility numeric(3,2) check (min_visibility between 0 and 1),
  error_flags jsonb not null default '[]'::jsonb,
  client_note text,
  recorded_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);

create index if not exists idx_sets_client_time on public.workout_sets(client_id, recorded_at desc);

-- 6. Per-rep breakdown (optional detailed numeric telemetry)
create table if not exists public.rep_metrics (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.workout_sets(id) on delete cascade,
  rep_index int not null check (rep_index >= 1),
  primary_angle_min numeric(5,2),
  primary_angle_max numeric(5,2),
  torso_lean_max numeric(5,2),
  rep_score int not null check (rep_score between 0 and 100),
  error_code text,
  duration_ms int check (duration_ms >= 0),
  unique (set_id, rep_index)
);

-- ============================================================================
-- SECURE HELPER FUNCTIONS (pinned search_path)
-- ============================================================================
create or replace function public.is_active_pt_of(target_client uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.pt_client_links
    where pt_id = auth.uid()
      and client_id = target_client
      and status = 'active'
  );
$$;

-- Safe RPC for client to accept an invite code without exposing pending rows
create or replace function public.accept_pt_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_link_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.pt_client_links
  set client_id = auth.uid(),
      status = 'active',
      accepted_at = now()
  where invite_code = upper(trim(p_code))
    and status = 'pending'
    and client_id is null
    and expires_at > now()
    and pt_id <> auth.uid()
  returning id into v_link_id;

  if v_link_id is null then
    raise exception 'Invalid, expired, or already-used invite code';
  end if;

  return v_link_id;
end;
$$;

revoke all on function public.accept_pt_invite(text) from public;
grant execute on function public.accept_pt_invite(text) to authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.pt_client_links enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_plan_items enable row level security;
alter table public.workout_sets enable row level security;
alter table public.rep_metrics enable row level security;

-- Exercises: readable by all authenticated users
create policy "exercises_read_all" on public.exercises
  for select to authenticated using (true);

-- Profiles
create policy "profiles_select_self_or_linked" on public.profiles
  for select using (
    id = auth.uid()
    or public.is_active_pt_of(id)
    or exists (
      select 1 from public.pt_client_links
      where client_id = auth.uid() and pt_id = profiles.id and status = 'active'
    )
  );

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Links
create policy "links_pt_manage" on public.pt_client_links
  for all using (pt_id = auth.uid()) with check (pt_id = auth.uid());

create policy "links_client_select" on public.pt_client_links
  for select using (client_id = auth.uid());

create policy "links_client_revoke" on public.pt_client_links
  for update using (client_id = auth.uid() and status = 'active')
  with check (client_id = auth.uid() and status = 'revoked');

-- Workout Plan Items: Client owns; linked PT can read/insert/update/delete items they assigned
create policy "plan_client_rw" on public.workout_plan_items
  for all using (client_id = auth.uid()) with check (client_id = auth.uid());

create policy "plan_pt_read" on public.workout_plan_items
  for select using (public.is_active_pt_of(client_id));

create policy "plan_pt_insert" on public.workout_plan_items
  for insert with check (public.is_active_pt_of(client_id) and assigned_by = auth.uid());

create policy "plan_pt_update" on public.workout_plan_items
  for update using (public.is_active_pt_of(client_id) and assigned_by = auth.uid())
  with check (public.is_active_pt_of(client_id) and assigned_by = auth.uid());

create policy "plan_pt_delete" on public.workout_plan_items
  for delete using (public.is_active_pt_of(client_id) and assigned_by = auth.uid());

-- Workout Sets: Client full CRUD on own; active PT read-only
create policy "sets_client_rw" on public.workout_sets
  for all using (client_id = auth.uid()) with check (client_id = auth.uid());

create policy "sets_pt_read" on public.workout_sets
  for select using (public.is_active_pt_of(client_id));

-- Rep Metrics: inherit ownership via workout_sets (with explicit WITH CHECK)
create policy "rep_client_rw" on public.rep_metrics
  for all
  using (exists (select 1 from public.workout_sets s where s.id = rep_metrics.set_id and s.client_id = auth.uid()))
  with check (exists (select 1 from public.workout_sets s where s.id = rep_metrics.set_id and s.client_id = auth.uid()));

create policy "rep_pt_read" on public.rep_metrics
  for select using (
    exists (select 1 from public.workout_sets s where s.id = rep_metrics.set_id and public.is_active_pt_of(s.client_id))
  );