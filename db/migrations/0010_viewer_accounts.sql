-- Viewer accounts: username signup without email, read-only access to the
-- owner's data. Existing rows keep full access because the new column starts
-- with default 'owner'; the default then flips to 'viewer' for new signups.
alter table public.users add column if not exists username text;
alter table public.users add column if not exists role text not null default 'owner';

alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check check (role in ('owner', 'viewer'));
alter table public.users alter column role set default 'viewer';

-- Signup no longer collects an email; old rows keep theirs.
alter table public.users alter column email drop not null;

create unique index if not exists users_username_key
  on public.users (lower(username))
  where username is not null;
