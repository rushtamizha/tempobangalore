-- Telegram alerts: a message to the owner and staff when a guest sends trip details or a booking request.

-- Keys for outside services that the owner enters in the admin, starting with the Telegram bot token (Admin →
-- Telegram alerts). Stored encrypted (AES-256-GCM with a key derived from the server's service role key,
-- see src/lib/security/secret-box.ts), so a database export alone doesn't reveal them. One row per key; deleting the
-- row turns that service off.
create table app_secrets (
  key text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  value_encrypted text not null check (char_length(value_encrypted) <= 2000),
  updated_by text check (char_length(updated_by) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger app_secrets_updated_at before update on app_secrets for each row execute function set_updated_at();
alter table app_secrets enable row level security;
alter table app_secrets force row level security;
revoke all on app_secrets from anon, authenticated;
comment on table app_secrets is 'Encrypted keys for outside services, entered in the admin. Server code only.';

-- The Telegram chats that get the alerts. A person connects in Admin → Telegram alerts: the link opens the business's bot,
-- they press Start, and their chat is saved here. `connect_nonce` is the part of the link they used, so the admin
-- page can tell who just connected. Removing a chat there deletes its row; removing the bot deletes them all.
create table telegram_chats (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null unique,
  name text not null check (char_length(name) between 1 and 120),
  username text check (char_length(username) <= 64),
  connect_nonce text check (char_length(connect_nonce) <= 16),
  last_sent_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index telegram_chats_nonce_idx on telegram_chats (connect_nonce);
create trigger telegram_chats_updated_at before update on telegram_chats for each row execute function set_updated_at();
alter table telegram_chats enable row level security;
alter table telegram_chats force row level security;
revoke all on telegram_chats from anon, authenticated;
comment on table telegram_chats is 'Telegram chats that get new enquiry and booking request alerts. Server code only.';
