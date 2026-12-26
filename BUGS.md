# Verification and remaining limits

## Live acceptance checks

- In a new browser, verify a real inbox, approve a member and open the workspace. Check sign-out, password recovery and refresh after token expiry. Automated browser tests use simulated identities. Configure a production SMTP provider in Supabase before inviting people outside the project team if the default sender is active.
- Submit the same transaction in two authenticated sessions. Active entries and monthly subscriptions have database uniqueness checks. The automated suite covers equivalent decimal values. Live concurrent posting and multi-device file upload still require verified user sessions.
- Verify deployment after future Git pushes. A direct Vercel release is available when the Git integration fails.

## Product limits

- Calendar files are snapshots. Browser alerts require an open workspace and supported notification permissions.
- File versions are private and limited to 5 MiB. Download PDF and Office files for native viewing. A restore supports 24 MiB and 1,000 changes per request. Never rely on an untested export as your only backup.
- On-device model capabilities depend on the browser. Local summaries are available without a model. External provider integrations and background jobs are disabled.
