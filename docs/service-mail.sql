-- Povolí evidenciu servisných výziev. Spustiť raz v Supabase SQL Editore pred nasadením funkcie google-calendar.
alter table public.servis_google_messages drop constraint if exists servis_google_messages_kind_check;
alter table public.servis_google_messages add constraint servis_google_messages_kind_check
 check (kind in ('invitation','three_days','service_due'));
