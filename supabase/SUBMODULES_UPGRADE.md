# Submodules, Literacy and activity log

Status: tested against an in-memory database only. **Not applied to the live project.**

## What changes

| Submodule | Programs | Roles |
|---|---|---|
| School Education | Cram School, Literacy | administrator, teacher |
| Vocational Training | the vocational courses; new ones are added from a form | administrator, teacher |
| Activities | work outside the main programs | administrator, person in charge (`pic`) |

- Access to one submodule gives nothing in another. The database checks it on every read and write.
- `staff` belongs to no submodule: the person sees only their own attendance.
- Nobody can grant a role to themselves, and each submodule keeps at least one administrator.
- Student profiles are shared by School and Vocational. Administrators of either see all profiles. Teachers see students at their location who attend a submodule they teach in, or who are not enrolled anywhere yet. Activities users see no students.
- Staff attendance is still module-wide: an administrator of any submodule records it.
- An activity stores counts, hours, place and partner involvement. It has no field for participants' names. Every version is kept in `education_activity_history`.
- Year totals cover the Activities submodule only. Beneficiaries = students + parents and officials + community members. These are attendances, not unique people.

## What happens to existing data

Classes, enrollments, students, attendance and marks are not changed. Each existing administrator becomes administrator of all three submodules, and each existing teacher becomes a teacher in School and Vocational. Nobody loses or gains access to existing records. Reduce access afterwards in Administration.

## Deployment order

1. Back up the project.
2. Deploy the web files. With the old database they behave as before, without submodules.
3. Apply `migrations/20261222120000_education_submodules.sql` once. It is one transaction and stops without changes if the live dispatcher differs from the reviewed one.
4. Deploy the `portal-bridge` function, which allows the four new operations. Until then, saving a course or an activity is refused.
5. In Administration, give the Person in charge role, then assign programs under Activities > Programs & people.

To go back after step 3, write a forward repair; do not drop the tables once activities exist.

## Not included yet

Photos and program descriptions, class sessions and hours in the annual report, distributions, skill milestones, and locations other than Ndeja, Kura and Metuchira (an activity's place is free text).

## Tests

```sh
node supabase/tests/submodules.cjs      # rules, through the Portal dispatcher
node supabase/tests/submodules-ui.cjs   # real screens on the real migrations; needs CHROMIUM_PATH
```
