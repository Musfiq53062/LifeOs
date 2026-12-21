# LifeOs

[Open LifeOS](https://lifeos-musfiq53062.vercel.app) · [Design notes](docs/design.md) · [Feature coverage](FEATURE_REGISTRY.md) · [Known issues](BUGS.md)

LifeOS is a personal workspace in early testing. After approval, press N to capture a task or Ctrl/Cmd + K to find records and commands. Settings controls the workspace name, appearance, calendar time zone, currency and dashboard widgets. Defaults are Asia/Dhaka and BDT.

## Storage and privacy

Use **Forgot password?** on the sign-in screen to request a reset link. Follow the link and set a new password, then sign in again. Recovery does not grant workspace access; admin approval still applies.

Select Request access, confirm your email and sign in. The designated owner gets admin rights after verification. Everyone else waits for approval. Administrators open Users in the sidebar to approve verified requests, deny them or revoke existing access. Revocation blocks future database requests without deleting records. The open page rechecks on visibility changes and once per minute. Older browser-only data remains in IndexedDB and is no longer shown or uploaded.

Settings exports an unencrypted JSON snapshot including file versions. Keep it private. There is no restore screen yet. Removing an item is permanent. Unlink references before removing their targets. Transactions can be voided in the UI. Documents allow 1 MiB per version. Open a document to see its version metadata, then expand one version to load its file and download it. Avoid sensitive materials during early testing.

Ask LifeOS ranks records locally and lets you choose up to six for an on-device browser model. Without an installed compatible model it displays the selected sources. Check any generated suggestion before saving a draft.

## Development and deployment

Use Node 24 for checks. Serve the public directory over localhost. No package installation is required.

```sh
node --test tests/*.mjs
python3 -m http.server 8080 --directory public
```

For a fresh isolated Supabase environment apply database/001_workspace.sql followed by database/002_access.sql and database/003_domains.sql, set the single private.owner_email row from the trusted SQL console before registration, replace the project origin and publishable key in public/store.js and update connect-src in vercel.json. Use only the publishable key. Configure Supabase Auth site and allowed redirect URLs for the frontend and check confirmation delivery. Run tests/isolation.sql as an administrator in a test environment in one transaction. It rolls back its own fixtures.

See the [database map](docs/database.md) for tables, API contracts, upgrade restrictions and SQL tests.

Deploy the repository root to Vercel as a static project with public as output. The current release used a direct source upload. Validate /, sign-in, a saved task after reload, document access and sign-out before promoting future releases. Use only release versions compatible with the installed database schema. Pre-003 clients cannot use the new schema.

