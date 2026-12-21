# Education integration preparation — 9 December 2026

**Current implementation and evidence:** see [DEPLOYMENT-2026-12-09.md](DEPLOYMENT-2026-12-09.md). The sections below describe the earlier, inactive OAuth proposal. The active integration uses the Portal broker and preserves the owner's original application; do not follow this older cutover plan as current deployment instructions.

Status: draft code tested locally; NOT deployed or activated. The original application remains the application to use. No hosted records, roles, credentials or configuration were changed.

## Verified baseline

- Repository: `11244041-ux/Education-attendance-system.` (the final period is intentional).
- Commit: `7cf2b872ae58a12d7f9dabbc817d2ddff41b439d`.
- Published `index.html`, `app.js`, `catalog.js`, `workspace.js`, `styles.css` returned HTTP 200 and matched this commit's text, normalizing Windows line endings only.
- Supabase project `stzxapveaocuzbidpfng` reports `INACTIVE`. Hosted migrations, identities, row counts and permissions have NOT been inspected in this run.

## Prepared code

- `portal-auth.mjs`: public-client Authorization Code + PKCE S256 login transaction; exact callback; five-minute transaction; one-time state; code removal from address bar; access token held only in memory; Education gateway requests; stale-response rejection and clear-on-denial.
- `config.example.mjs`: disabled by default, no fabricated client registration or endpoint.
- `../app.js`: optional `educationPortal.setGateway({request,clear})` transport adapter. It reuses all original rendering, forms, role views and business calls. No HTML, CSS, catalog or workspace redesign. Existing same-page `setSession` behavior remains for compatibility until reviewed cutover.
- The adapter is not automatically loaded or enabled by a webpage. The browser request prefix is only input checking, NOT server authorization.
- No refresh tokens are stored. This draft requires a new Portal authorization redirect after expiry or reload. Silent renewal, consent UX and complete global logout are still to implement/test.

## Portal side

Companion draft: `portal-education-integration/js/education-authorization.mjs`. It validates the authenticated Portal account, initial-password/account gate through `can_enter`, the registered Education client, exact callback, approved scopes and account consistency before consent. It grants no Education roles. A controller is prepared, but the authorization page and login return routing are still unwired.

## Required server implementation before activation

1. Education owner reactivates the existing project. Inspect actual migrations, functions, grants, row security and identity relationships. Take a recoverable backup and record business row counts/IDs. Do not rerun migrations 001–004 blindly.
2. Add a local identity table keyed by a local UUID and UNIQUE(verified issuer, Portal subject UUID). Explicitly map legacy Auth users to verified Portal identities; never match email automatically. Retain old columns and historical actor references. Preserve employee, student, class, attendance, assessment and mark IDs.
3. Update Education authorization helpers, audit actors and role-assignment calls to that identity. Keep administrator/teacher/staff assignments inside Education. Administrator alone must not silently gain teacher operations. Preserve location/class restrictions and optimistic mark revisions.
4. Implement an Education-owned gateway. Verify token signature with pinned Portal issuer/JWKS, permitted algorithm, expiry/not-before, actual audience, registered client ID and session ID. Consult a Portal server eligibility endpoint on every protected request (fail closed). Resolve local identity and dispatch an explicit RPC allowlist in an actor-bound transaction. Never accept caller-provided actor IDs as authority. No generic service-role RPC proxy.
5. Portal eligibility must verify live session existence/validity, account status, forced password change and OAuth grant state. Decide and implement current-session versus all-session logout. `getUser` or JWT signature alone does not prove immediate revocation.
6. Restrict OAuth-client tokens from unrelated Portal tables/RPCs/Storage. Ensure direct Education API/RPC/Storage access cannot bypass the gateway; revoke old routes only during reviewed cutover after tests. Keep server secrets exclusively server-side.
7. Preserve native RPC response shapes where practical. Existing `p_target_auth_user_id` fields must not be mistaken for Portal IDs: change the UI label/argument contract or explicitly translate to the new identity. This is an unresolved compatibility change, not implemented by the browser adapter.

## Deployment sequence

1. Agree client registration and observed token claims. Proposed exact production callback: `https://11244041-ux.github.io/Education-attendance-system./portal-callback.html` (page NOT created yet).
2. Create the Portal authorization page with explicit consent, login/mandatory-password return handling and EN/PT/Traditional Chinese text. Verify Site URL resolution before changing Auth settings.
3. Implement/test identity migration, eligibility and gateway against a test database owned by Education. Use the CLI to create the migration file, not an ad-hoc production script.
4. Add callback/bootstrap to the original Education application, exchange code in that page and attach the in-memory gateway without a full navigation losing its token. The current legacy callback-cleanup function must run after the new callback is consumed or skip the new flow.
5. Make Portal card availability depend on Education's verified access response. Do not reuse the transport grant table or assume System Owner equals Education administrator. Bootstrap any first administrator through an explicit, audited mapping approved by the module owner.
6. Test grant/revoke, no-role deny, all roles, location/class restrictions, direct API bypass, expiration, logout, account switch, refresh/reload and data preservation. Only then enable configuration and publish both sides.

## Rollback

Preparation has no production effect. During eventual cutover, disable the Education card/feature first if validation fails. Retain new business records and identity/audit history; do not roll back data by dropping tables or reimporting stale backups. Restoring old authentication requires separate review, never an automatic bypass.

## Local checks

`node --test integration/portal-auth.test.mjs` — simulated OAuth/gateway behavior, not a hosted identity-provider test.

`node supabase/tests/browser.cjs` — original browser regression suite using fictional intercepted APIs.

`node integration/gateway-browser.test.cjs` — original role screens through the new adapter, with simulated responses and blocked external network.

Portal companion tests: `node --test tests/education-authorization.test.mjs`.

Windows browser tests need Playwright on NODE_PATH and CHROMIUM_PATH pointing to the test browser executable.

References: https://supabase.com/docs/guides/auth/oauth-server/getting-started and https://supabase.com/docs/guides/auth/oauth-server/token-security .

## Language and appearance from the Portal

Education reads two optional launch parameters, so it opens with the same choices as the Portal:

- `lang`: `en` (default), `pt` or `zh`
- `theme`: `light`, `dark` or `system` (default)

The Portal's launcher can add them to the frame address, for example `https://11244041-ux.github.io/Education-attendance-system./?lang=pt&theme=dark`. Without them, Education uses the user's last choice from its own EN / PT / 中文 and ☀ / ☾ / ◐ switches.
