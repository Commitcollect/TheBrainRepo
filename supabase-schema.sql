-- ─────────────────────────────────────────────────────────
--  Run this in your Supabase project → SQL Editor
--  Supabase Dashboard → SQL Editor → New Query → Paste → Run
-- ─────────────────────────────────────────────────────────

-- Profiles table (extends Supabase auth.users)
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  full_name text,
  subjects jsonb default '[]'::jsonb,
  token_balance integer default 0,
  onboarding_complete boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Transactions table
create table if not exists public.transactions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  type text check (type in ('deposit', 'booking')) not null,
  amount integer not null,
  description text,
  booking_id uuid,
  created_at timestamptz default now()
);

-- Bookings table
create table if not exists public.bookings (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  tutor_id text not null,
  tutor_name text,
  tutor_email text,
  student_email text,
  student_name text,
  subject_id text not null,
  subject_name text,
  level text check (level in ('SL', 'HL')) not null,
  date text not null,
  time text not null,
  timezone text default 'UTC',
  duration_minutes integer default 60 check (duration_minutes > 0),
  tokens_spent integer not null,
  status text default 'confirmed',
  notification_status text default 'pending' check (notification_status in ('pending', 'processing', 'sent', 'failed')),
  notification_sent_at timestamptz,
  notification_error text,
  email_request_id text,
  created_at timestamptz default now()
);

alter table public.bookings add column if not exists tutor_email text;
alter table public.bookings add column if not exists student_email text;
alter table public.bookings add column if not exists student_name text;
alter table public.bookings add column if not exists subject_name text;
alter table public.bookings add column if not exists timezone text default 'UTC';
alter table public.bookings add column if not exists duration_minutes integer default 60;
alter table public.bookings add column if not exists notification_status text default 'pending';
alter table public.bookings add column if not exists notification_sent_at timestamptz;
alter table public.bookings add column if not exists notification_error text;
alter table public.bookings add column if not exists email_request_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bookings_notification_status_check'
  ) then
    alter table public.bookings
      add constraint bookings_notification_status_check
      check (notification_status in ('pending', 'processing', 'sent', 'failed'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bookings_duration_minutes_check'
  ) then
    alter table public.bookings
      add constraint bookings_duration_minutes_check
      check (duration_minutes > 0);
  end if;
end $$;

create unique index if not exists bookings_email_request_id_key
  on public.bookings (email_request_id)
  where email_request_id is not null;

-- Auto-create profile when a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name'
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security (RLS) — users can only see their own data
alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
alter table public.bookings enable row level security;

create policy "Users can view own profile"
  on public.profiles for select using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

create policy "Users can view own transactions"
  on public.transactions for select using (auth.uid() = user_id);

create policy "Users can insert own transactions"
  on public.transactions for insert with check (auth.uid() = user_id);

create policy "Users can view own bookings"
  on public.bookings for select using (auth.uid() = user_id);

create policy "Users can insert own bookings"
  on public.bookings for insert with check (auth.uid() = user_id);
