alter table public.squad_members
add column if not exists multiplier numeric not null default 1;

update public.squad_members
set multiplier = case leadership_role::text
  when 'CAPTAIN' then 2
  when 'VICE_CAPTAIN' then 1.5
  when 'IGL' then 2
  else 1
end;

alter table public.squad_members
  drop constraint if exists squad_members_multiplier_check;

alter table public.squad_members
  add constraint squad_members_multiplier_check check (multiplier > 0);
