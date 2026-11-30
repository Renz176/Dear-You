alter table public.messages
  add column if not exists note_font text not null default 'classic';

alter table public.messages
  drop constraint if exists messages_note_font_check;

alter table public.messages
  add constraint messages_note_font_check
  check (note_font in ('classic', 'handwritten', 'typewriter'));

alter table public.messages
  add column if not exists note_alignment text not null default 'left';

alter table public.messages
  drop constraint if exists messages_note_alignment_check;

alter table public.messages
  add constraint messages_note_alignment_check
  check (note_alignment in ('left', 'center', 'right'));
