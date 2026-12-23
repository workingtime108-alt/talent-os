create table import_parts (
  import_id text not null,
  unit integer not null,
  slice integer not null,
  kind text not null,
  payload text not null,
  created_at timestamptz not null default now(),
  primary key (import_id, unit, slice)
);
create index import_parts_created on import_parts(created_at);
