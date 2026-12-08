begin;
-- Local identity keys preserve every existing Auth-linked value. Portal subjects
-- are associated explicitly; emails never participate in authorization joins.
create table education_private.identities (
 id uuid primary key default gen_random_uuid(),
 legacy_auth_user_id uuid unique references auth.users(id) on delete restrict,
 portal_user_id uuid unique,
 issuer text not null default 'https://yvrrfedbaugqfgrvnmar.supabase.co/auth/v1'
   check (issuer='https://yvrrfedbaugqfgrvnmar.supabase.co/auth/v1'),
 created_at timestamptz not null default now()
);
alter table education_private.identities enable row level security;
revoke all on education_private.identities from public,anon,authenticated;
insert into education_private.identities(id,legacy_auth_user_id) select id,id from auth.users;

-- Keep the legacy column names for compatibility with the original UI and RPCs.
-- They now reference Education identity IDs, not necessarily local Auth users.
alter table public.education_employees drop constraint education_employees_auth_user_id_fkey,
 add constraint education_employees_identity_fkey foreign key(auth_user_id) references education_private.identities(id) on delete restrict;
alter table public.education_user_roles drop constraint education_user_roles_auth_user_id_fkey,
 add constraint education_user_roles_identity_fkey foreign key(auth_user_id) references education_private.identities(id) on delete restrict;
alter table public.education_role_audit drop constraint education_role_audit_target_auth_user_id_fkey,
 drop constraint education_role_audit_actor_auth_user_id_fkey,
 add constraint education_role_audit_target_identity_fkey foreign key(target_auth_user_id) references education_private.identities(id) on delete restrict,
 add constraint education_role_audit_actor_identity_fkey foreign key(actor_auth_user_id) references education_private.identities(id) on delete restrict;
alter table public.education_mark_history drop constraint education_mark_history_actor_auth_user_id_fkey,
 add constraint education_mark_history_identity_fkey foreign key(actor_auth_user_id) references education_private.identities(id) on delete restrict;

create table education_private.portal_link_audit (
 id uuid primary key default gen_random_uuid(),
 identity_id uuid not null references education_private.identities(id),
 portal_user_id uuid not null,
 created_at timestamptz not null default now()
);
alter table education_private.portal_link_audit enable row level security;
revoke all on education_private.portal_link_audit from public,anon,authenticated;

create function education_private.record_portal_link() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.portal_user_id is not null and (tg_op='INSERT' or old.portal_user_id is distinct from new.portal_user_id) then
  insert into education_private.portal_link_audit(identity_id,portal_user_id) values(new.id,new.portal_user_id);
 end if;
 return new;
end $$;
revoke all on function education_private.record_portal_link() from public,anon,authenticated;
create trigger record_portal_link after insert or update on education_private.identities
 for each row execute function education_private.record_portal_link();

-- New local Auth users remain compatible while the owner completes transition.
create function education_private.register_legacy_identity() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 insert into education_private.identities(id,legacy_auth_user_id) values(new.id,new.id);
 return new;
end $$;
revoke all on function education_private.register_legacy_identity() from public,anon,authenticated;
create trigger education_register_identity after insert on auth.users
 for each row execute function education_private.register_legacy_identity();

create function public.education_portal_dispatch(p_portal_user_id uuid,p_rpc text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; result jsonb; fn record; args_sql text:=''; k text; value text; i integer;
 old_sub text:=current_setting('request.jwt.claim.sub',true);
 old_claims text:=current_setting('request.jwt.claims',true);
begin
 if p_portal_user_id is null or p_args is null or jsonb_typeof(p_args)<>'object' then
  raise exception 'Invalid module request' using errcode='22023';
 end if;
 if p_rpc<>all(array['education_get_access','education_list_records','education_domain_list',
 'education_save_student_profile','education_create_class_session','education_save_student_attendance',
 'education_save_staff_attendance','education_assign_role','education_assign_teacher_location',
 'education_create_class','education_set_class_active','education_save_enrollment',
 'education_link_legacy_session','education_create_assessment','education_save_mark','education_portal_directory']) or p_rpc is null then
  raise exception 'Unknown module operation' using errcode='22023';
 end if;
 select id into actor from education_private.identities where portal_user_id=p_portal_user_id;
 if actor is null then
  if p_rpc<>'education_get_access' then raise exception 'Education access not assigned' using errcode='42501'; end if;
  insert into education_private.identities(portal_user_id) values(p_portal_user_id)
   on conflict(portal_user_id) do update set portal_user_id=excluded.portal_user_id returning id into actor;
 end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
 if p_rpc='education_portal_directory' then
  if not education_private.has_role('administrator') then raise exception 'Administrator required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('identity_id',x.id,'portal_user_id',x.portal_user_id,'roles',
    (select coalesce(jsonb_agg(r.role),'[]'::jsonb) from public.education_user_roles r where r.auth_user_id=x.id))), '[]'::jsonb)
   into result from (select id,portal_user_id from education_private.identities where portal_user_id is not null order by created_at desc limit 200) x;
 else
  -- Preserve operation-level checks in the owner's existing functions. Only
  -- these named functions can be dispatched; argument values are SQL literals.
  select p.oid,p.proargnames,p.proargtypes,p.pronargs,p.proretset into strict fn
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=p_rpc;
  for k in select jsonb_object_keys(p_args) loop
   if not k=any(coalesce(fn.proargnames,array[]::text[])) then raise exception 'Unexpected argument' using errcode='22023'; end if;
  end loop;
  if fn.pronargs>0 then
   for i in 0..fn.pronargs-1 loop
    k:=fn.proargnames[i+1];value:=p_args->>k;
    if not p_args ? k then
     if k='p_offset' then value:='0'; elsif k='p_limit' then value:='100'; end if;
    end if;
    args_sql:=args_sql || case when i=0 then '' else ',' end || format('%L::%s',value,fn.proargtypes[i]::regtype);
   end loop;
  end if;
  if fn.proretset then
   execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from public.%I(%s) t',p_rpc,args_sql) into result;
  else
   execute format('select to_jsonb(public.%I(%s))',p_rpc,args_sql) into result;
  end if;
  if p_rpc='education_get_access' then result:=result||jsonb_build_object('identity_id',actor); end if;
 end if;
 perform set_config('request.jwt.claim.sub',coalesce(old_sub,''),true);
 perform set_config('request.jwt.claims',coalesce(old_claims,''),true);
 return result;
end $$;
revoke all on function public.education_portal_dispatch(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.education_portal_dispatch(uuid,text,jsonb) to service_role;
comment on function public.education_portal_dispatch(uuid,text,jsonb) is
 'Service-only gateway. Caller must validate the Portal token and live session before supplying the verified subject. No role granted on registration.';
commit;
