-- Keep the previously cleared public message removed if this migration is replayed.
delete from public.messages
where id = '06824599-c390-43e6-bebe-da4e71c42a2b';
