# TCMS Education UI standards

Prepared 21 December 2026 in response to the 16 December request for consistent UI/UX across TCMS modules. Frontend-only: no database, RPC, Edge Function or permission change.

Until the General SDS publishes shared tokens, Module 02 follows the TCMS Portal light theme (`tcms-portal/css/styles.css?v=tcms11`). All values live as CSS custom properties at the top of `styles.css`; components use the tokens instead of hard-coded values.

## Logo

- The Tzu Chi mark and the **TCMS** wordmark, with "Tzu Chi Mozambique System · Module 02", appear on the Portal entry card and above the workspace title, as in the Portal header.
- Asset: `assets/tcms-mark.webp` (320 × 173, cropped from the Portal's `tzu-blue.png` the same way the Portal crops it). It is decorative (`alt=""`) because the wordmark text sits beside it. It is also the favicon.

## Colours

| Token | Value | Use | Portal source |
| --- | --- | --- | --- |
| `--tcms-primary` | `#1763bd` | Primary buttons, stat numbers, focus ring | `--action` |
| `--tcms-secondary` | `#147a62` | Eyebrows, selected navigation, badges | `--green` |
| `--tcms-canvas` / `--tcms-surface` / `--tcms-soft` | `#f2f6fa` / `#fff` / `#edf3f9` | Page, cards, table headers | `--canvas` / `--surface` / `--soft` |
| `--tcms-text` / `--tcms-muted` | `#132e49` / `#536a80` | Body and secondary text | `--text` / `--muted` |
| `--tcms-border` / `--tcms-control` | `#dce5ee` / `#a8bacb` | Card and input borders | `--border` / `--control` |
| `--tcms-danger` | `#b42318` | Errors | `--danger` |
| `--tcms-success` | `#1c6b45` | Saved / loaded messages | Module |

## Typography

Font: `"Segoe UI", Arial, sans-serif` (Portal font). Body 16 px, line height 1.6.

| Token | Size | Weight | Use |
| --- | --- | --- | --- |
| `--tcms-text-2xl` | clamp(1.75rem, 3.1vw, 2.5rem) | 700 | h1 page title |
| `--tcms-text-xl` | 1.35rem | 700 | h2 section heading |
| `--tcms-text-lg` | 1.15rem | 700 | h3 sub-heading |
| `--tcms-text-md` | 1rem | 400 | Body, inputs (kept at 16 px to avoid iOS zoom) |
| `--tcms-text-sm` | .875rem | 650 | Labels, buttons, navigation, table headers, helper text |
| `--tcms-text-xs` | .75rem | 800, uppercase | Eyebrows, navigation group titles, badges |

## Buttons and controls

- **Primary**: filled `--tcms-primary`, white text. **Secondary** (`.secondary`): white with a primary outline. **Danger** (`.danger`): white with a red outline.
- All buttons and inputs: 44 px minimum height, 9 px radius, .875rem / 650 button text. Cards use a 14 px radius.

## Language and appearance

Updated 22 Dec 2026 (module owner's decision): Education now offers the same switches as the Portal header.

- **Language:** EN (default), PT (pt-MZ) and 中文 (zh-Hant). `i18n.js` translates every label, button, table header, status, placeholder and message that the module shows. The application still writes English internally, so saved data, form values and filters don't depend on the language.
- **Appearance:** light, dark and system (☀ / ☾ / ◐). The dark tokens follow the Portal's dark theme, with the green action colour `#78ddb0`.
- The Portal can open Education with `?lang=` and `?theme=` (see `integration/README.md`). Otherwise the module remembers the user's last choice.
- **Phones (700 px and narrower):** each record table becomes a stack of cards with labelled fields, so names don't wrap letter by letter and the Edit buttons stay visible.

## Checks

`node supabase/tests/workspace-ux.cjs` asserts that the page language is `en`, that no language selector remains, that the logo loads, and that no Portuguese text is visible. The browser, login-layout and axe accessibility suites also pass.

## Layout (22 Dec 2026 UX update)

- **App bar:** inside the Portal frame, the brand lock-up and module title share one short row. Refresh and Sign out sit together in the account card as secondary buttons, and the "Saved records loaded" status sits under the user's scope, so no button floats on a row by itself.
- **One main action per section:** each section has one primary button beside its heading (Add student, Create class, Enroll a student, Create session, Create assessment, Record staff attendance, Grant or revoke a role). It opens the form and moves focus to its first field. When a role can't use the form, the button is hidden.
- **Row actions:** Edit buttons in tables use the outline (secondary) style, so the section's main action stands out.
- **Navigation:** the sidebar is wider, so group titles fit on one line.

## Patterns from established education systems (22 Dec 2026)

These changes follow conventions from widely used school systems, adapted to this module. They change only the UI: the existing RPCs and validation are untouched.

| Reference system | Pattern in the reference | Change in Module 02 |
| --- | --- | --- |
| Moodle Attendance activity ([docs](https://docs.moodle.org/500/en/Attendance_activity)) | Each status (Present, Absent, Late, Excused) is a column the teacher clicks per student. Clicking a column heading sets every student. | The class register uses one-tap Present / Absent / Late buttons on each student row instead of a drop-down. "Mark all present" remains. |
| PowerTeacher (PowerSchool) attendance ([guide](https://www.ednet.ns.ca/inschool/files_inschool/taking_attendance_in_powerteacher_user_guide.pdf)) | Choose a code, then click a student to apply it. A section's indicator turns green once attendance is submitted. | The Sessions table has an Attendance column: "Taken · n/n", "Partial · n/n" or "Not taken". |
| Moodle and OpenEMIS attendance summaries ([OpenEMIS](https://support.openemis.org/classroom/category/institutions/student-attendance/)) | Present, absent and late totals are shown for the class. | A live tally above the register: Present, Absent, Late and Not marked counts. |
| Google Classroom gradebook ([help](https://support.google.com/edu/classroom/answer/9199710?hl=en)), Canvas accessibility guidance | Colour shows a status (for example, missing in red). Accessibility reviews warn against using colour alone. | Status chips (Active, Inactive, Archived, Withdrawn, Present, Absent, Late) use colour, a dot and the word together. |

Not adopted yet: an "Excused" status (the database allows only Present, Absent and Late) and pass/fail highlighting for marks (needs the official pass mark confirmed).
