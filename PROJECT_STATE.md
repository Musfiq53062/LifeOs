# Release state

## 31 December 2026 · Workspace review

The [product review](docs/REVIEW.md) covers the week planner, multiword search, account and inventory views, evidence-aware analytics, linked calendar appointments, draft protection and export consistency checks. This update retains administrator-only access and existing Supabase storage. The browser checks use synthetic identities and simulated transport. Live recovery delivery and private cross-device checks remain open in [BUGS.md](BUGS.md).

## Earlier releases

## 27 December 2026

LifeOS is a native ES module web application served from the existing Vercel project. The client and browser connection policy target the replacement Supabase workspace. The previous project was preserved. Production uses the live domain for email confirmations and password recovery.

The new project has 23 public application tables with row-level security and two views. Registration creates an access request. Only a verified match for the configured owner can activate admin access and claim the private onboarding records. Other verified users require approval. Workspace writes are revision checked. Bulk edits and restores use an atomic database operation.

The database rollback tests exercised the 18 supported record types, account isolation, approval, revocation, administrator visibility and one-time starter import. Live public API checks denied anonymous access to the directory, workspace, file history and requests. The browser suite uses a simulated transport to verify the interface independently from live user accounts. See BUGS.md for the remaining live checks.

The repository stores application code and synthetic tests. Keep SQL, actual records, backups and administrative credentials in private infrastructure. Review docs/database.md before working on access control.

## 29 December 2026 — Administrator-only mode

Public access is now a static read-only product overview with no workspace requests. The private project has administrator-only restrictive policies on all 23 application tables, and the persistence and owner-import routines enforce the verified administrator gate. A rollback-only database regression test passed for administrator read/write and non-admin workspace read, write, batch and import denial. Actual general-user account data is preserved. No SQL or account data is committed. The frontend release was tested and deployed separately.

## 29 December 2026 — Phase 0

Public sign-ups are disabled in the active Supabase authentication configuration; existing administrator verified access remains available. The existing private onboarding pack was checked in the live import preview with zero new records; the original records were preserved. Source changes add fail-closed access denial, strict record/import/file validation and browser-local authenticated encrypted backups. Export/restore verification uses synthetic records; live personal backup creation requires the administrator to choose a passphrase.

## Phase 1 — Research Mission Control

Research now provides ten views: dashboard, paper manager, dataset registry, literature review, research planner, experiment tracker, result artifacts, manuscript drafts, evidence registry and analytics. Portfolio metrics count distinct, valid evidence-backed records and separate acceptance from publication. New research records reuse the administrator-only Note and relationship tables and the existing revision-controlled save and backup paths. No personal inventory is included in source. The public overview remains static and cannot access these records.

## Phases 2–6 — staged upgrade scope

Personal Execution Engine, Academic & Career OS, private Knowledge Vault/grounded assistant, read-only Integration Control Center and public synthetic research workflow tour are implemented using the established private data model. Background delivery is supported by reviewed calendar alarm export to a compatible calendar application; native closed-app LifeOS push/email and automatic connector sync remain activation/infrastructure work. No external write or model-provider credential is configured. Runtime and API data are not cached in the public offline shell. Production promotion remains a separate owner decision.
