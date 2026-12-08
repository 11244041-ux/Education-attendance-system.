# Education / Portal integration — 9 December 2026

## Implemented transport

The Portal opens the owner's original GitHub Pages application inside a frame. The native forms, CSS, workspace and business functions remain in use. A four-request queue forwards named operations to the Portal parent. Exact origins, source window and request IDs are checked. No Portal bearer or refresh token is supplied to the Education frame.

The Portal calls Education's `portal-bridge` Edge Function with its session. That function verifies the user against Portal Auth and calls `core_education_session_context`, checking the live session, expiry and Portal account/password-change gates. A service-only dispatcher resolves the verified Portal subject to an Education identity and invokes an explicit list of native operations. Roles are still stored and enforced by Education.

This is the broker transport already used by the Portal's module architecture. The earlier OAuth/PKCE files remain an inactive proposal, not the deployed login flow. No OAuth client or additional password login is needed for the broker.

## Applied database changes

- Portal: `education_session_eligibility`.
- Education: `education_portal_identity_bridge`, explicitly approved by Fernando.
- Education: `education_portal_actor_guard`, explicitly approved by Fernando.
- Edge Function `portal-bridge`, version 1. Platform legacy JWT verification is disabled because the function validates the separate Portal issuer itself; unauthenticated and invalid-token requests returned 401.

Existing local identity values are retained; five foreign keys now reference the private Education identity table. Legacy column names are retained for native RPC compatibility. Portal associations are explicit and audited; there is no email matching and no automatic role grant. Once mapped, old local sessions cannot access the mapped identity's operations. Unmapped local accounts remain compatible until their owner transitions them.

Fernando confirmed the existing module administrator's account to create/link in the Portal. Creation, mandatory password change and this association are pending user interaction; no association was silently made. Identity details remain in the private database and internal handover.

## Preservation evidence

All 19 public Education tables had matching row counts and content fingerprints before and after the identity migration. Existing administrator, teacher, employee, student, catalog and audit records were retained. The separate `tcm_train` schema and older practice tables were not modified.

## Tests completed

- 28 isolated PostgreSQL integration checks: identity preservation, registration without roles, grant/revoke, role isolation, private dispatcher, linked-local-session rejection.
- 10 isolated Portal session checks.
- 102 existing catalog/enrollment/assessment checks.
- 7 gateway handler tests; 15 earlier OAuth/consent preparation tests remain separate from the active broker.
- 124 original application browser checks; 18 optional transport-adapter checks.
- 17 Portal/frame integration checks with intercepted fictional sessions.
- Hosted transaction test passed for no-role denial, self-escalation denial, administrator grant/revoke, staff scope and private dispatcher. Transaction rolled back completely.
- Real Edge Function rejected anonymous and invalid-token requests (401).

## Still required for acceptance

1. Create the confirmed administrator's Portal account through internal HR, with mandatory initial password change. The user sets/submits the temporary credential.
2. After verifying the new Portal UUID, explicitly associate it with the existing Education administrator identity. Do not create duplicate employee or administrator records.
3. Test that account's login/password change and original Education UI online. Test a common account without roles, then a module-admin grant and revoke through the original form.
4. Check logout, suspension, parallel tabs and re-entry using real sessions. Current hosted tests are not substitutes for those human login tests.

No production test records or automatic System Owner/teacher grants were left by database tests. Disable the Portal entry if a deployment fails; do not drop identity tables or revert business data.
