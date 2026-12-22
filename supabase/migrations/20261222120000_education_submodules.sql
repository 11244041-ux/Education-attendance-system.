-- Requires every earlier migration. Deploy together with portal-bridge
-- (new operation names) and then the matching web files.
-- Education becomes three submodules: School Education, Vocational Training and
-- Activities. Every administrator, teacher and person-in-charge role belongs to
-- one submodule. Existing classes, enrollments, attendance and marks are not
-- changed. Existing role holders keep exactly the reach they have today.
begin;

-- 1. Submodules and programs ------------------------------------------------
create table public.education_submodules (
  code text primary key check (code in ('SCHOOL','VOCATIONAL','ACTIVITIES')),
  name text not null unique,
  sort_order integer not null unique
);
insert into public.education_submodules values
 ('SCHOOL','School Education',1),('VOCATIONAL','Vocational Training',2),('ACTIVITIES','Activities',3);

alter table public.education_programs drop constraint education_programs_code_check;
alter table public.education_programs add column submodule_code text references public.education_submodules(code);
update public.education_programs set submodule_code=case code when 'CRAM' then 'SCHOOL' else 'VOCATIONAL' end;
alter table public.education_programs alter column submodule_code set not null;
alter table public.education_programs add constraint education_programs_code_check
  check (code ~ '^[A-Z][A-Z_]{1,39}$' and submodule_code in ('SCHOOL','VOCATIONAL')
    and (code='VOCATIONAL')=(submodule_code='VOCATIONAL'));
insert into public.education_programs(code,name,submodule_code) values ('LITERACY','Literacy','SCHOOL');

-- Vocational subjects and classes need a course; Cram classes need a grade and
-- shift; any other School program (Literacy today) has neither.
alter table public.education_subjects drop constraint education_subjects_check;
alter table public.education_subjects add constraint education_subjects_check
  check ((program_code='VOCATIONAL')=(course_id is not null));
alter table public.education_classes drop constraint education_classes_check;
alter table public.education_classes add constraint education_classes_check check (
  (program_code='VOCATIONAL' and course_id is not null and grade_level is null and shift is null)
  or (program_code='CRAM' and course_id is null and grade_level is not null and grade_level between 1 and 8
    and shift is not null and shift in ('MORNING','AFTERNOON'))
  or (program_code not in ('VOCATIONAL','CRAM') and course_id is null and grade_level is null and shift is null));
insert into public.education_subjects(program_code,name) values ('LITERACY','Literacy');

-- 2. Roles belong to a submodule --------------------------------------------
insert into public.education_roles values ('pic','Person in charge');
alter table public.education_role_audit add column submodule_code text references public.education_submodules(code);
alter table public.education_user_roles disable trigger user;
alter table public.education_user_roles add column submodule_code text references public.education_submodules(code);
alter table public.education_user_roles drop constraint education_user_roles_pkey;
with expanded as (
  insert into public.education_user_roles(auth_user_id,role,submodule_code)
  select u.auth_user_id,u.role,s.code from public.education_user_roles u join public.education_submodules s
    on u.role='administrator' or (u.role='teacher' and s.code<>'ACTIVITIES')
  returning auth_user_id,role,submodule_code
)
insert into public.education_role_audit(target_auth_user_id,role,submodule_code,action,source)
  select auth_user_id,role,submodule_code,'import','migration' from expanded;
delete from public.education_user_roles where role in ('administrator','teacher') and submodule_code is null;
alter table public.education_user_roles add constraint education_user_roles_key
  unique nulls not distinct (auth_user_id,role,submodule_code);
alter table public.education_user_roles add constraint education_user_roles_submodule_check check (
  (role='staff' and submodule_code is null)
  or (role='administrator' and submodule_code is not null)
  or (role='teacher' and submodule_code is not null and submodule_code<>'ACTIVITIES')
  or (role='pic' and submodule_code is not null and submodule_code='ACTIVITIES'));
alter table public.education_user_roles enable trigger user;

create or replace function education_private.audit_role_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op in ('DELETE','UPDATE') then
  insert into public.education_role_audit(target_auth_user_id,role,submodule_code,action,actor_auth_user_id,source)
  values(old.auth_user_id,old.role,old.submodule_code,'revoke',auth.uid(),case when auth.uid() is null then 'trusted_database' else 'administrator' end);
 end if;
 if tg_op in ('INSERT','UPDATE') then
  insert into public.education_role_audit(target_auth_user_id,role,submodule_code,action,actor_auth_user_id,source)
  values(new.auth_user_id,new.role,new.submodule_code,'grant',auth.uid(),case when auth.uid() is null then 'trusted_database' else 'administrator' end);
 end if;
 return null;
end $$;
create or replace function education_private.guard_role_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(20261027,2);
 if tg_op in ('DELETE','UPDATE') then
  if old.role='administrator' and (tg_op='DELETE' or new.role<>old.role or new.auth_user_id<>old.auth_user_id
     or new.submodule_code is distinct from old.submodule_code)
   and (select count(*) from public.education_user_roles where role='administrator' and submodule_code=old.submodule_code)<=1 then
   raise exception 'The last administrator of a submodule cannot be removed.' using errcode='23514';
  end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create function education_private.has_role_in(required_role text,target_submodule text)
returns boolean language sql stable security definer set search_path='' as $$
 select education_private.portal_actor_allowed() and exists(select 1 from public.education_user_roles
  where auth_user_id=auth.uid() and role=required_role and submodule_code=target_submodule);
$$;
create function education_private.program_submodule(target_program text)
returns text language sql stable security definer set search_path='' as $$
 select submodule_code from public.education_programs where code=target_program;
$$;
create function education_private.administers_class(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.education_classes c where c.id=target
  and education_private.has_role_in('administrator',education_private.program_submodule(c.program_code)));
$$;
-- Student profiles are shared by School and Vocational; Activities never sees them.
create function education_private.academic_admin()
returns boolean language sql stable security definer set search_path='' as $$
 select education_private.has_role_in('administrator','SCHOOL') or education_private.has_role_in('administrator','VOCATIONAL');
$$;
create function education_private.reads_class(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select education_private.administers_class(target) or education_private.teaches_class(target);
$$;
create or replace function education_private.teaches_class(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.education_classes c where c.id=target
  and c.teacher_id=education_private.employee_id() and c.location_id=education_private.teacher_location()
  and education_private.has_role_in('teacher',education_private.program_submodule(c.program_code)));
$$;
create function education_private.reads_session(target_class uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select case when target_class is null then education_private.academic_admin() else education_private.administers_class(target_class) end;
$$;
-- A teacher sees students at their location who attend a submodule they teach in,
-- or who are not enrolled anywhere yet.
create function education_private.teacher_reads_student(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select education_private.has_role('teacher') and exists(select 1 from public.education_students s where s.id=target
  and s.location_id=education_private.teacher_location()
  and (not exists(select 1 from public.education_enrollments e where e.student_id=s.id)
   or exists(select 1 from public.education_enrollments e where e.student_id=s.id
    and education_private.has_role_in('teacher',education_private.program_submodule(e.program_code)))));
$$;
create function education_private.is_submodule_teacher(target_employee uuid,target_submodule text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.education_employees e join public.education_user_roles u on u.auth_user_id=e.auth_user_id
  where e.id=target_employee and u.role='teacher' and u.submodule_code=target_submodule);
$$;

create or replace function public.education_get_access()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare approved boolean;profile jsonb;roles jsonb;submodules jsonb;
begin
 if auth.uid() is null then raise exception 'Sign in is required.' using errcode='42501';end if;
 select coalesce(jsonb_agg(distinct role order by role),'[]'::jsonb) into roles from public.education_user_roles
  where auth_user_id=auth.uid() and education_private.portal_actor_allowed();
 select coalesce(jsonb_agg(jsonb_build_object('code',s.code,'name',s.name,'roles',r.roles) order by s.sort_order),'[]'::jsonb) into submodules
  from public.education_submodules s join (select submodule_code,jsonb_agg(role order by role) as roles from public.education_user_roles
   where auth_user_id=auth.uid() and submodule_code is not null and education_private.portal_actor_allowed() group by submodule_code) r on r.submodule_code=s.code;
 approved:=jsonb_array_length(roles)>0;
 if approved then select jsonb_build_object('id',id,'display_name',display_name) into profile from public.education_employees where auth_user_id=auth.uid();end if;
 return jsonb_build_object('allowed',approved,'employee',profile,'roles',roles,'submodules',submodules);
end $$;

-- The dispatcher finds operations by name, so there must be one function per name.
drop function public.education_assign_role(uuid,text,boolean);
create function public.education_assign_role(p_target_auth_user_id uuid,p_role text,p_grant boolean,p_submodule text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 -- Check permissions after locking so concurrent revocation cannot leave stale approval.
 perform pg_catalog.pg_advisory_xact_lock(20261027,2);
 perform education_private.require_access();
 if not (case when p_role='staff' then education_private.has_role('administrator')
   else education_private.has_role_in('administrator',p_submodule) end) then
  if education_private.has_role('administrator') and (p_submodule is null or p_role is null) then
   raise exception 'Choose the submodule for this role.' using errcode='22023';
  end if;
  raise exception 'Only an administrator of this submodule may assign its roles.' using errcode='42501';
 end if;
 if p_target_auth_user_id is null or p_grant is null or not exists(select 1 from public.education_roles where code=p_role) then
  raise exception 'A valid user, role, and grant/revoke action are required.' using errcode='22023';
 end if;
 if (p_role='staff' and p_submodule is not null) or (p_role='teacher' and p_submodule='ACTIVITIES') or (p_role='pic' and p_submodule<>'ACTIVITIES') then
  raise exception 'This role is not used in this submodule.' using errcode='22023';
 end if;
 if p_grant and p_target_auth_user_id=auth.uid() then
  raise exception 'You cannot approve your own access. Ask another administrator.' using errcode='23514';
 end if;
 if p_grant then
  insert into public.education_employees(auth_user_id,display_name) values(p_target_auth_user_id,'Education staff') on conflict(auth_user_id) do nothing;
  insert into public.education_user_roles(auth_user_id,role,submodule_code) values(p_target_auth_user_id,p_role,p_submodule) on conflict do nothing;
 else
  delete from public.education_user_roles where auth_user_id=p_target_auth_user_id and role=p_role and submodule_code is not distinct from p_submodule;
 end if;
 get diagnostics changed=row_count;
 return jsonb_build_object('changed',changed>0,'auth_user_id',p_target_auth_user_id,'role',p_role,'submodule_code',p_submodule,'granted',p_grant);
end $$;

-- 3. Existing writers check the submodule -----------------------------------
create or replace function public.education_assign_teacher_location(p_employee_id uuid,p_location_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform education_private.domain_write();
 if not education_private.academic_admin() then raise exception 'Administrator role required.' using errcode='42501'; end if;
 if p_location_id is null or not exists(select 1 from public.education_submodules s
   where education_private.is_submodule_teacher(p_employee_id,s.code) and education_private.has_role_in('administrator',s.code)) then
   raise exception 'Choose an approved teacher and location.' using errcode='23514'; end if;
 if exists(select 1 from public.education_classes where teacher_id=p_employee_id and active and location_id<>p_location_id) then
   raise exception 'Archive the teacher''s active classes before a location transfer.' using errcode='23514'; end if;
 insert into public.education_teacher_locations values(p_employee_id,p_location_id)
 on conflict(employee_id) do update set location_id=excluded.location_id;
 return jsonb_build_object('employee_id',p_employee_id,'location_id',p_location_id);
end $$;

create or replace function public.education_save_student_profile(p_id uuid,p_student_number text,p_display_name text,p_location_id uuid,p_active boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved public.education_students; old_location uuid; admin boolean;
begin
 perform education_private.domain_write();
 admin:=education_private.academic_admin();
 if not (admin or education_private.has_role('teacher')) then raise exception 'Student management denied.' using errcode='42501'; end if;
 if p_location_id is null then raise exception 'Choose the student''s location.' using errcode='23514'; end if;
 if not admin then
   if p_location_id is distinct from education_private.teacher_location() then raise exception 'Student belongs to another location.' using errcode='42501'; end if;
   if p_id is not null and not education_private.teacher_reads_student(p_id) then raise exception 'Student management denied.' using errcode='42501'; end if;
 end if;
 if p_id is null then
   insert into public.education_students(student_number,display_name,location_id,active)
   values(btrim(p_student_number),btrim(p_display_name),p_location_id,p_active) returning * into saved;
 else
   select location_id into old_location from public.education_students where id=p_id for update;
   if not found then raise exception 'Student not found.' using errcode='P0002'; end if;
   if (old_location is distinct from p_location_id or not p_active) and exists(
     select 1 from public.education_enrollments where student_id=p_id and status='ACTIVE') then
     raise exception 'End active enrollments before transfer or deactivation.' using errcode='23514'; end if;
   update public.education_students set student_number=btrim(p_student_number),display_name=btrim(p_display_name),
     location_id=p_location_id,active=p_active where id=p_id returning * into saved;
 end if;
 return jsonb_build_array(to_jsonb(saved));
end $$;

create or replace function public.education_create_class(p_name text,p_location_id uuid,p_program_code text,p_course_id uuid,
 p_grade_level integer,p_shift text,p_academic_year integer,p_teacher_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved public.education_classes; target text;
begin
 perform education_private.domain_write();
 target:=education_private.program_submodule(p_program_code);
 if not education_private.has_role_in('administrator',target) then raise exception 'Administrator role required for this submodule.' using errcode='42501'; end if;
 if not education_private.is_submodule_teacher(p_teacher_id,target) or not exists(select 1 from public.education_teacher_locations
   where employee_id=p_teacher_id and location_id=p_location_id) then
   raise exception 'Assign a teacher of this submodule from this location.' using errcode='23514'; end if;
 insert into public.education_classes(name,location_id,program_code,course_id,grade_level,shift,academic_year,teacher_id)
 values(btrim(p_name),p_location_id,p_program_code,p_course_id,p_grade_level,p_shift,p_academic_year,p_teacher_id) returning * into saved;
 return jsonb_build_array(to_jsonb(saved));
end $$;

create or replace function public.education_set_class_active(p_class_id uuid,p_active boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform education_private.domain_write();
 if not education_private.administers_class(p_class_id) then raise exception 'Administrator role required for this submodule.' using errcode='42501'; end if;
 if p_active is null then raise exception 'Specify active status.' using errcode='22023'; end if;
 if not p_active and exists(select 1 from public.education_enrollments where class_id=p_class_id and status='ACTIVE') then
   raise exception 'End active enrollments before archiving a class.' using errcode='23514'; end if;
 if p_active and not exists(select 1 from public.education_classes c join public.education_teacher_locations l
   on l.employee_id=c.teacher_id and l.location_id=c.location_id where c.id=p_class_id
   and education_private.is_submodule_teacher(c.teacher_id,education_private.program_submodule(c.program_code))) then
   raise exception 'Class requires a teacher assigned to its location.' using errcode='23514'; end if;
 update public.education_classes set active=p_active where id=p_class_id;
 return jsonb_build_object('changed',true);
end $$;

create or replace function public.education_save_enrollment(p_id uuid,p_student_id uuid,p_class_id uuid,p_status text,p_enrolled_on date,p_ended_on date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare lesson public.education_classes; saved public.education_enrollments;
begin
 perform education_private.domain_write();
 select * into lesson from public.education_classes where id=p_class_id;
 if not found or not education_private.reads_class(p_class_id) then
   raise exception 'Enrollment management denied.' using errcode='42501'; end if;
 if not lesson.active and p_status='ACTIVE' then raise exception 'Class is archived.' using errcode='23514'; end if;
 if not exists(select 1 from public.education_students where id=p_student_id and active and location_id=lesson.location_id) then
   raise exception 'Choose an active student from the class location.' using errcode='23514'; end if;
 if p_id is null then
   if not (education_private.administers_class(p_class_id) or education_private.teacher_reads_student(p_student_id)) then
     raise exception 'Ask an administrator to enroll a student from the other submodule.' using errcode='23514'; end if;
   insert into public.education_enrollments(student_id,class_id,program_code,location_id,status,enrolled_on,ended_on)
   values(p_student_id,p_class_id,lesson.program_code,lesson.location_id,p_status,p_enrolled_on,p_ended_on) returning * into saved;
 else
   if not exists(select 1 from public.education_enrollments where id=p_id and student_id=p_student_id and class_id=p_class_id) then
     raise exception 'Enrollment student and class cannot be changed.' using errcode='23514'; end if;
   if exists(select 1 from public.education_student_attendance a join public.education_sessions s on s.id=a.session_id
     where a.student_id=p_student_id and s.class_id=p_class_id and
     (s.session_date<p_enrolled_on or (p_ended_on is not null and s.session_date>p_ended_on))) or
     exists(select 1 from public.education_marks m join public.education_assessments a on a.id=m.assessment_id
     where m.enrollment_id=p_id and (a.assessment_date<p_enrolled_on or (p_ended_on is not null and a.assessment_date>p_ended_on))) then
       raise exception 'Enrollment dates must preserve recorded attendance and marks.' using errcode='23514'; end if;
   update public.education_enrollments set status=p_status,enrolled_on=p_enrolled_on,ended_on=p_ended_on
   where id=p_id returning * into saved;
 end if;
 return jsonb_build_array(to_jsonb(saved));
end $$;

create or replace function public.education_create_class_session(p_class_id uuid,p_title text,p_session_date date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare lesson public.education_classes; saved public.education_sessions;
begin
 perform education_private.domain_write();
 select * into lesson from public.education_classes where id=p_class_id;
 if not found or not lesson.active or not education_private.reads_class(p_class_id) then
   raise exception 'Session creation denied for this class.' using errcode='42501'; end if;
 if not education_private.is_submodule_teacher(lesson.teacher_id,education_private.program_submodule(lesson.program_code))
   or not exists(select 1 from public.education_teacher_locations where employee_id=lesson.teacher_id and location_id=lesson.location_id) then
   raise exception 'Class teacher must be approved and assigned to this location.' using errcode='23514'; end if;
 insert into public.education_sessions(class_id,title,session_date,teacher_id)
 values(p_class_id,btrim(p_title),p_session_date,lesson.teacher_id) returning * into saved;
 return jsonb_build_array(to_jsonb(saved));
end $$;

create or replace function public.education_link_legacy_session(p_session_id uuid,p_class_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old_session public.education_sessions; lesson public.education_classes;
begin
 perform education_private.domain_write();
 if not education_private.administers_class(p_class_id) then raise exception 'Administrator role required for this submodule.' using errcode='42501'; end if;
 select * into old_session from public.education_sessions where id=p_session_id for update;
 if not found or old_session.class_id is not null then raise exception 'Choose an unclassified session.' using errcode='23514'; end if;
 select * into lesson from public.education_classes where id=p_class_id and teacher_id=old_session.teacher_id and active;
 if not found then raise exception 'Choose an active class with the original teacher.' using errcode='23514'; end if;
 if exists(select 1 from public.education_student_attendance a where a.session_id=p_session_id and not exists(
   select 1 from public.education_enrollments e where e.class_id=p_class_id and e.student_id=a.student_id
   and e.enrolled_on<=old_session.session_date and (e.ended_on is null or e.ended_on>=old_session.session_date))) then
   raise exception 'Enroll every recorded student for the original session date before linking.' using errcode='23514'; end if;
 update public.education_sessions set class_id=p_class_id where id=p_session_id;
 return jsonb_build_object('linked',true);
end $$;

create or replace function public.education_create_assessment(p_class_id uuid,p_subject_id uuid,p_title text,p_assessment_date date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare lesson public.education_classes; saved public.education_assessments;
begin
 perform education_private.domain_write();
 if not education_private.teaches_class(p_class_id) then raise exception 'Only the assigned teacher may create assessments.' using errcode='42501'; end if;
 select * into lesson from public.education_classes where id=p_class_id and active;
 if not found then raise exception 'Class is archived.' using errcode='23514'; end if;
 if not exists(select 1 from public.education_subjects where id=p_subject_id and program_code=lesson.program_code
   and course_id is not distinct from lesson.course_id) then
   raise exception 'Choose a subject belonging to this program and course.' using errcode='23514'; end if;
 insert into public.education_assessments(class_id,program_code,subject_id,title,assessment_date)
 values(p_class_id,lesson.program_code,p_subject_id,btrim(p_title),p_assessment_date) returning * into saved;
 return jsonb_build_array(to_jsonb(saved));
end $$;

-- A new vocational course also gets the subject its assessments use.
create function public.education_add_course(p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved public.education_courses;
begin
 perform education_private.domain_write();
 if not education_private.has_role_in('administrator','VOCATIONAL') then raise exception 'Vocational administrator role required.' using errcode='42501'; end if;
 if length(btrim(coalesce(p_name,''))) not between 1 and 80 then raise exception 'Enter a course name of up to 80 characters.' using errcode='22023'; end if;
 if exists(select 1 from public.education_courses where lower(name)=lower(btrim(p_name))) then
   raise exception 'This course already exists.' using errcode='23514'; end if;
 insert into public.education_courses(program_code,name) values('VOCATIONAL',btrim(p_name)) returning * into saved;
 insert into public.education_subjects(program_code,name,course_id) values('VOCATIONAL',saved.name,saved.id);
 return jsonb_build_array(to_jsonb(saved));
end $$;

-- 4. Activities: work outside the main programs -----------------------------
create table public.education_activity_programs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check(length(btrim(name)) between 1 and 80),
  active boolean not null default true
);
insert into public.education_activity_programs(name) values ('Beira Activities'),('Dondo Activities'),('Nhamatanda Activities'),
 ('Moral Classes'),('Teachers'' Association Meetings'),('Government Visits');
create table public.education_activity_pics (
  employee_id uuid not null references public.education_employees(id),
  program_id uuid not null references public.education_activity_programs(id),
  assigned_by uuid not null references public.education_employees(id),
  assigned_at timestamptz not null default now(),
  primary key(employee_id,program_id)
);
create table public.education_activities (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.education_activity_programs(id),
  activity_type text not null check(activity_type in ('SCHOOL_VISIT','HOME_VISIT','PARTNER_VISIT','GOVERNMENT_VISIT','MORAL_CLASS',
    'HOLIDAY_PLAN','CLEANUP','STUDENT_CLUB','APHORISM_SHARING','TRAINING','OTHER')),
  activity_date date not null check(activity_date>=date '2020-01-01'),
  place text not null check(length(btrim(place)) between 1 and 120),
  hours numeric(5,2) not null check(hours>0 and hours<=100),
  staff_count integer not null default 0 check(staff_count between 0 and 100000),
  volunteer_count integer not null default 0 check(volunteer_count between 0 and 100000),
  teacher_count integer not null default 0 check(teacher_count between 0 and 100000),
  student_count integer not null default 0 check(student_count between 0 and 100000),
  parent_count integer not null default 0 check(parent_count between 0 and 100000),
  community_count integer not null default 0 check(community_count between 0 and 100000),
  partner_name text check(length(partner_name) between 1 and 120),
  involvement text check(length(involvement) between 1 and 300),
  notes text check(length(notes) between 1 and 500),
  active boolean not null default true,
  revision integer not null default 1,
  recorded_by uuid not null references public.education_employees(id),
  updated_at timestamptz not null default now(),
  check(activity_type<>'PARTNER_VISIT' or (partner_name is not null and involvement is not null))
);
create index education_activities_program_date_idx on public.education_activities(program_id,activity_date);
create table public.education_activity_history (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.education_activities(id),
  revision integer not null,
  snapshot jsonb not null,
  actor_auth_user_id uuid,
  occurred_at timestamptz not null default now()
);
create index education_activity_history_activity_idx on public.education_activity_history(activity_id);
create function education_private.audit_activity()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.education_activity_history(activity_id,revision,snapshot,actor_auth_user_id)
 values(new.id,new.revision,to_jsonb(new),auth.uid());
 return null;
end $$;
create trigger education_activities_history after insert or update on public.education_activities
for each row execute function education_private.audit_activity();

create function education_private.records_activity_program(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select education_private.has_role_in('administrator','ACTIVITIES') or (education_private.has_role_in('pic','ACTIVITIES')
  and exists(select 1 from public.education_activity_pics where program_id=target and employee_id=education_private.employee_id()));
$$;

create function public.education_save_activity_program(p_id uuid,p_name text,p_active boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved public.education_activity_programs;
begin
 perform education_private.domain_write();
 if not education_private.has_role_in('administrator','ACTIVITIES') then raise exception 'Activities administrator role required.' using errcode='42501'; end if;
 if exists(select 1 from public.education_activity_programs where lower(name)=lower(btrim(p_name)) and id is distinct from p_id) then
   raise exception 'This program already exists.' using errcode='23514'; end if;
 if p_id is null then
   insert into public.education_activity_programs(name,active) values(btrim(p_name),coalesce(p_active,true)) returning * into saved;
 else
   update public.education_activity_programs set name=btrim(p_name),active=coalesce(p_active,active) where id=p_id returning * into saved;
   if not found then raise exception 'Program not found.' using errcode='P0002'; end if;
 end if;
 return jsonb_build_array(to_jsonb(saved));
end $$;

create function public.education_assign_activity_pic(p_employee_id uuid,p_program_id uuid,p_assign boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 perform education_private.domain_write();
 if not education_private.has_role_in('administrator','ACTIVITIES') then raise exception 'Activities administrator role required.' using errcode='42501'; end if;
 if p_assign is null then raise exception 'Choose assign or remove.' using errcode='22023'; end if;
 if p_assign then
   if not exists(select 1 from public.education_employees e join public.education_user_roles u on u.auth_user_id=e.auth_user_id
     where e.id=p_employee_id and u.role='pic') then
     raise exception 'Give this person the Person in charge role first.' using errcode='23514'; end if;
   if not exists(select 1 from public.education_activity_programs where id=p_program_id and active) then
     raise exception 'Choose an active program.' using errcode='23514'; end if;
   insert into public.education_activity_pics(employee_id,program_id,assigned_by)
   values(p_employee_id,p_program_id,education_private.employee_id()) on conflict do nothing;
 else
   delete from public.education_activity_pics where employee_id=p_employee_id and program_id=p_program_id;
 end if;
 get diagnostics changed=row_count;
 return jsonb_build_object('changed',changed>0);
end $$;

create function public.education_save_activity(p_id uuid,p_program_id uuid,p_activity_type text,p_activity_date date,p_place text,p_hours numeric,
 p_staff integer,p_volunteers integer,p_teachers integer,p_students integer,p_parents integer,p_community integer,
 p_partner text,p_involvement text,p_notes text,p_active boolean,p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved public.education_activities; old_program uuid;
begin
 perform education_private.domain_write();
 if not education_private.records_activity_program(p_program_id) then raise exception 'You are not in charge of this program.' using errcode='42501'; end if;
 if p_activity_date>(now() at time zone 'Africa/Maputo')::date then raise exception 'Record an activity after it takes place.' using errcode='23514'; end if;
 if p_id is null then
   if not exists(select 1 from public.education_activity_programs where id=p_program_id and active) then
     raise exception 'Choose an active program.' using errcode='23514'; end if;
   insert into public.education_activities(program_id,activity_type,activity_date,place,hours,staff_count,volunteer_count,teacher_count,
     student_count,parent_count,community_count,partner_name,involvement,notes,active,recorded_by)
   values(p_program_id,p_activity_type,p_activity_date,btrim(p_place),p_hours,coalesce(p_staff,0),coalesce(p_volunteers,0),coalesce(p_teachers,0),
     coalesce(p_students,0),coalesce(p_parents,0),coalesce(p_community,0),nullif(btrim(p_partner),''),nullif(btrim(p_involvement),''),
     nullif(btrim(p_notes),''),true,education_private.employee_id()) returning * into saved;
 else
   select program_id into old_program from public.education_activities where id=p_id for update;
   if not found then raise exception 'Activity not found.' using errcode='P0002'; end if;
   if not education_private.records_activity_program(old_program) then raise exception 'You are not in charge of this program.' using errcode='42501'; end if;
   update public.education_activities set program_id=p_program_id,activity_type=p_activity_type,activity_date=p_activity_date,place=btrim(p_place),
     hours=p_hours,staff_count=coalesce(p_staff,0),volunteer_count=coalesce(p_volunteers,0),teacher_count=coalesce(p_teachers,0),
     student_count=coalesce(p_students,0),parent_count=coalesce(p_parents,0),community_count=coalesce(p_community,0),
     partner_name=nullif(btrim(p_partner),''),involvement=nullif(btrim(p_involvement),''),notes=nullif(btrim(p_notes),''),
     active=coalesce(p_active,active),recorded_by=education_private.employee_id(),revision=revision+1,updated_at=now()
   where id=p_id and revision=p_expected_revision returning * into saved;
   if not found then raise exception 'Activity changed since you opened it. Refresh before correcting.' using errcode='40001'; end if;
 end if;
 return jsonb_build_array(to_jsonb(saved));
end $$;

-- 5. Readers return only the submodules the person holds --------------------
create or replace function public.education_list_records(p_resource text,p_offset integer default 0,p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; admin boolean; academic boolean; teacher boolean;
begin
 perform education_private.require_access();
 if p_offset is null or p_offset<0 or p_limit is null or p_limit<1 or p_limit>500 then raise exception 'Invalid page range.' using errcode='22023'; end if;
 admin:=education_private.has_role('administrator'); academic:=education_private.academic_admin(); teacher:=education_private.has_role('teacher');
 case p_resource
 when 'students' then
   if not (academic or teacher) then raise exception 'Student access denied.' using errcode='42501'; end if;
   select jsonb_agg(to_jsonb(r)) into result from(select id,student_number,display_name,location_id,active from public.education_students
     where academic or education_private.teacher_reads_student(id) order by student_number,id limit p_limit offset p_offset) r;
 when 'sessions' then
   if not (academic or teacher) then raise exception 'Session access denied.' using errcode='42501'; end if;
   select jsonb_agg(to_jsonb(r)) into result from(select id,title,session_date,teacher_id,class_id from public.education_sessions
     where education_private.reads_session(class_id) or education_private.teaches_session(id) order by session_date,id limit p_limit offset p_offset) r;
 when 'student_attendance' then
   if not (academic or teacher) then raise exception 'Attendance access denied.' using errcode='42501'; end if;
   select jsonb_agg(to_jsonb(r)) into result from(select a.id,a.session_id,a.student_id,a.status from public.education_student_attendance a
     join public.education_sessions s on s.id=a.session_id
     where education_private.reads_session(s.class_id) or education_private.teaches_session(s.id) order by a.id limit p_limit offset p_offset) r;
 when 'employees' then
   select jsonb_agg(to_jsonb(r)) into result from(select e.id,e.display_name,
     case when admin then e.auth_user_id else null end as auth_user_id,l.location_id,
     exists(select 1 from public.education_user_roles u where u.auth_user_id=e.auth_user_id and u.role='teacher') as is_teacher,
     (select coalesce(jsonb_agg(u.submodule_code),'[]'::jsonb) from public.education_user_roles u where u.auth_user_id=e.auth_user_id and u.role='teacher') as teacher_submodules,
     case when admin then exists(select 1 from public.education_user_roles u where u.auth_user_id=e.auth_user_id and u.role='pic') else false end as is_pic
     from public.education_employees e left join public.education_teacher_locations l on l.employee_id=e.id
     where admin or e.id=education_private.employee_id() or (teacher and l.location_id=education_private.teacher_location())
     order by e.display_name,e.id limit p_limit offset p_offset) r;
 when 'user_roles' then
   if not admin then raise exception 'Administrator role required.' using errcode='42501'; end if;
   select jsonb_agg(to_jsonb(r)) into result from(select u.auth_user_id,u.role,u.submodule_code,e.display_name from public.education_user_roles u
     left join public.education_employees e on e.auth_user_id=u.auth_user_id
     where u.submodule_code is null or education_private.has_role_in('administrator',u.submodule_code)
     order by u.auth_user_id,u.role,u.submodule_code limit p_limit offset p_offset) r;
 when 'role_audit' then
   if not admin then raise exception 'Administrator role required.' using errcode='42501'; end if;
   select jsonb_agg(to_jsonb(r)) into result from(select id,target_auth_user_id,role,submodule_code,action,actor_auth_user_id,occurred_at,source
     from public.education_role_audit where submodule_code is null or education_private.has_role_in('administrator',submodule_code)
     order by occurred_at desc,id limit p_limit offset p_offset) r;
 else return education_private.education_list_records_v3(p_resource,p_offset,p_limit);
 end case;
 return coalesce(result,'[]'::jsonb);
end $$;

create or replace function public.education_domain_list(p_resource text,p_offset integer default 0,p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; academic boolean; activities_admin boolean;
begin
 perform education_private.require_access();
 if p_offset is null or p_offset<0 or p_limit is null or p_limit<1 or p_limit>500 then raise exception 'Invalid page range.' using errcode='22023'; end if;
 activities_admin:=education_private.has_role_in('administrator','ACTIVITIES');
 if p_resource in ('activity_programs','activity_pics','activities') then
   if not (activities_admin or education_private.has_role_in('pic','ACTIVITIES')) then raise exception 'Activities access required.' using errcode='42501'; end if;
   case p_resource
   when 'activity_programs' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_activity_programs
     where education_private.records_activity_program(id) order by name,id limit p_limit offset p_offset) r;
   when 'activity_pics' then select jsonb_agg(to_jsonb(r)) into result from(select employee_id,program_id,assigned_at from public.education_activity_pics
     where activities_admin or employee_id=education_private.employee_id() order by program_id,employee_id limit p_limit offset p_offset) r;
   when 'activities' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_activities
     where education_private.records_activity_program(program_id) order by activity_date desc,id limit p_limit offset p_offset) r;
   end case;
   return coalesce(result,'[]'::jsonb);
 end if;
 academic:=education_private.academic_admin();
 if not (academic or education_private.has_role('teacher')) then raise exception 'Education teaching access required.' using errcode='42501'; end if;
 case p_resource
 when 'locations' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_locations
   where academic or id=education_private.teacher_location() order by name,id limit p_limit offset p_offset) r;
 when 'programs' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_programs order by code limit p_limit offset p_offset) r;
 when 'courses' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_courses order by name,id limit p_limit offset p_offset) r;
 when 'subjects' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_subjects order by name,id limit p_limit offset p_offset) r;
 when 'teacher_locations' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_teacher_locations
   where academic or employee_id=education_private.employee_id() order by employee_id limit p_limit offset p_offset) r;
 when 'classes' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_classes
   where education_private.reads_class(id) order by academic_year desc,name,id limit p_limit offset p_offset) r;
 when 'enrollments' then select jsonb_agg(to_jsonb(r)) into result from(select e.*,s.display_name as student_name
   from public.education_enrollments e join public.education_students s on s.id=e.student_id
   where education_private.reads_class(e.class_id) order by e.id limit p_limit offset p_offset) r;
 when 'assessments' then select jsonb_agg(to_jsonb(r)) into result from(select * from public.education_assessments
   where education_private.reads_class(class_id) order by assessment_date desc,id limit p_limit offset p_offset) r;
 when 'marks' then select jsonb_agg(to_jsonb(r)) into result from(select m.* from public.education_marks m
   where education_private.reads_class(m.class_id) order by m.id limit p_limit offset p_offset) r;
 when 'mark_history' then select jsonb_agg(to_jsonb(r)) into result from(select h.* from public.education_mark_history h
   join public.education_marks m on m.id=h.mark_id where education_private.reads_class(m.class_id)
   order by h.occurred_at desc,h.id limit p_limit offset p_offset) r;
 else raise exception 'Unknown catalog resource.' using errcode='22023';
 end case;
 return coalesce(result,'[]'::jsonb);
end $$;

-- 6. Portal dispatcher: allow the new operations and name each role's submodule
do $migration$
declare definition text;
 last_operation text:='''education_portal_directory''])';
 role_list text:='jsonb_agg(r.role)';
begin
 definition:=pg_get_functiondef('public.education_portal_dispatch(uuid,text,jsonb)'::regprocedure);
 if position(last_operation in definition)=0 or position(role_list in definition)=0 then raise exception 'Dispatcher differs from reviewed version'; end if;
 definition:=replace(definition,last_operation,'''education_portal_directory'',''education_add_course'',''education_save_activity_program'',''education_assign_activity_pic'',''education_save_activity''])');
 definition:=replace(definition,role_list,'jsonb_agg(r.role||coalesce('' · ''||initcap(r.submodule_code),'''') order by r.role,r.submodule_code)');
 execute definition;
end $migration$;

-- 7. Privileges: tables closed to browsers, operations open to signed-in users only
do $$ declare t text; f regprocedure; begin
 foreach t in array array['education_submodules','education_activity_programs','education_activity_pics','education_activities','education_activity_history'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public,anon,authenticated',t);
   execute format('grant select on public.%I to service_role',t);
 end loop;
 foreach f in array array[
   'public.education_assign_role(uuid,text,boolean,text)'::regprocedure,
   'public.education_add_course(text)'::regprocedure,
   'public.education_save_activity_program(uuid,text,boolean)'::regprocedure,
   'public.education_assign_activity_pic(uuid,uuid,boolean)'::regprocedure,
   'public.education_save_activity(uuid,uuid,text,date,text,numeric,integer,integer,integer,integer,integer,integer,text,text,text,boolean,integer)'::regprocedure] loop
   execute format('revoke all on function %s from public,anon,authenticated',f);
   execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
revoke all on all functions in schema education_private from public,anon,authenticated;
commit;
