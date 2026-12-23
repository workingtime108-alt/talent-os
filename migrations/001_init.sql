create table roles (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  level text not null default '',
  team text not null default '',
  location text not null default '',
  track text not null default 'lateral' check (track in ('lateral','campus')),
  ctc text not null default '',
  min_exp double precision not null default 0,
  max_exp double precision not null default 0,
  education text not null default '',
  overview text not null default '',
  responsibilities jsonb not null default '[]',
  must_have jsonb not null default '[]',
  good_to_have jsonb not null default '[]',
  status text not null default 'Open',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table candidates (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  email text not null default '',
  phone text not null default '',
  role_id text references roles(id) on delete set null,
  track text not null default 'lateral' check (track in ('lateral','campus')),
  college text not null default '',
  college_tier text not null default '',
  source text not null default '',
  origin text not null default 'manual',
  in_pipeline boolean not null default false,
  stage text not null default 'Applied'
    check (stage in ('Applied','Assessment','Shortlisted','Interview Rounds','Offered','Accepted','Joined')),
  decision text not null default 'New' check (decision in ('New','Shortlisted','Hold','Rejected')),
  current_company text not null default '',
  current_title text not null default '',
  experience double precision not null default 0,
  ctc text not null default '',
  expected_ctc text not null default '',
  notice_period text not null default '',
  location text not null default '',
  skills jsonb not null default '[]',
  profile_url text not null default '',
  resume_url text not null default '',
  resume_text text not null default '',
  notes text not null default '',
  score integer,
  analysis jsonb,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index candidates_role on candidates(role_id);

create table resume_files (
  candidate_id text primary key references candidates(id) on delete cascade,
  filename text not null,
  mime text not null,
  data bytea not null
);

create table outreach (
  id text primary key default gen_random_uuid()::text,
  candidate_id text references candidates(id) on delete cascade,
  role_id text references roles(id) on delete set null,
  candidate_name text not null default '',
  role_title text not null default '',
  channel text not null,
  stage text not null,
  tone text not null,
  subject text not null default '',
  body text not null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index outreach_candidate on outreach(candidate_id);

create table scorecards (
  id text primary key default gen_random_uuid()::text,
  candidate_id text references candidates(id) on delete cascade,
  role_id text references roles(id) on delete set null,
  candidate_name text not null default '',
  role_title text not null default '',
  round text not null,
  interviewer text not null default '',
  kit jsonb not null default '{}',
  ratings jsonb not null default '{}',
  notes text not null default '',
  overall double precision not null default 0,
  recommendation text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index scorecards_candidate on scorecards(candidate_id);

create table interviews (
  id text primary key default gen_random_uuid()::text,
  candidate_id text references candidates(id) on delete cascade,
  role_id text references roles(id) on delete set null,
  round text not null,
  starts_at timestamptz not null,
  duration integer not null default 45,
  interviewer text not null default '',
  meeting_link text not null default '',
  resume_link text not null default '',
  status text not null default 'Scheduled',
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index interviews_candidate on interviews(candidate_id);

create table settings (key text primary key, value text not null default '');
create table ai_usage (day date primary key default current_date, calls integer not null default 0);
