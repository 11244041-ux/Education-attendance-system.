'use strict';

// School Education, Vocational Training and Activities inside one Education module.
// This file only chooses what to show. The database checks the submodule again on
// every read and write. Before the submodules migration is applied, access has no
// `submodules` list and the module behaves as one workspace.
const academicCodes = ['SCHOOL','VOCATIONAL'];
const submodules = () => state.submodules || [];
const currentSubmodule = () => submodules().find(row => row.code === state.submodule);
// True when class, student and attendance screens apply to the current view.
const academicView = () => !state.submodules || academicCodes.includes(state.submodule);
const activitiesView = () => state.submodule === 'ACTIVITIES';
const administers = code => !!submodules().find(row => row.code === code)?.roles.includes('administrator');
const teachesHere = row => row.is_teacher && (!state.submodule || !row.teacher_submodules || row.teacher_submodules.includes(state.submodule));
const roleName = role => ({administrator:'Administrator',teacher:'Teacher',staff:'Education staff',pic:'Person in charge'})[role] || role;
const submoduleName = code => ({SCHOOL:'School Education',VOCATIONAL:'Vocational Training',ACTIVITIES:'Activities'})[code] || code;

// Narrows the records already returned by the server to one submodule.
function scopeRecords() {
  const full = state.full;
  if (!full) return;
  const held = state.submodules, code = state.submodule;
  state.roles = held && code ? [...currentSubmodule().roles, ...full.roles.filter(role => role === 'staff')] : full.roles;
  if (!held || !academicCodes.includes(code)) { state.sessions = full.sessions; state.catalog = full.catalog; return; }
  const all = name => full.catalog[name] || [];
  const programs = all('programs').filter(row => row.submodule_code === code), codes = new Set(programs.map(row => row.code));
  const classes = all('classes').filter(row => codes.has(row.program_code)), ids = new Set(classes.map(row => row.id));
  const inClass = row => ids.has(row.class_id), marks = all('marks').filter(inClass), markIds = new Set(marks.map(row => row.id));
  state.sessions = full.sessions.filter(row => !row.class_id || ids.has(row.class_id));
  state.catalog = { ...full.catalog, programs, classes, marks,
    enrollments: all('enrollments').filter(inClass), assessments: all('assessments').filter(inClass),
    mark_history: all('mark_history').filter(row => markIds.has(row.mark_id)) };
}
// One submodule opens directly; with several, the person chooses. A refresh keeps the choice.
function chooseSubmodule(previous) {
  const held = submodules();
  state.submodule = held.length === 1 ? held[0].code : held.some(row => row.code === previous) ? previous : null;
  scopeRecords();
}
function openSubmodule(code) {
  if (busy) return;
  if ([...workspaceUI.roster.values()].some(row => row.dirty)) {
    message('operation-message','Save or discard the unsaved attendance choices before changing submodule.',true); return;
  }
  state.submodule = code; scopeRecords();
  workspaceUI.view = 'dashboard';
  for (const form of el('data-fields').querySelectorAll('form')) {
    form.reset(); clearFormErrors(form);
    for (const field of form.querySelectorAll('input[type=hidden]')) field.value = '';
  }
  for (const control of workspaceUI.tables.values()) { control.search.value = ''; control.page = 0; for (const filter of control.filters) filter.select.value = ''; }
  message('operation-message','');
  render(); navigateWorkspace('dashboard');
}
const submoduleSummary = { SCHOOL:'Cram School, Literacy and other school programs', VOCATIONAL:'Vocational courses and their classes', ACTIVITIES:'Visits, moral classes and other work outside the main programs' };
function renderSubmodules() {
  const several = submodules().length > 1, hub = several && !state.submodule, nav = el('workspace-nav');
  if (several && state.submodule) {
    const back = document.createElement('button'); back.type = 'button'; back.className = 'submodule-back'; back.textContent = 'All submodules';
    back.addEventListener('click',() => openSubmodule(null)); nav.prepend(back);
  }
  el('submodule-eyebrow').textContent = state.submodule ? 'Submodule' : 'Overview';
  el('dashboard-heading').textContent = state.submodule ? submoduleName(state.submodule) : hub ? 'Choose a submodule' : 'Your Education workspace';
  const cards = el('submodule-cards'); cards.hidden = !hub; cards.replaceChildren();
  if (hub) for (const row of submodules()) {
    const card = document.createElement('button'), name = document.createElement('strong'), about = document.createElement('span'), roles = document.createElement('span');
    card.type = 'button'; card.className = 'submodule-card'; card.dataset.submodule = row.code;
    name.textContent = submoduleName(row.code); about.textContent = submoduleSummary[row.code]; roles.className = 'submodule-role'; roles.textContent = row.roles.map(roleName).join(', ');
    card.append(name,about,roles); card.addEventListener('click',() => openSubmodule(row.code)); cards.append(card);
  }
  el('dashboard-stats').hidden = el('dashboard-tasks').hidden = hub;
  if (hub) el('dashboard-intro').textContent = 'You have access to more than one part of Education. Choose where to work.';
  return hub;
}

// Role form: every role except staff belongs to one submodule.
function updateRoleFields() {
  const role = el('assign-role').value, shown = !!state.submodules && role !== 'staff';
  const allowed = submodules().filter(row => administers(row.code) && (role !== 'teacher' || row.code !== 'ACTIVITIES') && (role !== 'pic' || row.code === 'ACTIVITIES'));
  choices('assign-submodule',allowed.map(row => ({id:row.code})),row => submoduleName(row.id),'Choose submodule');
  if (allowed.length === 1) el('assign-submodule').value = allowed[0].code;
  el('assign-submodule-field').hidden = !shown; el('assign-submodule').disabled = !shown; el('assign-submodule').required = shown;
}
el('assign-role').addEventListener('change',updateRoleFields);

// Activities ----------------------------------------------------------------
const activityTypes = { SCHOOL_VISIT:'School visit', HOME_VISIT:'Home visit', PARTNER_VISIT:'Partner visit', GOVERNMENT_VISIT:'Government visit', MORAL_CLASS:'Moral class',
  HOLIDAY_PLAN:'Holiday plan', CLEANUP:'Clean-up', STUDENT_CLUB:'Student club', APHORISM_SHARING:'Aphorism sharing', TRAINING:'Training', OTHER:'Other' };
const activityCounts = [['staff','staff_count'],['volunteers','volunteer_count'],['teachers','teacher_count'],['students','student_count'],['parents','parent_count'],['community','community_count']];
for (const [code,label] of Object.entries(activityTypes)) el('activity-type').add(new Option(label,code));
const activityRows = name => state.activityData?.[name] || [];
const activityProgram = id => activityRows('activity_programs').find(row => row.id === id)?.name || '—';
const countedActivities = year => activityRows('activities').filter(row => row.active && row.activity_date.startsWith(year + '-'));
const beneficiaries = row => row.student_count + row.parent_count + row.community_count;
const localToday = () => { const now = new Date(); return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'); };
const sum = (rows,value) => rows.reduce((total,row) => total + Number(value(row)),0);
const hoursText = value => String(Math.round(value * 100) / 100);

async function loadActivities(held) {
  if (!held?.some(row => row.code === 'ACTIVITIES')) return {};
  const names = ['activity_programs','activity_pics','activities'];
  const rows = await Promise.all(names.map(name => readAll(name,true)));
  return Object.fromEntries(names.map((name,index) => [name,rows[index]]));
}
function updateActivityFields() {
  const partner = el('activity-type').value === 'PARTNER_VISIT';
  el('activity-partner').required = partner; el('activity-involvement').required = partner;
  el('activity-partner-hint').hidden = !partner;
}
function editActivity(row) {
  resetForm('activity-form'); openEditor('activity-form');
  choices('activity-program',activityRows('activity_programs').filter(item => item.active || item.id === row.program_id),item => item.name,'Choose program');
  for (const [field,value] of [['id',row.id],['revision',row.revision],['program',row.program_id],['type',row.activity_type],['date',row.activity_date],['place',row.place],
    ['hours',row.hours],['partner',row.partner_name || ''],['involvement',row.involvement || ''],['notes',row.notes || ''],['active',String(row.active)]]) el('activity-' + field).value = value;
  for (const [field,column] of activityCounts) el('activity-' + field).value = row[column];
  el('activity-active-field').hidden = false; updateActivityFields();
  el('activity-submit').textContent = 'Save changes'; el('activity-place').focus({preventScroll:true});
}
function renderYearTotals() {
  const year = el('activity-year').value; el('activity-totals-body').replaceChildren();
  if (!year) return;
  const rows = countedActivities(year), line = (name,items) => tableRow('activity-totals-body',[name,String(items.length),hoursText(sum(items,row => row.hours)),String(sum(items,beneficiaries)),
    String(sum(items,row => row.volunteer_count)),String(items.filter(row => row.activity_type === 'HOME_VISIT').length),String(items.filter(row => row.activity_type === 'PARTNER_VISIT').length)]);
  for (const program of activityRows('activity_programs')) { const items = rows.filter(row => row.program_id === program.id); if (items.length) line(program.name,items); }
  if (rows.length) line('All programs',rows);
  el('partner-visits-body').replaceChildren();
  for (const row of rows.filter(item => item.partner_name)) tableRow('partner-visits-body',[row.partner_name,row.activity_date,row.involvement || '—',activityProgram(row.program_id)]);
}
function renderActivities() {
  const admin = isAdmin() && activitiesView();
  for (const id of ['activity-section','activity-totals-section']) el(id).hidden = !activitiesView();
  el('activity-setup-section').hidden = !admin;
  for (const id of ['activity-body','activity-totals-body','partner-visits-body','activity-programs-body','activity-pics-body']) el(id).replaceChildren();
  const programs = activityRows('activity_programs');
  choices('activity-program',programs.filter(row => row.active),row => row.name,'Choose program');
  if (!el('activity-id').value) { el('activity-active-field').hidden = true; el('activity-submit').textContent = 'Save activity'; }
  el('activity-date').max = localToday(); updateActivityFields();
  for (const row of activityRows('activities')) tableRow('activity-body',[row.activity_date,activityProgram(row.program_id),activityTypes[row.activity_type] || row.activity_type,row.place,
    hoursText(row.hours),String(beneficiaries(row)),String(row.volunteer_count),row.active ? 'Active' : 'Archived'],{label:'Edit',run:() => editActivity(row)});
  const years = [...new Set([localToday().slice(0,4),...activityRows('activities').map(row => row.activity_date.slice(0,4))])].sort().reverse(), chosen = el('activity-year').value;
  el('activity-year').replaceChildren(...years.map(year => new Option(year,year))); if (years.includes(chosen)) el('activity-year').value = chosen;
  renderYearTotals();
  const people = state.employees.filter(row => row.is_pic), person = id => state.employees.find(row => row.id === id)?.display_name || id;
  choices('pic-employee',people,row => row.display_name,'Choose person');
  choices('pic-program',programs.filter(row => row.active || el('pic-action').value === 'remove'),row => row.name,'Choose program');
  for (const row of programs) tableRow('activity-programs-body',[row.name,row.active ? 'Active' : 'Archived'],{label:'Edit',run:() => {
    el('activity-program-id').value = row.id; el('activity-program-name').value = row.name; el('activity-program-active').value = String(row.active);
    openEditor('activity-program-form',true);
  }});
  for (const row of activityRows('activity_pics')) tableRow('activity-pics-body',[person(row.employee_id),activityProgram(row.program_id)],{label:'Remove',run:() => {
    el('pic-action').value = 'remove'; renderActivities();
    el('pic-employee').value = row.employee_id; el('pic-program').value = row.program_id; openEditor('activity-pic-form',true);
    message('activity-pic-message','Review the person and program, then save to remove.');
  }});
}
function activityDashboard(add) {
  const year = localToday().slice(0,4), rows = countedActivities(year), programs = activityRows('activity_programs').filter(row => row.active);
  if (isAdmin()) {
    if (!activityRows('activity_pics').length) add('No person in charge is assigned to a program yet.','Assign people','activity-setup');
  } else if (!programs.length) add('Ask an Activities administrator to assign you to a program.','View my attendance','staff');
  if (programs.length) add('Record each activity after it takes place, with its hours and participants.','Record an activity','activities');
  add('See this year’s sessions, hours, beneficiaries and volunteers.','View year totals','activity-totals');
  return [[rows.length,'Activities this year','activities'],[hoursText(sum(rows,row => row.hours)),'Hours this year','activity-totals'],
    [sum(rows,beneficiaries),'Beneficiaries this year','activity-totals'],[sum(rows,row => row.volunteer_count),'Volunteers this year','activity-totals']];
}
el('activity-type').addEventListener('change',updateActivityFields);
el('activity-year').addEventListener('change',() => { renderYearTotals(); enhanceTables(); });
el('pic-action').addEventListener('change',renderActivitiesAndTables);
function renderActivitiesAndTables() { renderActivities(); enhanceTables(); }

bindSave('activity-form','activity-message',async () => {
  const id = el('activity-id').value, optional = field => el('activity-' + field).value.trim() || null;
  requireSaved(await rpc('education_save_activity',{p_id:id || null,p_program_id:el('activity-program').value,p_activity_type:el('activity-type').value,
    p_activity_date:el('activity-date').value,p_place:requiredText('activity-place'),p_hours:Number(el('activity-hours').value),
    ...Object.fromEntries(activityCounts.map(([field]) => ['p_' + field,Number(el('activity-' + field).value || 0)])),
    p_partner:optional('partner'),p_involvement:optional('involvement'),p_notes:optional('notes'),p_active:id ? el('activity-active').value === 'true' : true,
    p_expected_revision:id ? Number(el('activity-revision').value) : null}));
});
bindSave('activity-program-form','activity-program-message',async () => {
  requireSaved(await rpc('education_save_activity_program',{p_id:el('activity-program-id').value || null,p_name:requiredText('activity-program-name'),p_active:el('activity-program-active').value === 'true'}));
});
bindSave('activity-pic-form','activity-pic-message',async () => {
  const result = await rpc('education_assign_activity_pic',{p_employee_id:el('pic-employee').value,p_program_id:el('pic-program').value,p_assign:el('pic-action').value === 'assign'});
  if (!result.changed) throw new Error('No change: this assignment is already in the requested state.');
});
bindSave('course-form','course-message',async () => {
  requireSaved(await rpc('education_add_course',{p_name:requiredText('course-name')}));
});

// Access requests from the Portal ------------------------------------------
// A pending request grants nothing. Approving reuses the role rules: the role's
// submodule must be one the administrator administers, and nobody decides their own.
function updateRequestFields() {
  const approve = el('request-decision').value === 'approve', role = el('request-role').value;
  el('request-role-fields').hidden = !approve; el('request-role').disabled = !approve; el('request-role').required = approve;
  const shown = approve && !!state.submodules && !!role && role !== 'staff';
  const allowed = submodules().filter(row => administers(row.code) && (role !== 'teacher' || row.code !== 'ACTIVITIES') && (role !== 'pic' || row.code === 'ACTIVITIES'));
  choices('request-submodule',allowed.map(row => ({id:row.code})),row => submoduleName(row.id),'Choose submodule');
  if (allowed.length === 1) el('request-submodule').value = allowed[0].code;
  el('request-submodule-field').hidden = !shown; el('request-submodule').disabled = !shown; el('request-submodule').required = shown;
}
const requestStatus = { PENDING:'Pending', APPROVED:'Approved', REJECTED:'Rejected' };
function renderAccessRequests() {
  const available = Array.isArray(state.accessRequests);
  el('access-requests-body').closest('.scroll').hidden = !available;
  const panel = el('request-form').closest('.editor-panel') || el('request-form'); panel.hidden = !available;
  el('access-requests-body').replaceChildren();
  choices('request-role', state.roleCatalog.map(row => ({ id: row.code, label: row.label })), row => row.label, 'Choose role');
  updateRequestFields();
  if (!available) return;
  for (const row of state.accessRequests) {
    const name = row.display_label || 'Portal user (name not sent)';
    const status = requestStatus[row.status] + (row.status !== 'PENDING' && row.decided_by_name ? ' · ' + row.decided_by_name : '');
    tableRow('access-requests-body', [name, row.requested_at, status], row.status === 'PENDING' && !row.own_request ? {
      label: 'Review', run: () => {
        el('request-id').value = row.id;
        el('request-person').textContent = 'Request for ' + name + ', sent ' + row.requested_at + ' (UTC).';
        el('request-decision').value = 'approve'; updateRequestFields();
        if (typeof openEditor === 'function') openEditor('request-form', true); else el('request-form').scrollIntoView({ block: 'center' });
      }
    } : null);
  }
  if (!state.accessRequests.length) tableRow('access-requests-body', ['No requests yet.', '', '']);
}
el('request-decision').addEventListener('change',updateRequestFields);
el('request-role').addEventListener('change',updateRequestFields);
el('request-form').addEventListener('reset',() => setTimeout(() => {
  el('request-person').textContent = 'Choose Review on a pending request.'; updateRequestFields();
}));
bindSave('request-form','request-message',async () => {
  if (!isAdmin()) throw new Error('An Education administrator role is required.');
  if (!el('request-id').value) throw new Error('Choose Review on a pending request first.');
  const approve = el('request-decision').value === 'approve', role = el('request-role').value;
  await rpc('education_decide_access_request', {
    p_request_id: el('request-id').value, p_approve: approve,
    p_role: approve ? role : null,
    p_submodule: approve && state.submodules && role !== 'staff' ? el('request-submodule').value : null,
    p_note: el('request-note').value.trim() || null
  });
});

// People in Education: every identity the Portal linked, with names and translated roles.
function renderPortalDirectory() {
  const rows = Array.isArray(state.directory) ? state.directory : null;
  el('portal-requests').hidden = !rows;
  el('portal-directory-body').replaceChildren();
  if (!rows) return;
  // Name from the Education staff record, else the name the Portal sent with the access request.
  const names = new Map((state.accessRequests || []).filter(row => row.display_label).map(row => [row.identity_id, row.display_label]));
  for (const row of state.employees) if (row.auth_user_id && row.display_name && row.display_name !== 'Education staff') names.set(row.auth_user_id, row.display_name);
  const order = row => [personName(names.get(row.identity_id)) === 'Name not sent by the Portal' ? 1 : 0, personName(names.get(row.identity_id))];
  for (const row of [...rows].sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || x[1].localeCompare(y[1]); })) {
    const name = personName(names.get(row.identity_id));
    const held = state.userRoles.filter(role => role.auth_user_id === row.identity_id)
      .map(role => role.submodule_code ? roleName(role.role) + ' · ' + submoduleName(role.submodule_code) : roleName(role.role));
    // Roles in submodules this administrator does not run are not in userRoles; count them without naming them.
    const hidden = Math.max(0, (row.roles || []).length - held.length);
    const roles = held.length || hidden ? held.join(', ') + (hidden ? (held.length ? ', ' : '') + hidden + ' in other submodules' : '') : 'No role';
    tableRow('portal-directory-body', [name, roles, row.identity_id], { label: 'Select', run: () => {
      el('target-auth-user').value = row.identity_id;
      el('role-action').value = 'grant';
      if (typeof openEditor === 'function') openEditor('role-form'); else el('role-form').scrollIntoView({ block: 'center' });
      el('assign-role').focus({ preventScroll: true });
      message('role-message', 'Selected ' + name + '. Choose a role and save.');
    } });
  }
  if (!rows.length) tableRow('portal-directory-body', ['No one yet.', '', '']);
}
