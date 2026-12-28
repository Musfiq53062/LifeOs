# Backend privacy policy

Supabase is the sole persistent database for LifeOS. The GitHub repository contains application code, not database definitions, dumps, credentials, or real user records. Maintain schema and database tests in a private Supabase environment.

Require the verified, approved administrator for workspace access. The public visitor page is static and unauthenticated. Restrictive administrator-only row policies and server-side write/import guards enforce access even when a visitor calls the Data API directly. Existing user records are preserved; no public profile or records are served by the database. Row-level security isolates each account's records, including documents and their versions. The administrator-only account directory contains no passwords, hashes, or authentication tokens. Credentials are managed by Supabase Auth.

Only publishable client credentials may appear in browser code. Never commit privileged keys, actual account details, exports, or backup files. Keep attachment storage private. Verify anonymous denial, unapproved access denial, cross-user isolation, and revocation before releasing backend changes.

## Research Mission Control

Phase 1 extends the existing private record contract rather than creating a second data store. Paper, Dataset and Experiment retain their typed tables. Research-specific metadata and evidence use a versioned, validated envelope in existing Note records, with the normal private link table for references to projects, papers, datasets, experiments and document versions. Consequently encrypted backup/restore, revisions, cross-device sync, and the existing restrictive administrator-only database policies remain applicable. The client never treats ordinary paper status or a dataset URL alone as verified evidence; conflicting, stale or malformed verification evidence is excluded from portfolio counts. The database's generic Note text is not itself a typed research schema; the client validates the versioned envelope and excludes invalid metadata from analytics. No new public data endpoint is introduced.

## Further private structured notes

Execution, academic/career and integrations add separately versioned, strictly validated metadata envelopes in the existing owner-only Note records. Each reserved folder or tag invokes its validator; malformed or conflicting envelopes are rejected on normal writes and backup imports. Mixed create/update workflows use the existing atomic revision-controlled batch RPC. Application data, source snapshots, evidence, and owner-confirmed details belong in Supabase only; the repository contains no actual records. No persistent third-party credentials, automatic application submissions, calendar changes, publication or telemetry are enabled.
