# LifeOs

[Open LifeOS](https://lifeos-musfiq53062.vercel.app) · [Product review and guide](docs/REVIEW.md) · [Design notes](docs/design.md) · [Feature coverage](FEATURE_REGISTRY.md) · [Verification and limits](BUGS.md)

LifeOS brings daily planning, research, academic records, career documents and finances into a private web workspace. It works in desktop and mobile browsers.

## Public and private access

Visitors can browse a static, read-only product overview without creating an account. No personal workspace records, files, profile details, or financial information are loaded by the public view.

The administrator uses **Admin sign in** with the existing verified owner account. Public registration and member approvals are no longer offered by the application, and public account registration is disabled in Supabase Auth. Password recovery and one-time sign-in links remain available to the existing account. The app checks a verified, approved administrator role before querying the workspace.

The private Supabase project additionally enforces administrator-only row-level access and guards record writes and imports in the database. Existing non-admin accounts and their data are preserved but cannot read, create, edit, or delete private workspace records. These controls are not merely UI hiding.

## Working in LifeOS

Select a day on **Overview** to see the agenda and prepare a task for that day. **Settings** shows the signed-in account and links to **Analytics → Workspace records** for a live breakdown. Research, Academics and Career have filters that stay separate as you move between lists.

Use **N** to capture a task and **Ctrl/Cmd + K** to search records or commands. In Settings you can reorder widgets, choose a theme, configure reminders and change the workspace time zone or currency. A subscription requires review before each monthly posting. Voids retain the original entry.

Changes sync when the workspace becomes visible and once a minute. Edits in progress defer refresh. If another session changed a record, refresh and review the latest version before resubmitting.

Ask LifeOS uses selected records. Compatible browsers can generate on-device suggestions. Other browsers provide a local summary. Review all suggestions and drafts before saving.

## Privacy and backups

Supabase stores workspace records and file versions. No database files or live records belong in this repository. Only a public client identifier and project URL are used in the client. Session credentials are scoped to the project and tab. See [access controls](docs/database.md).

A document version can be up to 5 MiB. Download Office and PDF files to open them. Settings → **Export encrypted backup** creates a browser-local authenticated AES-256-GCM archive using a unique passphrase, PBKDF2-SHA-256, a fresh random salt and nonce. No key or passphrase is transmitted or stored. Keep the passphrase separately; LifeOS cannot recover it. Restore unlocks and validates the archive locally, previews missing records, and applies an additive batch without overwriting existing records. Legacy plaintext JSON imports remain supported with an explicit warning; plaintext export is disabled. Limits: 24 MiB plaintext (about 32 MiB encrypted), 1,000 records/changes including versions and links. Export reads records and file versions separately, so stop edits on other devices while making a backup. An actual recovery drill needs a test workspace; no automatic server backup or cross-device atomic snapshot is claimed. Permanent deletion cannot be undone in the interface.

## Development

Use Node 24 or newer. No production build step is needed.

```sh
node --test tests/*.mjs
python -m http.server 8080 --directory public
```

For isolated browser tests install Playwright for Python and its Chromium runtime. Run `python tests/browser.py` from the repository root. Optionally set `CHROMIUM` to an installed Chromium binary. Browser requests are intercepted and use synthetic test inputs. No real login or email is required.

Deploy the repository root to Vercel with `public` as output. Keep the browser project URL, publishable key, production redirect, Supabase Site URL and connect-src policy aligned. Use a private test project for schema work. Confirm the production domain, anonymous denial, email delivery and approved workspace before onboarding members.

## Personal focus and profile packs

The Focus page brings together upcoming deadlines, ready and blocked tasks, active project progress, unfinished research, career follow-ups, and academic assessments. It uses only the current approved workspace's records and does not contact external AI services.

For a reviewed private profile pack, use Settings → Import private profile. The pack is a small JSON file with format `lifeos-profile-1` and a records array (up to 200 records). Import shows a preview and skips exact IDs or conservative matches on title, DOI, dataset URL, or project repository; duplicate records are not overwritten. Links to matched records are remapped. Resolve ambiguous matches manually. Strict checks reject impossible dates, invalid event times, unknown fields, malformed file payloads and wrong-type references before writes. The importer replans against the current record set before confirming; server revision checks remain authoritative. The pack is not an account backup or a repository artifact; keep it private, verify every claim, and never include passwords, tokens, or private external links.

## Research Mission Control

The administrator's Research workspace distinguishes verified portfolio records from work in progress. Accepted papers are not labeled published unless publication evidence is separately supplied. Dataset metadata and provenance come from saved evidence, not hardcoded totals. Literature screening, research planning, experiment runs, results, manuscript checklists and evidence are privately stored using the existing Supabase record/link model. Existing papers, datasets and notes remain unchanged unless deliberately edited by the owner. Research metadata is versioned and validated; source files contain only application logic and synthetic examples. Connect a real experiment or upload its result artifact instead of inventing values. A manuscript export is a draft and requires a human review before submission.

## Personal execution, academic/career, knowledge and integrations

Focus now includes a private capture inbox, reviewed atomic conversion into tasks/events/research/career records, explained prioritization, day and week capacity, planned versus measured time, completion history, recurring reminder rules, and review notes. Existing task actions record new actual status-transition timestamps; historical recurring due dates are not treated as historical completion times. Optional calendar alarm exports use generic notification titles. Import the exported snapshot into your own compatible calendar to receive calendar notifications while LifeOS is closed; LifeOS itself does not yet operate a live server notification provider.

Academic & Career OS separates course-ledger estimates from owner- or source-confirmed CGPA records. Degree milestones, study plans, internship requirements, linked proof, and interview/follow-up records use private metadata; checked CV claims can be exported as editable single-column DOCX, TXT, LaTeX, or printed to PDF. Neither a saved role nor a CV draft indicates that an application was sent.

The private knowledge vault ranks and filters saved record metadata and notes, follows links, verifies SHA-256 file fingerprints, and compares selected UTF-8 text versions. The assistant defaults to selected, grounded excerpts and reviewable drafts; optional browser-local model access requires separate consent. No external model calls are enabled.

Integrations provide read-only, dated calendar and GitHub snapshots, safe ICS review, local event drafts, reviewed public-link handoffs and redacted local diagnostics. Snapshot age is shown; this is not continuous provider synchronization. The public tour uses fictional, read-only workflow examples. An opt-in service worker caches only a generic offline public document, never workspace records, files, tokens, or API responses.

### Connected daily planning maintenance update

Day and week budgets optionally include the latest dated read-only calendar snapshots for the current browser session, merging overlapping timed intervals with local events so time is not double-counted; all-day entries are excluded and snapshot age is visible. Research tasks and academic study plans can now be linked directly to execution time blocks without copying or completing their source record. Scheduled rules appear in Notifications, and an opted-in active tab reserves each due occurrence before attempting a generic browser alert; this is best-effort, not proof of delivery. The optional calendar alarm export previews and excludes acknowledged and quiet-hour occurrences instead of silently shifting them. Closed-app native LifeOS push and continuous external synchronization remain unconfigured.
