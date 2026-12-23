-- Multi-user authentication & role-based sessions
create table if not exists app_users (
  id text primary key,
  username text not null unique,
  display_name text not null,
  email text not null default '',
  role text not null default 'recruiter' check (role in ('admin', 'recruiter', 'viewer')),
  password_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists app_sessions (
  token_hash text primary key,
  user_id text not null references app_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_sessions_user on app_sessions(user_id);
create index if not exists idx_app_sessions_expires on app_sessions(expires_at);
