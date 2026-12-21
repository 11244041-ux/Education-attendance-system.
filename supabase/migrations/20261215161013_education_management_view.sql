-- Education project only. Only the trusted gateway can call this function.
-- Gives Portal "Top Management" users a read-only view of employees and staff
-- attendance. Copied from the live project, where it was applied on 2026-12-15.
create function public.education_management_view(p_portal_user_id uuid,p_rpc text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a jsonb; result jsonb; n integer; start_at integer;
begin
 if p_rpc not in ('education_get_access','education_list_records') or p_rpc is null then
   raise exception 'View only' using errcode='42501';
 end if;
 a:=public.education_portal_dispatch(p_portal_user_id,'education_get_access','{}');
 if p_rpc='education_get_access' then
   if (a->>'allowed')::boolean is true then return a; end if;
   return a || jsonb_build_object('allowed',true,'roles',jsonb_build_array('Top Management'),
     'employee',jsonb_build_object('display_name','Top Management','id',null));
 end if;
 if a->'roles' ? 'administrator' or (a->'roles' ? 'teacher' and p_args->>'p_resource'='employees') then
   return public.education_portal_dispatch(p_portal_user_id,p_rpc,p_args);
 end if;
 n:=coalesce((p_args->>'p_limit')::int,100);
 start_at:=coalesce((p_args->>'p_offset')::int,0);
 if n not between 1 and 500 or start_at<0 then raise exception 'Invalid page' using errcode='22023'; end if;
 case p_args->>'p_resource'
 when 'employees' then
   select jsonb_agg(to_jsonb(r)) into result from (
     select id,display_name from public.education_employees order by id limit n offset start_at) r;
 when 'staff_attendance' then
   select jsonb_agg(to_jsonb(r)) into result from (
     select id,employee_id,attendance_date,status from public.education_staff_attendance order by attendance_date,id limit n offset start_at) r;
 else
   return public.education_portal_dispatch(p_portal_user_id,p_rpc,p_args);
 end case;
 return coalesce(result,'[]'::jsonb);
end $$;
revoke all on function public.education_management_view(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.education_management_view(uuid,text,jsonb) to service_role;
