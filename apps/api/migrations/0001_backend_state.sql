create table if not exists usage_events (
  id text not null,
  session_id text not null,
  event_name text not null,
  occurred_at text not null,
  primary key (id)
);

create index if not exists usage_events_session_id_idx
  on usage_events (session_id);

create index if not exists usage_events_occurred_at_idx
  on usage_events (occurred_at);

create table if not exists backend_jobs (
  id text not null,
  kind text not null,
  status text not null,
  message text,
  created_at text not null,
  updated_at text not null,
  primary key (id)
);

create index if not exists backend_jobs_status_idx
  on backend_jobs (status);

create index if not exists backend_jobs_updated_at_idx
  on backend_jobs (updated_at);
