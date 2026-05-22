-- Enable UUID extension
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- Users profile table (extends Supabase auth.users)
create table public.users (
  id uuid references auth.users(id) on delete cascade primary key,
  name text,
  email text,
  phone text,
  linkedin_url text,
  "current_role" text,
  years_experience integer,
  skills text[] default '{}',
  target_roles text[] default '{}',
  career_switch boolean default false,
  salary_min integer,
  salary_max integer,
  locations text[] default '{}',
  master_resume_url text,
  cover_letter_template text,
  email_provider text check (email_provider in ('gmail', 'outlook')),
  email_oauth_token text,
  profile_data jsonb,
  onboarding_complete boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Jobs table
create table public.jobs (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  company text not null,
  company_logo_url text,
  location text not null,
  remote boolean default false,
  salary_min integer,
  salary_max integer,
  skills text[] default '{}',
  description text not null,
  source text not null,
  apply_method text not null check (apply_method in ('easy_apply', 'email', 'url')),
  apply_contact text,
  fetched_at timestamptz default now(),
  created_at timestamptz default now()
);

-- Swipes table
create table public.swipes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.users(id) on delete cascade not null,
  job_id uuid references public.jobs(id) on delete cascade not null,
  direction text not null check (direction in ('left', 'right')),
  created_at timestamptz default now(),
  unique(user_id, job_id)
);

-- Applications table
create table public.applications (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.users(id) on delete cascade not null,
  job_id uuid references public.jobs(id) on delete cascade not null,
  status text not null default 'applied'
    check (status in ('applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  tailored_resume_url text,
  tailored_cover_letter_url text,
  notes text,
  interview_at timestamptz,
  offer_deadline timestamptz,
  calendar_event_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Match cache table
create table public.match_cache (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.users(id) on delete cascade not null,
  job_id uuid references public.jobs(id) on delete cascade not null,
  score numeric(5,2) not null,
  why_blurb text not null,
  created_at timestamptz default now(),
  unique(user_id, job_id)
);

-- Indexes for performance
create index swipes_user_id_idx on public.swipes(user_id);
create index applications_user_id_idx on public.applications(user_id);
create index applications_status_idx on public.applications(status);
create index match_cache_user_id_idx on public.match_cache(user_id);
create index jobs_fetched_at_idx on public.jobs(fetched_at desc);

-- Row Level Security
alter table public.users enable row level security;
alter table public.jobs enable row level security;
alter table public.swipes enable row level security;
alter table public.applications enable row level security;
alter table public.match_cache enable row level security;

create policy "Users can view own profile" on public.users
  for select using (auth.uid() = id);
create policy "Users can update own profile" on public.users
  for update using (auth.uid() = id);
create policy "Users can insert own profile" on public.users
  for insert with check (auth.uid() = id);

create policy "Authenticated users can read jobs" on public.jobs
  for select using (auth.role() = 'authenticated');

create policy "Users can manage own swipes" on public.swipes
  for all using (auth.uid() = user_id);

create policy "Users can manage own applications" on public.applications
  for all using (auth.uid() = user_id);

create policy "Users can manage own match cache" on public.match_cache
  for all using (auth.uid() = user_id);

-- Auto-update updated_at trigger
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger users_updated_at
  before update on public.users
  for each row execute function update_updated_at();

create trigger applications_updated_at
  before update on public.applications
  for each row execute function update_updated_at();

-- Auto-create profile row on signup
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, email)
  values (new.id, new.email);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Storage: resumes bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('resumes', 'resumes', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Users can upload own resume" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can read own resume" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can update own resume" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'resumes' AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Unique constraint for job deduplication
ALTER TABLE public.jobs ADD CONSTRAINT jobs_title_company_unique UNIQUE (title, company);
