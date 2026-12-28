# Verification and remaining limits

## Live acceptance checks

- In a new browser, verify a real inbox, sign in as the verified administrator and open the workspace. Check sign-out, password recovery and refresh after token expiry. Automated browser tests use simulated identities. Configure a production SMTP provider in Supabase before inviting people outside the project team if the default sender is active.
- Submit the same transaction in two authenticated sessions. Active entries and monthly subscriptions have database uniqueness checks. The automated suite covers equivalent decimal values. Live concurrent posting and multi-device file upload still require verified user sessions.
- Verify deployment after future Git pushes. A direct Vercel release is available when the Git integration fails.

## Product limits

- Calendar files are snapshots. Browser alerts require an open workspace and supported notification permissions.
- File versions are private and limited to 5 MiB. Download PDF and Office files for native viewing. Encrypted backups support 24 MiB plaintext and 1,000 changes per request; legacy plaintext restore warns before submission. No scheduled or atomic cross-device backup exists. Verify a recovery drill with synthetic records; keep the passphrase separate. File signature checks are not malware scanning.
- On-device model capabilities depend on the browser. Local summaries are available without a model. External provider integrations and background jobs are disabled.

## Phase 1 release acceptance gate

Record the date, deployed commit, environment, tester and pass/fail evidence for each check below. Use synthetic accounts and records; never commit tokens, passwords, personal records or backup contents.

- [ ] Unverified account cannot open the workspace.
- [ ] Verified non-owner cannot read or write workspace data, even if previously approved.
- [ ] Non-admin cannot read any private records or file versions.
- [ ] General users have no registration or editing controls; no account can approve other members through the client.
- [ ] Revoked member loses access even with an existing session.
- [ ] Password recovery and expired-session handling work on the production domain.
- [ ] Concurrent edits reject stale revisions without silently losing data.
- [ ] Concurrent equivalent transactions cannot create duplicate active entries.
- [ ] Backup and restore preserve existing records; invalid or oversized restores fail atomically.
- [ ] Node and simulated browser suites pass for the deployed commit.
- [ ] Production smoke checks pass after deployment.

Do not mark Phase 1 complete until all checks pass. Record failures with reproduction steps and a remediation issue. Run destructive checks only against an isolated test workspace.

## Phase 0 hardening

- Supabase public account registration disabled; email confirmation remains enabled, anonymous sign-ins disabled.
- Explicit HTTP 401/403 and rejected token renewal lock current private state, including dialogs and file previews; transient sync errors preserve the session for retry.
- Stricter field, date, time, reference and file-size/encoding validation is applied to import/restore and ordinary edits. Repeated profile import is additive and skips existing matches. Natural-key duplication across simultaneous remote sessions remains an integration test case.
- Encrypted export and authenticated additive restore now use a browser-local passphrase. Production owner backup requires a passphrase chosen by the owner; a recovery drill must use an isolated test workspace.
