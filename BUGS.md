# Open issues

- High · Register from a fresh browser. The email redirect and delivery configuration remain unverified. A confirmation link may redirect to the default site URL. Password recovery is implemented in the client; verify the Auth allowlist, email delivery and the full reset flow in an isolated test inbox before wider use.
- High · Post comparable ledger entries in concurrent sessions. Database uniqueness now covers matching active transactions and subscription months. Verify concurrent browser submissions.
- Medium · Document history now fetches metadata first, then individual versions. Signed-in browser verification and private object storage for larger files remain outstanding.
- Medium · Change a linked record in another tab and reopen an old view. Reload to see fresh data. Cloud revisions reject stale writes. Local mode has no conflict protection.
- Medium · Push to main. The initial Vercel Git build failed with git_info_fail. Use direct deployment until repository integration is verified.

