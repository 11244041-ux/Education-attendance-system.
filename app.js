'use strict';

// Public browser configuration. Never add a service-role key here.
const SUPABASE_URL = 'https://stzxapveaocuzbidpfng.supabase.co';
const SUPABASE_KEY = 'sb_publishable_C1RFQbseyrN2YRnbNZENrQ_h9oHlVL4';
// Temporary presentation path. This is not authorization: only an approved
// Education test account can sign in, and it must be removed after Portal handoff.
const standaloneDemo = new URLSearchParams(window.location.search).get('demo') === '1';
const el = id => document.getElementById(id);
const supportedLanguages = new Set(['pt','en']);
const requestedLanguage = new URLSearchParams(window.location.search).get('lang')?.slice(0,2).toLowerCase();
let interfaceLanguage = supportedLanguages.has(requestedLanguage) ? requestedLanguage : 'pt';
try { interfaceLanguage = supportedLanguages.has(localStorage.getItem('tcms-education-language')) ? localStorage.getItem('tcms-education-language') : interfaceLanguage; } catch (_) {}
const ui = (pt,en) => interfaceLanguage==='en' ? en : pt;
function applyInterfaceLanguage() {
  document.documentElement.lang=interfaceLanguage==='en' ? 'en' : 'pt-MZ';
  document.querySelectorAll('[data-i18n-pt]').forEach(node=>{ node.textContent=node.dataset['i18n'+(interfaceLanguage==='en'?'En':'Pt')]; });
  const select=el('language-select'); if (select) select.value=interfaceLanguage;
}
function setInterfaceLanguage(language) {
  if (!supportedLanguages.has(language)) return;
  interfaceLanguage=language;
  try { localStorage.setItem('tcms-education-language',language); } catch (_) {}
  applyInterfaceLanguage();
  if (typeof render==='function' && state.allowed) render();
}
let session = null;
let generation = 0;
let refreshPromise = null;
let busy = false;
let state = emptyState();
function emptyState() {
  return { allowed: false, employee: null, roles: [], employees: [], students: [], sessions: [], studentAttendance: [], staffAttendance: [], roleCatalog: [], userRoles: [], roleAudit: [], catalog: {} };
}
function message(id, text, error = false) {
  el(id).textContent = text;
  el(id).classList.toggle('error', error);
  if (['operation-message','portal-message'].includes(id)) {
    el(id).setAttribute('role',error ? 'alert' : 'status');el(id).setAttribute('aria-live',error ? 'assertive' : 'polite');
  }
}
const isAdmin = () => state.roles.includes('administrator');
const isTeacher = () => state.roles.includes('teacher');
const managesStudents = () => isAdmin() || isTeacher();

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
  for (const id of ['students-body', 'sessions-body', 'student-records', 'staff-records', 'user-roles-body', 'role-audit-body', 'classes-body', 'enrollments-body', 'assessments-body', 'marks-body', 'mark-history-body', 'teacher-locations-body']) el(id).replaceChildren();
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
    const data = await transport('/rest/v1/rpc/' + name, {
      method: 'POST', body, token: await accessToken()
    });
    if (epoch !== generation) throw new Error('The session changed.');
    return data;
  } catch (error) {
    if (error.status === 401 && epoch === generation) {
      clearSession();
      message('portal-message', 'Your session was rejected. Reopen Education from the TCMS Main Portal.', true);
    }
    throw error;
  }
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

async function signInToStandaloneDemo(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  message('portal-message', 'Signing in to the Education demonstration…');
  try {
    const tokens = await transport('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: el('demo-email').value.trim(), password: el('demo-password').value }
    });
    await setSession(tokens);
  } catch (error) {
    message('portal-message', error.message || 'The demonstration sign-in could not be completed.', true);
  } finally {
    button.disabled = false;
  }
}

function configureStandaloneDemo() {
  if (!standaloneDemo) return;
  el('portal-entry-intro').textContent = 'This temporary direct-access demonstration uses an approved Education test account. TCMS Portal integration is pending.';
  el('standalone-demo').innerHTML = `
    <form id="standalone-demo-form" aria-labelledby="standalone-demo-heading">
      <h2 id="standalone-demo-heading">Standalone demonstration</h2>
      <p class="muted">Temporary direct access for demonstration only. TCMS Portal integration is pending.</p>
      <label for="demo-email">Demo account email</label>
      <input id="demo-email" type="email" autocomplete="username" required>
      <label for="demo-password">Demo account password</label>
      <input id="demo-password" type="password" autocomplete="current-password" required>
      <button type="submit">Open Education demo</button>
    </form>`;
  el('standalone-demo-form').addEventListener('submit', signInToStandaloneDemo);
}

function choices(id, rows, label, placeholder) {
  const select = el(id), previous = select.value;
  select.replaceChildren(new Option(placeholder, ''));
  for (const row of rows) select.add(new Option(label(row), row.id));
  if (rows.some(row => row.id === previous)) select.value = previous;
}
function tableRow(body, values, edit) {
  const row = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value ?? '';
    row.appendChild(cell);
  }
  if (edit) {
    const cell = document.createElement('td'), button = document.createElement('button');
    button.type = 'button'; button.textContent = edit.label; button.addEventListener('click', edit.run);
    cell.appendChild(button); row.appendChild(cell);
  }
  const columns = el(body).closest('table').tHead?.rows[0]?.cells.length || values.length;
  while (row.cells.length < columns) { const cell=document.createElement('td'); cell.textContent='—'; row.appendChild(cell); }
  el(body).appendChild(row);
}
function editAttendance(kind, record) {
  if (typeof navigateWorkspace === 'function') navigateWorkspace(kind === 'student' ? 'attendance' : 'staff',false);
  if (kind === 'student') el('single-attendance').open = true;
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
  const records = state.studentAttendance.filter(row => !filter || row.session_id === filter);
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
    ? profile.display_name + ' · ' + (state.roles.map(role=>(interfaceLanguage==='en' ? {administrator:'Administrator',teacher:'Teacher',staff:'Education staff'} : {administrator:'Administrador',teacher:'Professor',staff:'Equipa de Educação'})[role]||role).join(', ') || ui('Equipa de Educação','Education staff'))
    : ui('O acesso à Educação aguarda aprovação do administrador.','Education access awaits administrator approval.');
  el('data-fields').hidden = !state.allowed;
  const manager = managesStudents();
  for (const id of ['students-section', 'sessions-section', 'student-records-section']) el(id).hidden = !manager;
  el('student-attendance-section').hidden = !isTeacher();
  // The staff editor is placed after the staff table by the workspace shell.
  // Keep the legacy container hidden so an administrator does not see an empty card.
  el('staff-attendance-section').hidden = true;
  const staffEditor=el('staff-attendance-form').closest('.editor-panel');
  if (staffEditor) staffEditor.hidden=!isAdmin();
  el('roles-section').hidden = !isAdmin();
  el('staff-heading').textContent = isAdmin() ? ui('Presenças da equipa de Educação','Education staff attendance') : ui('A minha presença','My staff attendance');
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
  for (const lesson of state.sessions) tableRow('sessions-body', [lesson.title, lesson.session_date, employeeName(lesson.teacher_id)]);
  choices('attendance-session', state.sessions.filter(r => r.teacher_id === profile?.id), r => r.title + ' · ' + r.session_date, 'Choose your class session');
  choices('attendance-student', state.students, r => r.display_name + ' · ' + r.student_number, 'Choose student');
  choices('attendance-employee', state.employees, r => r.display_name, 'Choose staff member');
  choices('session-filter', state.sessions, r => r.title + ' · ' + r.session_date, 'All visible sessions');
  renderAttendance();
  choices('assign-role', state.roleCatalog.map(row => ({ id: row.code, label: row.label })), row => row.label, 'Choose role');
  el('user-roles-body').replaceChildren();
  for (const row of state.userRoles) tableRow('user-roles-body', [row.display_name || 'Portal user', row.auth_user_id, row.role], {
    label: 'Revoke', run: () => {
      el('target-auth-user').value = row.auth_user_id;
      el('assign-role').value = row.role;
      el('role-action').value = 'revoke';
      if (typeof openEditor === 'function') openEditor('role-form'); else el('role-form').scrollIntoView({ block: 'center' });
      message('role-message', 'Review the selected user and role, then save to revoke access.');
    }
  });
  el('role-audit-body').replaceChildren();
  for (const row of state.roleAudit) tableRow('role-audit-body', [row.occurred_at, row.target_auth_user_id,
    row.role, row.action, row.actor_auth_user_id || row.source]);
  renderCatalog();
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
      message('load-message', 'Education access has not been approved. Ask your Education administrator for a role.');
      return false;
    }
    const employee = access.employee, roles = access.roles;
    const manager = roles.some(r => ['administrator', 'teacher'].includes(r));
    const admin = roles.includes('administrator');
    const [employees, students, sessions, studentAttendance, staffAttendance, roleCatalog, userRoles, roleAudit, catalog] = await Promise.all([
      readAll('employees'),
      manager ? readAll('students') : Promise.resolve([]),
      manager ? readAll('sessions') : Promise.resolve([]),
      manager ? readAll('student_attendance') : Promise.resolve([]),
      readAll('staff_attendance'),
      admin ? readAll('roles') : Promise.resolve([]),
      admin ? readAll('user_roles') : Promise.resolve([]),
      admin ? readAll('role_audit') : Promise.resolve([]),
      loadCatalog(manager)
    ]);
    if (epoch !== generation) return false;
    state = { allowed: true, employee, roles, employees, students, sessions, studentAttendance, staffAttendance, roleCatalog, userRoles, roleAudit, catalog };
    if (typeof workspaceDataRefreshed === 'function') workspaceDataRefreshed();
    render();
    message('load-message', employee ? ui('Registos guardados carregados.','Saved records loaded.') : ui('Um administrador deve associar o seu registo de equipa de Educação antes de continuar.','An administrator must link your Education staff record before you can continue.'), !employee);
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
    'staff-attendance-form': ['staff-attendance-submit', 'Save staff attendance'] };
  if (labels[id]) el(labels[id][0]).textContent = labels[id][1];
  if (typeof renderCatalog === 'function') renderCatalog();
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
    p_role: el('assign-role').value, p_grant: el('role-action').value === 'grant'
  });
  if (!result.changed) throw new Error('No change: this role is already in the requested state.');
});
for (const button of document.querySelectorAll('[data-cancel]')) button.addEventListener('click', () => {
  resetForm(button.dataset.cancel);
});
el('session-filter').addEventListener('change', renderAttendance);
el('refresh').addEventListener('click', () => typeof refreshWorkspace === 'function' ? refreshWorkspace() : loadData());
el('language-select').addEventListener('change',event=>setInterfaceLanguage(event.target.value));
applyInterfaceLanguage();
async function signOut() {
  const token = session?.access_token;
  clearSession();
  message('portal-message', 'Signed out of this module.');
  if (token) {
    try { await transport('/auth/v1/logout?scope=local', { method: 'POST', token }); }
    catch { message('portal-message', 'Local data cleared. Server sign-out could not be confirmed; sign out through the portal too.', true); }
  }
}
el('sign-out').addEventListener('click', signOut);
window.educationPortal = Object.freeze({ setSession, signOut, clearSession,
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
configureStandaloneDemo();
window.addEventListener('hashchange', discardLegacyAuthCallback);
