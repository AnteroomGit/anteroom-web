-- Documents a director drops in before a call (profit and loss, ATO account,
-- and so on), and what the AI read from each one.
--
-- What is stored: a short plain-text summary of the figures the AI read, plus a
-- few facts about the file (its name, size, what it turned out to be, and the
-- dates it covers). The file itself is NOT kept anywhere.
--
-- Who can read a row:
--   * the director who added it, and
--   * the practitioner on that appointment.
-- Nobody can add, change or delete a row from a browser. The upload and remove
-- routes do that with the service role, after checking who is asking, which is
-- why there are no insert, update or delete policies below (and why those
-- rights are taken away as well, so a policy added by mistake later cannot
-- open them up).
--
-- The briefing built from these rows is saved on the appointment itself, in the
-- appointments.financial_report column that already exists in the schema. The
-- two add column lines below only make sure it is there, because it was added
-- by hand in some projects.
--
-- Safe to run twice. To undo it, run 2026-12-22_appointment_documents_rollback.sql.

alter table public.appointments add column if not exists financial_report jsonb;
alter table public.appointments add column if not exists financial_report_generated_at timestamptz;

create table if not exists public.appointment_documents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,

  -- received         counts towards the checklist
  -- outdated         read fine, but too old to tick a box; still used in the briefing, with a warning
  -- needs_attention  could not be used (unreadable, or not a document we ask for); never used
  status text not null check (status in ('received', 'outdated', 'needs_attention')),

  -- What the AI says the file is. The list is kept in lib/documents.js (DOCUMENT_TYPES).
  detected_type text not null check (detected_type in (
    'profit_and_loss', 'balance_sheet', 'aged_payables', 'aged_receivables',
    'ato_account', 'ato_notice', 'bas', 'super', 'bank_statement', 'other', 'unreadable'
  )),
  -- The checklist item it counts towards. Null when it counts towards none.
  item_key text check (item_key is null or char_length(item_key) <= 40),

  file_name text check (file_name is null or char_length(file_name) <= 200),
  file_kind text check (file_kind is null or file_kind in ('pdf', 'image', 'csv')),
  file_bytes integer check (file_bytes is null or file_bytes >= 0),
  -- A fingerprint of the file, so the same file added twice is read once.
  file_sha256 text check (file_sha256 is null or char_length(file_sha256) = 64),

  entity_name text check (entity_name is null or char_length(entity_name) <= 200),
  period_start date,
  period_end date,
  as_at date,

  -- One plain line for the director, for example
  -- "Profit and loss for Acme Pty Ltd, 1 Jan 2026 to 30 Nov 2026".
  note text check (note is null or char_length(note) <= 400),
  -- Short warnings, for example "Covers 3 months, not 12". A JSON list of text.
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array' and length(issues::text) <= 4000),
  -- What the AI read, as plain text. This is what the briefing is built from.
  digest text check (digest is null or char_length(digest) <= 12000)
);

create index if not exists appointment_documents_appointment_idx
  on public.appointment_documents (appointment_id, created_at);

-- The same file is only ever kept once per appointment.
create unique index if not exists appointment_documents_one_per_file
  on public.appointment_documents (appointment_id, file_sha256)
  where file_sha256 is not null;

alter table public.appointment_documents enable row level security;

drop policy if exists "Directors read their own documents" on public.appointment_documents;
create policy "Directors read their own documents"
  on public.appointment_documents for select
  using (auth.uid() = client_id);

drop policy if exists "Practitioners read documents on their appointments" on public.appointment_documents;
create policy "Practitioners read documents on their appointments"
  on public.appointment_documents for select
  using (
    exists (
      select 1 from public.appointments a
      where a.id = appointment_documents.appointment_id
        and a.practitioner_id = auth.uid()
    )
  );

revoke all on public.appointment_documents from anon;
revoke insert, update, delete on public.appointment_documents from authenticated;
