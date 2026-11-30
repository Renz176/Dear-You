alter table public.messages
  add column if not exists note_color text not null default 'rose';

alter table public.messages
  drop constraint if exists messages_note_color_check;

alter table public.messages
  add constraint messages_note_color_check
  check (note_color in ('rose', 'lilac', 'peach', 'sage', 'sky', 'cream'));
