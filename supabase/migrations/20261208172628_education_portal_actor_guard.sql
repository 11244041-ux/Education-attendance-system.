begin;
-- A mapped identity must enter through the verified Portal bridge. Existing
-- unmapped local identities retain their access while the owner transitions.
create function education_private.portal_actor_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from education_private.identities i where i.id=auth.uid() and
  (i.portal_user_id is null or (
   nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'tcms_portal_verified'='true' and
   nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'tcms_portal_subject'=i.portal_user_id::text)));
$$;
revoke all on function education_private.portal_actor_allowed() from public,anon,authenticated;
create or replace function education_private.has_role(required_role text)
returns boolean language sql stable security definer set search_path='' as $$
 select education_private.portal_actor_allowed() and exists(select 1 from public.education_user_roles where auth_user_id=auth.uid() and role=required_role);
$$;
create or replace function education_private.require_access()
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not education_private.portal_actor_allowed() or not exists(select 1 from public.education_user_roles where auth_user_id=auth.uid()) then
  raise exception 'Education access has not been approved.' using errcode='42501';
 end if;
end $$;
create or replace function public.education_get_access()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare approved boolean;profile jsonb;roles jsonb;
begin
 if auth.uid() is null then raise exception 'Sign in is required.' using errcode='42501';end if;
 select coalesce(jsonb_agg(role order by role),'[]'::jsonb) into roles from public.education_user_roles
  where auth_user_id=auth.uid() and education_private.portal_actor_allowed();
 approved:=jsonb_array_length(roles)>0;
 if approved then select jsonb_build_object('id',id,'display_name',display_name) into profile from public.education_employees where auth_user_id=auth.uid();end if;
 return jsonb_build_object('allowed',approved,'employee',profile,'roles',roles);
end $$;
do $migration$
declare definition text;original text:='jsonb_build_object(''sub'',actor,''role'',''authenticated'')';
begin
 definition:=pg_get_functiondef('public.education_portal_dispatch(uuid,text,jsonb)'::regprocedure);
 if position(original in definition)=0 then raise exception 'Dispatcher differs from reviewed version';end if;
 execute replace(definition,original,'jsonb_build_object(''sub'',actor,''role'',''authenticated'',''tcms_portal_verified'',true,''tcms_portal_subject'',p_portal_user_id)');
end $migration$;
commit;
