# Release state

17 December 2026 · Early release on https://lifeos-musfiq53062.vercel.app from the existing Musfiq53062/LifeOs repository. Vercel reported READY for the direct upload. Supabase project ibawjrogfthcicarfoau has the workspace migration. The security advisor returned no lints.

Twelve Node tests passed. A rolled-back SQL test verified owner writes, foreign read/update/delete isolation and denied anonymous reads. Chrome opened all thirteen sections and retained a completed local task and autosaved local note after refresh. Test data was confined to the testing browser profile.

Next verify email delivery and sign-in with an authorized test inbox, check cross-device cloud persistence and document access, add account recovery and complete mobile and accessibility review. See FEATURE_REGISTRY.md for outstanding scope.

## Access control update

The approval gate supersedes the local entry flow. Supabase now tracks registrations in public.access_requests. Only a verified matching private.owner_email can become admin. The owner must register in the app. No credentials are seeded. The live project has one configured owner address and no registered accounts at rollout. Rolled-back SQL checks passed for admin activation, pending denial, self-approval prevention, approval, revocation and user isolation. Real inbox delivery and signed-in browser checks remain outstanding.

## 20 December 2026 · Relational workspace

Applied 003 to the empty legacy workspace. The new schema has 23 public tables plus the workspace_feed and administrator-only users views. A search and status filter are available under Users. The UI displays a fixed password mask. Sixteen Node tests passed. Transactional SQL checks passed for approval, isolation, all 18 domain types, links, versions and administrator visibility. End-to-end browser authentication and file upload remain unverified.

## 22 December 2026 · Supabase-only privacy

The live database retains its existing schema and records. Source control excludes database SQL and local persistence modules. Legacy browser data is not automatically deleted or imported. Database migration history is maintained privately in Supabase.
