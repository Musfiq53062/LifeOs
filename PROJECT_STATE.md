# Release state

## 27 December 2026

LifeOS is a native ES module web application served from the existing Vercel project. The client and browser connection policy target the replacement Supabase workspace. The previous project was preserved. Production uses the live domain for email confirmations and password recovery.

The new project has 23 public application tables with row-level security and two views. Registration creates an access request. Only a verified match for the configured owner can activate admin access and claim the private onboarding records. Other verified users require approval. Workspace writes are revision checked. Bulk edits and restores use an atomic database operation.

The database rollback tests exercised the 18 supported record types, account isolation, approval, revocation, administrator visibility and one-time starter import. Live public API checks denied anonymous access to the directory, workspace, file history and requests. The browser suite uses a simulated transport to verify the interface independently from live user accounts. See BUGS.md for the remaining live checks.

The repository stores application code and synthetic tests. Keep SQL, actual records, backups and administrative credentials in private infrastructure. Review docs/database.md before working on access control.

## 29 December 2026 — Administrator-only mode

Public access is now a static read-only product overview with no workspace requests. The private project has administrator-only restrictive policies on all 23 application tables, and the persistence and owner-import routines enforce the verified administrator gate. A rollback-only database regression test passed for administrator read/write and non-admin workspace read, write, batch and import denial. Actual general-user account data is preserved. No SQL or account data is committed. The frontend release is tested separately; public signup configuration still needs confirmation in the dashboard.
