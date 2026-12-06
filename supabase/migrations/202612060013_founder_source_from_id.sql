-- A founder's source is the prefix of its source_id ("peakxv:asha-rao"); YC ids are plain numbers.
-- Setting it here means no writer can mislabel one.

update public.startup_founders set source = split_part(source_id, ':', 1) where source_id ~ '^(peakxv|stellaris|site):' and source <> split_part(source_id, ':', 1);

create function public.founder_source() returns trigger language plpgsql as $$
begin
  new.source := case when new.source_id ~ '^(peakxv|stellaris|site):' then split_part(new.source_id, ':', 1) else 'yc' end;
  return new;
end;
$$;
create trigger founder_source before insert or update of source_id on public.startup_founders for each row execute function public.founder_source();
