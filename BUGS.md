# Open issues

- High · Register from a fresh browser. The email redirect and delivery configuration remain unverified. A confirmation link may redirect to the default site URL. Verify the Auth allowlist and implement password recovery before wider use.
- High · Post comparable ledger entries in concurrent sessions. Database uniqueness now covers matching active transactions and subscription months. Verify concurrent browser submissions.
- Medium · Opening a document loads its complete revision history. Consider per-version download and private object storage for larger files.
- Medium · Change a linked record in another tab and reopen an old view. Reload to see fresh data. Cloud revisions reject stale writes. Local mode has no conflict protection.
- Medium · Push to main. The initial Vercel Git build failed with git_info_fail. Use direct deployment until repository integration is verified.
