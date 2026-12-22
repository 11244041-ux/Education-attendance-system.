-- Requires 20261222120000_education_submodules.sql. Deploy together with the
-- portal-assignment and portal-bridge functions and the matching web files.
--
-- Portal access requests. When the Portal System Owner adds a person to
-- Education, the Portal sends an access request here. A pending request grants
-- no rights. An Education administrator approves it with a role and submodule,
-- or rejects it. Nobody decides their own request, and approval reuses
-- education_assign_role, so the submodule and self-approval rules still apply.
begin;

create table education_private.access_requests (
  id uuid primary key default gen_random_uuid(),
  identity_id uuid not null unique references education_private.identities(id),
  portal_user_id uuid not null,
  display_label text check (display_label is null or char_length(btrim(display_label)) between 1 and 120),
  requested_by uuid,
  requested_at timestamptz not null default now(),
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  decided_by uuid references education_private.identities(id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  check ((status='PENDING') = (decided_at is null))
);
comment on table education_private.access_requests is
  'One row per Portal account sent to Education. PENDING grants nothing. Only the Portal assignment function creates rows.';
comment on column education_private.access_requests.display_label is
  'Name shown by the Portal when the request was sent, so administrators recognise the person. No email is stored.';
alter table education_private.access_requests enable row level security;
revoke all on education_private.access_requests from public,anon,authenticated;

-- Called only by the portal-assignment Edge Function (service role) after the
-- Portal has confirmed that its System Owner assigned this account.
create function public.education_register_portal_request(p_portal_user_id uuid,p_display_label text,p_requested_by uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; current_status text; label text:=nullif(left(btrim(coalesce(p_display_label,'')),120),'');
begin
 if p_portal_user_id is null then raise exception 'Invalid module request' using errcode='22023'; end if;
 insert into education_private.identities(portal_user_id) values(p_portal_user_id)
  on conflict(portal_user_id) do update set portal_user_id=excluded.portal_user_id returning id into actor;
 if exists(select 1 from public.education_user_roles where auth_user_id=actor) then
  -- Already approved earlier: record the request as approved, change nothing.
  insert into education_private.access_requests(identity_id,portal_user_id,display_label,requested_by,status,decided_at)
   values(actor,p_portal_user_id,label,p_requested_by,'APPROVED',now())
   on conflict(identity_id) do update set display_label=coalesce(excluded.display_label,access_requests.display_label);
  return jsonb_build_object('status','approved','identity_id',actor);
 end if;
 select status into current_status from education_private.access_requests where identity_id=actor for update;
 if current_status is null then
  insert into education_private.access_requests(identity_id,portal_user_id,display_label,requested_by)
   values(actor,p_portal_user_id,label,p_requested_by);
 elsif current_status<>'PENDING' then
  -- Sent again after a rejection or after roles were removed: ask again.
  update education_private.access_requests set status='PENDING',requested_at=now(),requested_by=p_requested_by,
   display_label=coalesce(label,display_label),decided_by=null,decided_at=null,decision_note=null where identity_id=actor;
 else
  update education_private.access_requests set display_label=coalesce(label,display_label) where identity_id=actor;
 end if;
 return jsonb_build_object('status','pending','identity_id',actor);
end $$;

-- Pending requests first, then the 100 most recent decisions.
create function public.education_list_access_requests()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform education_private.require_access();
 if not education_private.has_role('administrator') then raise exception 'Administrator role required.' using errcode='42501'; end if;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.status<>'PENDING',r.sort_at desc),'[]'::jsonb) into result from (
  select q.id,q.identity_id,q.display_label,q.requested_at,q.status,q.decided_at,q.decision_note,
   coalesce(q.decided_at,q.requested_at) as sort_at,(q.identity_id=auth.uid()) as own_request,
   (select e.display_name from public.education_employees e where e.auth_user_id=q.decided_by) as decided_by_name
  from education_private.access_requests q
  where q.status='PENDING' or q.id in (select id from education_private.access_requests where status<>'PENDING'
   order by decided_at desc limit 100)) r;
 return result;
end $$;

create function public.education_decide_access_request(p_request_id uuid,p_approve boolean,p_role text default null,
 p_submodule text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare request education_private.access_requests; granted jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(20261027,2);
 perform education_private.require_access();
 if not education_private.has_role('administrator') then raise exception 'Administrator role required.' using errcode='42501'; end if;
 if p_request_id is null or p_approve is null or char_length(coalesce(p_note,''))>300 then
  raise exception 'Choose a request and a decision.' using errcode='22023'; end if;
 select * into request from education_private.access_requests where id=p_request_id for update;
 if not found then raise exception 'Request not found.' using errcode='22023'; end if;
 if request.identity_id=auth.uid() then
  raise exception 'You cannot decide your own access request. Ask another administrator.' using errcode='23514'; end if;
 if request.status<>'PENDING' then raise exception 'This request has already been decided. Refresh the list.' using errcode='40001'; end if;
 if p_approve then
  if p_role is null then raise exception 'Choose the role to approve.' using errcode='22023'; end if;
  -- Same checks as a direct grant: right submodule, never one's own access.
  granted:=public.education_assign_role(request.identity_id,p_role,true,p_submodule);
  if request.display_label is not null then
   update public.education_employees set display_name=request.display_label
    where auth_user_id=request.identity_id and display_name='Education staff';
  end if;
 end if;
 update education_private.access_requests set status=case when p_approve then 'APPROVED' else 'REJECTED' end,
  decided_by=auth.uid(),decided_at=now(),decision_note=nullif(btrim(coalesce(p_note,'')),'') where id=p_request_id;
 return jsonb_build_object('id',p_request_id,'status',case when p_approve then 'APPROVED' else 'REJECTED' end,'role',p_role,'submodule_code',p_submodule);
end $$;

-- The person sees why they cannot enter yet.
create or replace function public.education_get_access()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare approved boolean;profile jsonb;roles jsonb;submodules jsonb;request text;
begin
 if auth.uid() is null then raise exception 'Sign in is required.' using errcode='42501';end if;
 select coalesce(jsonb_agg(distinct role order by role),'[]'::jsonb) into roles from public.education_user_roles
  where auth_user_id=auth.uid() and education_private.portal_actor_allowed();
 select coalesce(jsonb_agg(jsonb_build_object('code',s.code,'name',s.name,'roles',r.roles) order by s.sort_order),'[]'::jsonb) into submodules
  from public.education_submodules s join (select submodule_code,jsonb_agg(role order by role) as roles from public.education_user_roles
   where auth_user_id=auth.uid() and submodule_code is not null and education_private.portal_actor_allowed() group by submodule_code) r on r.submodule_code=s.code;
 approved:=jsonb_array_length(roles)>0;
 if approved then select jsonb_build_object('id',id,'display_name',display_name) into profile from public.education_employees where auth_user_id=auth.uid();end if;
 select lower(status) into request from education_private.access_requests where identity_id=auth.uid() and education_private.portal_actor_allowed();
 return jsonb_build_object('allowed',approved,'employee',profile,'roles',roles,'submodules',submodules,'request_status',request);
end $$;

-- Dispatcher: allow the two administrator operations. Registration is not
-- dispatchable; only the assignment function may call it.
do $migration$
declare definition text; last_operation text:='''education_save_activity''])';
begin
 definition:=pg_get_functiondef('public.education_portal_dispatch(uuid,text,jsonb)'::regprocedure);
 if position(last_operation in definition)=0 then raise exception 'Dispatcher differs from reviewed version'; end if;
 definition:=replace(definition,last_operation,'''education_save_activity'',''education_list_access_requests'',''education_decide_access_request''])');
 execute definition;
end $migration$;

revoke all on function public.education_register_portal_request(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.education_register_portal_request(uuid,text,uuid) to service_role;
revoke all on function public.education_list_access_requests() from public,anon,authenticated;
grant execute on function public.education_list_access_requests() to authenticated;
revoke all on function public.education_decide_access_request(uuid,boolean,text,text,text) from public,anon,authenticated;
grant execute on function public.education_decide_access_request(uuid,boolean,text,text,text) to authenticated;
revoke all on all functions in schema education_private from public,anon,authenticated;

-- People already sent by the Portal (identities with a Portal link) who have no
-- role yet become pending requests, so administrators can see them. Nothing is granted.
insert into education_private.access_requests(identity_id,portal_user_id,requested_at)
 select i.id,i.portal_user_id,i.created_at from education_private.identities i
 where i.portal_user_id is not null and not exists(select 1 from public.education_user_roles u where u.auth_user_id=i.id);
commit;
