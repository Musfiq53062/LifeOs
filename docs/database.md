# Backend privacy policy

Supabase is the sole persistent database for LifeOS. The GitHub repository contains application code, not database definitions, dumps, credentials, or real user records. Maintain schema and database tests in a private Supabase environment.

Require the verified, approved administrator for workspace access. The public visitor page is static and unauthenticated. Restrictive administrator-only row policies and server-side write/import guards enforce access even when a visitor calls the Data API directly. Existing user records are preserved; no public profile or records are served by the database. Row-level security isolates each account's records, including documents and their versions. The administrator-only account directory contains no passwords, hashes, or authentication tokens. Credentials are managed by Supabase Auth.

Only publishable client credentials may appear in browser code. Never commit privileged keys, actual account details, exports, or backup files. Keep attachment storage private. Verify anonymous denial, unapproved access denial, cross-user isolation, and revocation before releasing backend changes.
