'use strict';

// Public browser configuration. Never add a service-role key here.
const SUPABASE_URL = 'https://stzxapveaocuzbidpfng.supabase.co';
const SUPABASE_KEY = 'sb_publishable_C1RFQbseyrN2YRnbNZENrQ_h9oHlVL4';
const el = id => document.getElementById(id);
let session = null;
let portalGateway = null;
let generation = 0;
let refreshPromise = null;
let busy = false;
let state = emptyState();
function emptyState() {
  return { allowed: false, employee: null, roles: [], employees: [], students: [], sessions: [], studentAttendance: [], staffAttendance: [], roleCatalog: [], userRoles: [], roleAudit: [], accessRequests: [], directory: null, catalog: {}, submodules: null, submodule: null, activityData: {}, full: null };
}
function message(id, text, error = false) {
  el(id).textContent = text;
  el(id).classList.toggle('error', error);
  if (['operation-message','portal-message'].includes(id)) {
    el(id).setAttribute('role',error ? 'alert' : 'status');el(id).setAttribute('aria-live',error ? 'assertive' : 'polite');
  }
}
const isAdmin = () => state.roles.includes('administrator');
const isTeacher = () => state.roles.includes('teacher') && academicView();
const managesStudents = () => academicView() && (isAdmin() || isTeacher());

async function transport(path, { method = 'GET', body, token, prefer } = {}) {
  let response;
  try {
    response = await fetch(SUPABASE_URL + path, {
      method,
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(prefer ? { Prefer: prefer } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw new Error('The service could not be reached. Check your connection.');
  }
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    const error = new Error(data?.code === '23505'
      ? 'This record already exists. Refresh and use Correct to change attendance.'
      : data?.message || data?.msg || data?.error_description || 'Request failed (' + response.status + ').');
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

function clearSession() {
  const previousGateway = portalGateway;
  portalGateway = null;
  previousGateway?.clear();
  document.body.classList.add('auth-view');
  if (typeof resetWorkspaceUI === 'function') resetWorkspaceUI();
  generation++;
  session = null;
  refreshPromise = null;
  busy = false;
  state = emptyState();
  el('workspace').hidden = true;
  el('portal-entry').hidden = false;
  message('portal-message', '');
  el('identity').textContent = '';
  for (const id of ['students-body', 'sessions-body', 'student-records', 'staff-records', 'user-roles-body', 'role-audit-body', 'access-requests-body', 'portal-directory-body', 'classes-body', 'enrollments-body', 'assessments-body', 'marks-body', 'mark-history-body', 'teacher-locations-body', 'activity-body', 'activity-totals-body', 'partner-visits-body', 'activity-programs-body', 'activity-pics-body', 'submodule-cards']) el(id).replaceChildren();
  el('data-fields').hidden = true;
  for (const form of document.querySelectorAll('form')) form.reset();
  for (const field of document.querySelectorAll('input[type=hidden]')) field.value = '';
  for (const select of document.querySelectorAll('#workspace select:not([data-static])')) select.replaceChildren();
  for (const element of document.querySelectorAll('#workspace .message')) { element.textContent = ''; element.classList.remove('error'); }
}

async function accessToken() {
  if (!session) throw new Error('Sign in to continue.');
  if (session.expires_at > Date.now() + 60000) return session.access_token;
  if (!session.refresh_token) {
    clearSession();
    throw new Error('Your session expired. Reopen Education from the TCMS Main Portal.');
  }
  if (!refreshPromise) {
    const epoch = generation;
    const refreshToken = session.refresh_token;
    refreshPromise = (async () => {
      try {
        const data = await transport('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: refreshToken }
        });
        if (epoch !== generation) throw new Error('The session changed.');
        session = { ...session, ...data, expires_at: Date.now() + data.expires_in * 1000 };
        return session.access_token;
      } catch (error) {
        if (epoch === generation) {
          clearSession();
          message('portal-message', 'Your session could not be refreshed. Reopen Education from the TCMS Main Portal.', true);
        }
        throw error;
      } finally {
        if (epoch === generation) refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

async function rpc(name, body = {}) {
  const epoch = generation;
  try {
    const data = portalGateway ? await portalGateway.request(name, body) : await transport('/rest/v1/rpc/' + name, {
      method: 'POST', body, token: await accessToken()
    });
    if (epoch !== generation) throw new Error('The session changed.');
    return data;
  } catch (error) {
    if ((error.status === 401 || (portalGateway && error.status === 403)) && epoch === generation) {
      clearSession();
      message('portal-message', 'Your session was rejected. Reopen Education from the TCMS Main Portal.', true);
    }
    throw error;
  }
}

// Same-page integration only: the trusted bootstrap supplies the reviewed gateway.
// This changes data transport, not Education's screens or database permissions.
async function setGateway(gateway) {
  if (!gateway || typeof gateway.request !== 'function' || typeof gateway.clear !== 'function') throw new Error('Invalid Portal gateway.');
  clearSession();
  portalGateway = gateway;
  session = { external: true };
  el('portal-entry').hidden = true;
  el('workspace').hidden = false;
  document.body.classList.remove('auth-view');
  return loadData();
}
async function readAll(resource, domain = false) {
  const result = [];
  for (let offset = 0; ; ) {
    const rows = await rpc(domain ? 'education_domain_list' : 'education_list_records', { p_resource: resource, p_limit: 500, p_offset: offset });
    if (!Array.isArray(rows)) throw new Error('The database returned an unexpected response.');
    result.push(...rows);
    if (!rows.length) return result;
    offset += rows.length;
  }
}

// An operation the database or Portal connection may not offer yet: null hides its table.
async function readOptional(name) {
  try { const rows = await rpc(name); return Array.isArray(rows) ? rows : null; }
  catch (error) { if (error.code === '22023' || error.status === 400 || error.status === 404) return null; throw error; }
}
// "Education staff" is the placeholder for someone whose name the Portal never sent.
const personName = name => !name || name === 'Education staff' ? 'Name not sent by the Portal' : name;
// Older databases have no access requests; the table is then hidden.
async function readAccessRequests() {
  try {
    const rows = await rpc('education_list_access_requests');
    if (!Array.isArray(rows)) throw new Error('The database returned an unexpected response.');
    return rows;
  } catch (error) {
    if (error.code === '22023' || error.status === 400 || error.status === 404) return null;
    throw error;
  }
}

// Called by the trusted portal in the same page, after the Portal session handoff.
// Tokens remain in memory; no localStorage, URL tokens, or cross-window messages.
async function setSession(tokens) {
  clearSession();
  const epoch = generation;
  if (!tokens?.access_token) throw new Error('A signed-in portal session is required.');
  let user;
  try {
    user = await transport('/auth/v1/user', { token: tokens.access_token });
    if (!user?.id) throw new Error('The session did not identify a user.');
  } catch (error) {
    if (epoch === generation) {
      message('portal-message', 'Education could not verify your session. Reopen Education from the TCMS Main Portal.', true);
    }
    throw error;
  }
  if (epoch !== generation) return;
  session = {
    access_token: tokens.access_token, refresh_token: tokens.refresh_token,
    expires_at: tokens.expires_at ? tokens.expires_at * 1000 : Date.now() + (tokens.expires_in || 300) * 1000,
    user
  };
  el('portal-entry').hidden = true;
  el('workspace').hidden = false;
  document.body.classList.remove('auth-view');
  await loadData();
}

function choices(id, rows, label, placeholder) {
  const select = el(id), previous = select.value;
  select.replaceChildren(new Option(placeholder, ''));
  for (const row of rows) select.add(new Option(label(row), row.id));
  if (rows.some(row => row.id === previous)) select.value = previous;
}
// Status chips with text and colour (never colour alone), as in Google Classroom
// and OpenEMIS status labels. Cell text is unchanged for search and filters.
const statusTone = { active:'positive', present:'positive', completed:'neutral', inactive:'muted', archived:'muted', withdrawn:'muted', absent:'negative', late:'warning' };
const toneFor = value => { const key = value.toLowerCase(); return statusTone[key] || (key.startsWith('taken ·') ? 'positive' : key.startsWith('partial ·') ? 'warning' : key === 'not taken' ? 'muted' : null); };
// Each cell carries its column name so narrow screens can show rows as cards.
function labelCells(row, table) {
  const heads = table?.tHead?.rows[0]?.cells; if (!heads) return;
  [...row.cells].forEach((cell, index) => { const head = heads[index]; if (head && cell.colSpan === 1) cell.dataset.label = window.tcmsI18n ? window.tcmsI18n.original(head) : head.textContent; });
}
function tableRow(body, values, edit) {
  const row = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    const status = typeof value === 'string' ? toneFor(value) : null;
    if (status) { const pill = document.createElement('span'); pill.className = 'status-pill'; pill.dataset.tone = status; pill.textContent = value; cell.appendChild(pill); }
    else cell.textContent = value ?? '';
    row.appendChild(cell);
  }
  if (edit) {
    const cell = document.createElement('td'), button = document.createElement('button');
    button.type = 'button'; button.textContent = edit.label; button.addEventListener('click', edit.run);
    cell.appendChild(button); row.appendChild(cell);
  }
  const columns = el(body).closest('table').tHead?.rows[0]?.cells.length || values.length;
  labelCells(row, el(body).closest('table'));
  while (row.cells.length < columns) { const cell=document.createElement('td'); cell.textContent='—'; row.appendChild(cell); }
  el(body).appendChild(row);
}
function editAttendance(kind, record) {
  if (typeof navigateWorkspace === 'function') navigateWorkspace(kind === 'student' ? 'attendance' : 'staff',false);
  if (kind === 'student') el('single-attendance').open = true;
  if (kind === 'staff' && typeof openEditor === 'function') openEditor('staff-attendance-form');
  el(kind + '-record-id').value = record.id;
  if (kind === 'student') {
    el('attendance-session').value = record.session_id;
    updateAttendanceStudents();
    el('attendance-student').value = record.student_id;
  } else {
    el('attendance-employee').value = record.employee_id;
    el('staff-date').value = record.attendance_date;
  }
  el(kind + '-status').value = record.status;
  el(kind + '-attendance-submit').textContent = 'Save correction';
  el(kind + '-attendance-form').scrollIntoView({ block: 'center' });
  el(kind + '-status').focus({preventScroll:true});
  message(kind + '-attendance-message', 'Editing an existing record.');
}
function renderAttendance() {
  const students = new Map(state.students.map(row => [row.id, row]));
  const employees = new Map(state.employees.map(row => [row.id, row]));
  const sessions = new Map(state.sessions.map(row => [row.id, row]));
  el('student-records').replaceChildren();
  const filter = el('session-filter').value;
  const records = state.studentAttendance.filter(row => (!filter || row.session_id === filter) && (!state.submodule || sessions.has(row.session_id)));
  for (const row of records) {
    const lesson = sessions.get(row.session_id);
    tableRow('student-records', [lesson?.title || row.session_id, lesson?.session_date,
      students.get(row.student_id)?.display_name || row.student_id, row.status], {
      label: 'Correct', run: () => editAttendance('student', row)
    });
    el('student-records').lastElementChild.lastElementChild.hidden =
      !isTeacher() || lesson?.teacher_id !== state.employee?.id || !catalogCanTeach(lesson?.class_id);
  }
  el('student-count').textContent = records.length + ' student attendance record(s).';
  el('staff-records').replaceChildren();
  for (const row of state.staffAttendance) {
    tableRow('staff-records', [employees.get(row.employee_id)?.display_name || row.employee_id,
      row.attendance_date, row.status], isAdmin() ? { label: 'Correct', run: () => editAttendance('staff', row) } : null);
  }
  el('staff-count').textContent = state.staffAttendance.length + ' staff attendance record(s).';
}
function render() {
  const profile = state.employee;
  el('identity').textContent = profile
    ? profile.display_name + ' · ' + (state.roles.map(roleName).join(', ') || 'Education staff')
    : 'Education access awaits administrator approval.';
  el('data-fields').hidden = !state.allowed;
  const manager = managesStudents();
  for (const id of ['students-section', 'sessions-section', 'student-records-section']) el(id).hidden = !manager;
  el('student-attendance-section').hidden = !isTeacher();
  el('staff-attendance-section').hidden = true;
  const staffEditor=el('staff-attendance-form').closest('.editor-panel');
  if (staffEditor) staffEditor.hidden=!isAdmin();
  el('roles-section').hidden = !isAdmin();
  el('staff-heading').textContent = isAdmin() ? 'Education staff attendance' : 'My staff attendance';
  el('students-body').replaceChildren();
  for (const student of state.students) tableRow('students-body', [student.student_number, student.display_name,
    catalogFind('locations',student.location_id)?.name || 'Needs location review',student.active ? 'Active' : 'Inactive'], {
    label: 'Edit', run: () => {
      el('student-id').value = student.id;
      el('student-number').value = student.student_number;
      el('student-name').value = student.display_name;
      el('student-location').value = student.location_id || '';
      el('student-active').value = String(student.active ?? true);
      el('student-submit').textContent = 'Save changes';
      if (typeof openEditor === 'function') openEditor('student-form');
      el('student-name').focus();
    }
  });
  el('sessions-body').replaceChildren();
  const employeeName = id => state.employees.find(row => row.id === id)?.display_name || id;
  // Attendance-taken indicator per session (PowerTeacher marks a submitted register green).
  const takenLabel = lesson => {
    const recorded = state.studentAttendance.filter(row => row.session_id === lesson.id).length;
    const expected = typeof catalogRows === 'function' && lesson.class_id ? catalogRows('enrollments').filter(row => row.class_id === lesson.class_id && catalogEligible(row, lesson.session_date)).length : 0;
    if (!recorded) return 'Not taken';
    return expected && recorded >= expected ? 'Taken · ' + recorded + '/' + expected : 'Partial · ' + recorded + (expected ? '/' + expected : '');
  };
  for (const lesson of state.sessions) tableRow('sessions-body', [lesson.title, lesson.session_date, employeeName(lesson.teacher_id), takenLabel(lesson)]);
  choices('attendance-session', state.sessions.filter(r => r.teacher_id === profile?.id), r => r.title + ' · ' + r.session_date, 'Choose your class session');
  choices('attendance-student', state.students, r => r.display_name + ' · ' + r.student_number, 'Choose student');
  choices('attendance-employee', state.employees, r => r.display_name, 'Choose staff member');
  choices('session-filter', state.sessions, r => r.title + ' · ' + r.session_date, 'All visible sessions');
  renderAttendance();
  choices('assign-role', state.roleCatalog.map(row => ({ id: row.code, label: row.label })), row => row.label, 'Choose role');
  updateRoleFields();
  el('user-roles-body').replaceChildren();
  for (const row of state.userRoles) tableRow('user-roles-body', [personName(row.display_name), row.auth_user_id, row.submodule_code ? roleName(row.role) + ' · ' + submoduleName(row.submodule_code) : roleName(row.role)], {
    label: 'Revoke', run: () => {
      el('target-auth-user').value = row.auth_user_id;
      el('assign-role').value = row.role; updateRoleFields();
      if (row.submodule_code) el('assign-submodule').value = row.submodule_code;
      el('role-action').value = 'revoke';
      if (typeof openEditor === 'function') openEditor('role-form'); else el('role-form').scrollIntoView({ block: 'center' });
      message('role-message', 'Review the selected user and role, then save to revoke access.');
    }
  });
  el('role-audit-body').replaceChildren();
  for (const row of state.roleAudit) tableRow('role-audit-body', [row.occurred_at, row.target_auth_user_id,
    row.submodule_code ? roleName(row.role) + ' · ' + submoduleName(row.submodule_code) : roleName(row.role), row.action, row.actor_auth_user_id || row.source]);
  if (typeof renderAccessRequests === 'function') renderAccessRequests();
  if (typeof renderPortalDirectory === 'function') renderPortalDirectory();
  renderCatalog();
  renderActivities();
  if (typeof renderWorkspaceUI === 'function') renderWorkspaceUI();
}

async function loadData() {
  if (busy || !session) return false;
  const epoch = generation;
  busy = true;
  if (typeof updateBusyUI === 'function') updateBusyUI();
  el('data-fields').disabled = true;
  message('load-message', 'Loading records…');
  try {
    const access = await rpc('education_get_access');
    if (epoch !== generation) return false;
    if (!access.allowed) {
      if (typeof resetWorkspaceUI === 'function') resetWorkspaceUI();
      state = emptyState(); render();
      message('load-message', access.request_status === 'pending' ? 'Your access request has been received. An Education administrator must approve it before you can continue.'
        : access.request_status === 'rejected' ? 'Your Education access request was not approved. Contact your Education administrator.'
        : 'Education access has not been approved. Ask your Education administrator for a role.');
      return false;
    }
    const employee = access.employee, roles = access.roles;
    // Older databases return no submodule list; then the roles cover the whole module.
    const held = Array.isArray(access.submodules) ? access.submodules : null, previous = state.submodule;
    const manager = held ? held.some(row => academicCodes.includes(row.code)) : roles.some(r => ['administrator', 'teacher'].includes(r));
    const admin = roles.includes('administrator');
    const [employees, students, sessions, studentAttendance, staffAttendance, roleCatalog, userRoles, roleAudit, accessRequests, directory, catalog, activityData] = await Promise.all([
      readAll('employees'),
      manager ? readAll('students') : Promise.resolve([]),
      manager ? readAll('sessions') : Promise.resolve([]),
      manager ? readAll('student_attendance') : Promise.resolve([]),
      readAll('staff_attendance'),
      admin ? readAll('roles') : Promise.resolve([]),
      admin ? readAll('user_roles') : Promise.resolve([]),
      admin ? readAll('role_audit') : Promise.resolve([]),
      admin ? readAccessRequests() : Promise.resolve([]),
      admin ? readOptional('education_portal_directory') : Promise.resolve(null),
      loadCatalog(manager), loadActivities(held)
    ]);
    if (epoch !== generation) return false;
    state = { allowed: true, employee, roles, employees, students, sessions, studentAttendance, staffAttendance, roleCatalog, userRoles, roleAudit, accessRequests, directory, catalog,
      submodules: held, submodule: null, activityData, full: { roles, sessions, catalog } };
    chooseSubmodule(previous);
    if (typeof workspaceDataRefreshed === 'function') workspaceDataRefreshed();
    render();
    message('load-message', employee ? 'Saved records loaded.' : 'An administrator must link your Education staff record before you can continue.', !employee);
    return !!employee;
  } catch (error) {
    if (epoch === generation) {
      message('load-message', 'Could not load records: ' + error.message + ' Try Refresh records. Contact your administrator if this continues.', true);
      // Fail closed rather than leave controls enabled with stale roles or data.
      state = emptyState(); render();
    }
    return false;
  } finally {
    if (epoch === generation) {
      busy = false;
      el('data-fields').disabled = !state.employee;
      if (typeof updateBusyUI === 'function') updateBusyUI();
    }
  }
}

function resetForm(id) {
  el(id).reset();
  if (typeof clearFormErrors === 'function') clearFormErrors(el(id));
  for (const field of el(id).querySelectorAll('input[type=hidden]')) field.value = '';
  const labels = { 'student-form': ['student-submit', 'Save student'],
    'student-attendance-form': ['student-attendance-submit', 'Save student attendance'],
    'staff-attendance-form': ['staff-attendance-submit', 'Save staff attendance'],
    'activity-form': ['activity-submit', 'Save activity'] };
  if (labels[id]) el(labels[id][0]).textContent = labels[id][1];
  if (typeof renderCatalog === 'function') renderCatalog();
  if (id.startsWith('activity-')) renderActivitiesAndTables();
  if (id === 'role-form') updateRoleFields();
}
function bindSave(formId, messageId, action) {
  el(formId).addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !state.employee) return;
    const epoch = generation;
    busy = true; el('data-fields').disabled = true;
    if (typeof updateBusyUI === 'function') updateBusyUI();
    message('operation-message','');
    message(messageId, 'Saving…');
    try {
      await action();
      if (epoch !== generation) return;
      resetForm(formId);
      message(messageId, 'Saved.');
      message('operation-message','Saved successfully. Refreshing records…');
      busy = false;
      const refreshed = await loadData();
      if (epoch === generation) message('operation-message',refreshed ? 'Saved successfully. Records are up to date.' : 'Saved successfully, but records could not be refreshed. Do not submit again; use Refresh records.');
    } catch (error) {
      if (epoch === generation) {
        const rejected = ['23505','23514','23503','23502','42501','40001','22023','P0002'].includes(error.code);
        const text=(rejected ? 'Not saved: ' : 'Save could not be confirmed: ') + error.message + ' Refresh before retrying.';
        message(messageId,text,true); message('operation-message',text,true);
      }
    } finally {
      if (epoch === generation) { busy = false; el('data-fields').disabled = !state.employee; if (typeof updateBusyUI === 'function') updateBusyUI(); }
    }
  });
}
function requiredText(id) {
  const value = el(id).value.trim();
  if (!value) throw new Error('Enter a value, not only spaces.');
  return value;
}
bindSave('student-form', 'student-message', async () => {
  if (!managesStudents()) throw new Error('A teacher or administrator role is required.');
  const id = el('student-id').value;
  const result = await rpc('education_save_student_profile', {
    p_id: id || null, p_student_number: requiredText('student-number'), p_display_name: requiredText('student-name'),
    p_location_id: el('student-location').value, p_active: el('student-active').value === 'true'
  });
  if (!result?.length) throw new Error('No record was changed. Refresh your permissions.');
});
bindSave('session-form', 'session-message', async () => {
  if (!managesStudents()) throw new Error('A teacher or administrator role is required.');
  const result = await rpc('education_create_class_session', {
    p_title: requiredText('session-title'), p_session_date: el('session-date').value, p_class_id: el('session-class').value
  });
  if (!result?.length) throw new Error('No session was created.');
});
for (const kind of ['student', 'staff']) {
  bindSave(kind + '-attendance-form', kind + '-attendance-message', async () => {
    if (kind === 'student' ? !isTeacher() : !isAdmin()) throw new Error('Your role cannot record this attendance.');
    const id = el(kind + '-record-id').value;
    const body = { p_id: id || null, p_status: el(kind + '-status').value,
      ...(kind === 'student'
        ? { p_session_id: el('attendance-session').value, p_student_id: el('attendance-student').value }
        : { p_employee_id: el('attendance-employee').value, p_attendance_date: el('staff-date').value }) };
    const result = await rpc('education_save_' + kind + '_attendance', body);
    if (!result?.length) throw new Error('No record was changed. Refresh your permissions.');
  });
}
bindSave('role-form', 'role-message', async () => {
  if (!isAdmin()) throw new Error('An Education administrator role is required.');
  const result = await rpc('education_assign_role', {
    p_target_auth_user_id: requiredText('target-auth-user'),
    p_role: el('assign-role').value, p_grant: el('role-action').value === 'grant',
    ...(state.submodules ? { p_submodule: el('assign-role').value === 'staff' ? null : el('assign-submodule').value } : {})
  });
  if (!result.changed) throw new Error('No change: this role is already in the requested state.');
});
for (const button of document.querySelectorAll('[data-cancel]')) button.addEventListener('click', () => {
  resetForm(button.dataset.cancel);
});
el('session-filter').addEventListener('change', renderAttendance);
el('refresh').addEventListener('click', () => typeof refreshWorkspace === 'function' ? refreshWorkspace() : loadData());
async function signOut() {
  const external = portalGateway;
  const token = session?.access_token;
  clearSession();
  message('portal-message', 'Signed out of this module.');
  if (external?.signOut) {
    try { await external.signOut(); }
    catch { message('portal-message', 'Module data cleared. Complete sign-out in the Portal.', true); }
    return;
  }
  if (token) {
    try { await transport('/auth/v1/logout?scope=local', { method: 'POST', token }); }
    catch { message('portal-message', 'Local data cleared. Server sign-out could not be confirmed; sign out through the portal too.', true); }
  }
}
el('sign-out').addEventListener('click', signOut);
window.educationPortal = Object.freeze({ setSession, setGateway, signOut, clearSession,
  getAccess: () => rpc('education_get_access') });

// Older recovery emails may still land here. Discard their credentials.
function discardLegacyAuthCallback() {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (!url.searchParams.has('code') &&
      !['access_token', 'refresh_token', 'error', 'error_code'].some(key => fragment.has(key))) return;

  url.searchParams.delete('code');
  history.replaceState(null, '', url.pathname + url.search);
  if (!session) message('portal-message', 'Manage your account and password through the TCMS Main Portal.');
}
discardLegacyAuthCallback();
window.addEventListener('hashchange', discardLegacyAuthCallback);
