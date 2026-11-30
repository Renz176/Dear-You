alter table public.messages
  add column if not exists note_decoration text not null default 'none';

alter table public.messages
  drop constraint if exists messages_note_decoration_check;

alter table public.messages
  add constraint messages_note_decoration_check
  check (note_decoration in (
    'none', 'heart', 'flower', 'sparkle', 'butterfly', 'envelope', 'star',
    'moon', 'sun', 'cloud', 'leaf', 'tulip', 'ribbon'
  ));
