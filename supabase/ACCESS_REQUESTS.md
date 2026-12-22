# Portal access requests

Status: tested against an in-memory database only. **Not applied to the live project.**

## The flow

1. The Portal System Owner adds a person to Education under **Module permissions** in the TCMS Portal.
2. The Portal calls the `portal-assignment` function. Education records an **access request** for that person, with the name the Portal sent. No email is stored.
3. A pending request gives no access. When the person opens Education they see "Your access request has been received".
4. An Education administrator opens **Administration > Access requests from the Portal**, chooses **Review**, and either:
   - **Approves** it with a role and, for every role except staff, a submodule. This goes through `education_assign_role`, so the usual rules apply: only an administrator of that submodule can grant its roles, and nobody can grant their own access.
   - **Rejects** it, with an optional note. The person gets no rights and sees that the request was not approved.
5. Nobody decides their own request. Every decision records who made it and when, and the role change is also in the role history.

If the Portal sends a rejected person again, the request becomes pending again. If it sends someone who already has a role, nothing changes.

Before this change the Portal only created an empty identity. Administrators could not see who was waiting, and had to paste an internal ID into the role form.

## What changes

| Piece | Change |
|---|---|
| `education_private.access_requests` | New table, closed to browsers. One row per person sent by the Portal. |
| `education_register_portal_request` | New. Only the service role (the `portal-assignment` function) can call it. Not available through the dispatcher. |
| `education_list_access_requests`, `education_decide_access_request` | New administrator operations, added to the dispatcher and to `portal-bridge`. |
| `education_get_access` | Also returns `request_status` (`pending`, `approved`, `rejected` or null). |
| `portal-assignment` | Registers a request instead of only creating an identity. |
| Web files | Requests table and a Review form in Administration; messages for pending and rejected people. Translated to PT and 中文. |

Portal accounts that already reached Education and have no role become pending requests without a name, so administrators can see and decide them.

## Deployment order

1. Back up the project.
2. Deploy the web files. With the old database the requests table stays hidden and everything else works as before.
3. Apply `migrations/20261222140000_education_access_requests.sql` once. It is one transaction and stops without changes if the live dispatcher differs from the reviewed one.
4. Deploy `portal-bridge` (two new operation names), then `portal-assignment`.

To go back after step 3, write a forward repair. Existing roles are never changed by this migration.

## Tests

```sh
node supabase/tests/access-requests.cjs   # rules, through the Portal dispatcher
node supabase/tests/submodules-ui.cjs     # includes approve and reject on the real screens; needs CHROMIUM_PATH
```
