# TCMS — Education and Vocational Training

Module 02 of the Tzu Chi Mozambique System. Manage student profiles, class sessions, and student/staff attendance using Education-specific roles and a module-valid session supplied through a trusted Portal handoff.

**Status:** the owner reports applying migrations 001–004, and read-only checks confirmed the access/catalog RPCs exist and reject anonymous execution. The workspace UX release is frontend-only and needs no new SQL. Hosted acceptance testing and the separate-project Portal identity contract remain pending. See [UI/UX release notes](docs/UI_UX_UPDATE.md), [catalog upgrade](supabase/CATALOG_UPGRADE.md), and [earlier access upgrade](supabase/TCMS_UPGRADE.md).

## Run locally

Requires Python 3, a modern browser, and HTTPS access to the configured Supabase project. No package installation or build step is required.

From this repository's root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open the local server in a browser. A direct visit displays instructions to open Education from the Main Portal. Use the mocked browser suites to test the handoff locally. An employee profile alone no longer grants entry. If the port is occupied, select another port. Apply migrations and assign roles using [TCMS upgrade steps](supabase/TCMS_UPGRADE.md).

## Releasing web changes

After changing any web file (HTML, CSS or JavaScript), run `node scripts/stamp-release.cjs` and commit the result. It gives each release its own file addresses and writes `version.json`. A browser that still holds an older page (GitHub Pages lets browsers keep it for up to 10 minutes) checks `version.json` and reloads once from a new address, so people see a release as soon as it is deployed. `node supabase/tests/release-refresh.cjs` fails if the stamp is out of date.

## Architecture

`index.html`, `styles.css`, `app.js`, `catalog.js`, `submodules.js`, and `workspace.js` contain the UI, styles, and behavior. The browser uses Supabase Auth plus authenticated RPCs under `/rest/v1/rpc/`; it never requests database tables directly. The Python server only serves files; records are stored remotely. The old `training_sessions`/`attendance_records` records are not used or migrated.

The Supabase URL and browser publishable key are constants in `app.js`; the app does not read environment variables. Publishable keys are intended for browser use. RLS stays enabled, browser table grants are revoked, and RPCs explicitly enforce identity, module membership, and operation permissions. Never put service-role keys or other privileged credentials in the frontend. Confirm this project is the team's agreed development project before changing configuration.

## Catalog, enrollment, and assessments

The prepared migration-004 release adds Ndeja, Kura, Metuchira; Vocational Training and Cram School; Electricity, Mechanics, Sewing, Bakery; Cram grades 1–8 and shifts; enrollment; and 0–20 assessments. Each teacher has one assigned location, while administrators manage all three. Assigned teachers enter marks and administrators read them. Enrollment dates control attendance/mark eligibility. Corrections use mark revisions and audit history. See [catalog setup, API, and ER diagram](supabase/CATALOG_UPGRADE.md).

Existing records are preserved. Administrators explicitly classify older students/sessions; no location is guessed. New classes and enrollments must be established before teaching workflows can write records. The current webpage requires index.html, app.js, catalog.js, submodules.js, workspace.js, styles.css, and assets/, and migration 004.

## Submodules

Education has three submodules: School Education, Vocational Training and Activities. Each administrator, teacher or person-in-charge role belongs to one of them. This needs migration `20261222120000_education_submodules.sql`; without it the module works as one workspace. See [submodules, data effects and deployment order](supabase/SUBMODULES_UPGRADE.md).

## Workspace usability

The signed-in interface has a role-based dashboard and separate Students, Classes, Enrollment, Sessions, Attendance, Assessments, Staff/My attendance, and Administration views. Tables support search, selected location/status filters, ten-row pagination, counts and empty states. The class attendance register saves changed students through existing authorized RPCs and shows individual outcomes. Refresh resolves unconfirmed saves before retry; sign-out clears drafts and stops subsequent writes. The Portal entry screen retains the supplied illustration.

73 new stateful UX checks and 37 automated axe WCAG A/AA scans passed. Full legal compliance and WCAG conformance are not established by automated checks; see [scope, commands, and remaining reviews](docs/UI_UX_UPDATE.md).

## Portal entry screen

Education has no password sign-in or recovery form. The illustrated entry screen directs users to the Main Portal. Its responsive presentation is covered by `node supabase/tests/login-layout.cjs`.

## Roles and workflows

- Administrators and teachers create and edit student profiles.
- Teachers create their own class sessions and record/correct student attendance for assigned sessions.
- Administrators create/assign sessions and read student attendance, but cannot record it unless they also hold the teacher role and are assigned to that session.
- Administrators record/correct Education staff attendance. Approved `staff` users see only their own staff attendance.
- Student and staff attendance have separate tables, use stable UUID references, and reject duplicate student/session or employee/date pairs.
- Administrators grant/revoke Education roles using an existing Portal Auth UUID. Every actual role change is audited; users cannot grant themselves access, and the last administrator cannot be removed.
- No Education role means no module access; there is no automatic module enrollment.
- Use **Correct** to edit attendance. There is no deletion UI or student login flow.

## General portal integration

Portal owns identity, account creation, passwords, status, and canonical personal information; Education owns module permissions. The Education workspace requires a trusted handoff. The existing adapter verifies the supplied session with the module project. Fernando’s updated architecture uses a separate Portal project: its identity-verification and account-mapping contract is pending. A Portal token must not be assumed valid in this project, and accounts must not be merged by matching email. Invitations and MFA belong to Portal. The adapter below currently accepts a session valid in this module project, after all deferred scripts have loaded. Cross-project exchange is not implemented:

```js
await window.educationPortal.setSession(portalSupabaseSession);
const { allowed, roles } = await window.educationPortal.getAccess();
```

Pass the standard Supabase session object (`access_token`, `refresh_token`, `expires_at` in Unix seconds). The module verifies the user, checks approval, and refreshes expiring tokens. Calls carry that user's access token; repeated session changes clear prior data and ignore stale responses. Portal can use `education_get_access` with its own authenticated client to enable/disable its Education card; other modules' access remains unchanged. The actual Portal code is not in this repository.

Tokens remain in memory; reloading the page requires a new Portal handoff. No tokens are stored in browser storage or accepted from cross-window messages. Legacy recovery callbacks are discarded. The portal should supply normal sessions only through trusted same-page code, never an arbitrary message handler. Portal-wide sign-out should call `window.educationPortal.clearSession()` to remove module data; the module's Sign out button additionally requests local Supabase session revocation. Do not log or paste session objects into chat.

Restricted development environments need outbound HTTPS access to `stzxapveaocuzbidpfng.supabase.co`. A proxy CONNECT 403 indicates a network restriction before reaching Supabase. Errors returned by Supabase itself require checking its configuration and policies separately.

## Handoff and validation

See [INTEGRATION.md](INTEGRATION.md) for the handoff and [SDS-TCMS2-Education-W01.md](SDS-TCMS2-Education-W01.md) for scope, API, security decisions, meeting alignment, and remaining team agreements.

The meeting record calls for centralized Portal personal information. Existing Education profiles are preserved as a compatibility bridge for attendance IDs; newly approved accounts receive a generic bridge label instead of copied personal information. Canonical display names/account status must be integrated when the Portal owner supplies its profile/API contract. Existing tables are not destructively renamed to the proposed `Tbl02...` convention before team approval.

The user reports applying migrations 001–003, testing own-profile isolation, and assigning test administrator/teacher roles. Read-only checks confirmed the earlier tables deny anonymous access and the migration-003 access RPC now exists and denies anonymous execution. The migrations were run by the user, not this agent. Full Portal acceptance tests still need the Portal owner and real test sessions.

- 34 historical migration-002 database checks and 83 current TCMS RPC/database checks passed with simulated Supabase Auth identities.
- The prior release passed 128 browser checks with mocked APIs, including role grants/revocation review, audit display, RPC-only requests, access gating, attendance/profile workflows, portal handoff, token refresh, password recovery, and illustrated-auth/workspace transitions.
- These tests do not establish authenticated behavior in the hosted project. No real employee credentials were used and no hosted records were changed.
- Refresh still downloads all permitted records before filtering locally; larger deployments should add server-side filtering/pagination.
- Portal embedding, real Auth-token lifecycle, and hosted allowed/denied requests require end-to-end acceptance tests.

Run new database tests as documented in [Catalog upgrade](supabase/CATALOG_UPGRADE.md); the earlier suites remain historical regression checks. The catalog suite passes 102 checks, with simulated Auth and legacy fixtures. Browser tests require Node.js, Playwright, and Chromium:

```sh
node supabase/tests/browser.cjs
```

They start an isolated local server, intercept all Supabase requests, and never write to a hosted project. Chromium defaults to `/usr/bin/chromium`; override with `CHROMIUM_PATH`. In this cloud environment Playwright is already available. Elsewhere install Playwright into an external test directory and add its `node_modules` to `NODE_PATH`.

These validation results describe the setup session, not ongoing service availability.
