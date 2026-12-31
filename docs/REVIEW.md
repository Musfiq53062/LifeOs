# LifeOS product review

31 December 2026 · [Open LifeOS](https://lifeos-musfiq53062.vercel.app) · [Verification checklist](../BUGS.md)

## Where to start

A visitor sees a read-only tour with fictional examples. Choose **Admin sign in** to open the personal workspace. Use the verified administrator email and a password known only to the owner. The recovery link in the sign-in form is the way to reset a forgotten password. Public registration is disabled.

After sign-in, open **Settings** to check the account email, role and sync state. **Users** lists account status without revealing passwords. Open **Analytics → Workspace records** to see the current record totals by area, including preferences and related records. An empty filtered view and an empty workspace have different meanings. Clear the filter, verify the account and check the sync indicator before importing anything.

## What changed and why

| Priority | Finding | Change in this release | How to check |
| --- | --- | --- | --- |
| 1 | A long export can span several revisions of the workspace. | Export checks for revision changes after collecting document histories. A mismatch stops the download and prompts a retry. | Try the simulated mid-export change in the browser suite. |
| 1 | Refreshes and editor dismissal could make pending changes hard to see. | Shared forms confirm discard and guard against repeat submissions. Sync warnings persist through navigation. A requested refresh waits for a safe opportunity. | Start a task, edit it, press Escape and decline the discard prompt. |
| 1 | Completed recurring tasks disappeared from the progress calculation when the next date advanced. | The overview and weekly review count completed occurrences by due date. Bulk and single updates skip previously completed dates. | Complete a repeating task, reload and inspect both days. |
| 2 | Choosing the next task required comparing several pages. | The seven-day overview flags conflicts, blockers, overdue work and active projects without open tasks. Suggested actions open a record or an unsaved draft. | Choose a date, then use **N** or **Add task**. Check the due date before saving. |
| 2 | Record totals mixed ordinary notes with research evidence and execution history. | Analytics groups linked records by area. A document counts once even if it has several versions. | Follow **Settings → See breakdown**. Compare the total with the sum of the area counts. |
| 2 | Search omitted results past the first 40 and could open the wrong finance view. | The command menu searches all loaded entries, supports several words and opens matching ledger entries in context. | Press **Ctrl/Cmd + K**, enter a category and transaction kind, then choose with arrow keys and Enter. |
| 2 | Research lists became harder to navigate as records grew. | Paper, dataset and experiment views keep separate search filters. Academic and career lists share the same controls. Dataset entry checks for a repeated title, source and version. | Search a title and author or DOI together, filter by status where available and clear the filters. |
| 2 | A linked calendar event or task could duplicate an application reminder. | Same-day linked items suppress duplicate placeholders. Recurring calendar exports count occurrences through the final local date. | Link an interview, compare Calendar with Notifications and inspect the exported calendar. |

## How the workspace fits together

| Area | What to use it for | What the numbers mean |
| --- | --- | --- |
| Overview and Focus | Choose the next action, check capacity, capture work and review the week. | Daily progress uses tasks due that day. The queue can also include older unfinished work. Focus records actual transitions separately. |
| Tasks, Projects and Calendar | Link tasks and dependencies to projects, schedule events and export a calendar. | An unfinished repeating task advances when completed. The calendar file is a snapshot. |
| Research | Manage papers, datasets, literature, plans, experiments, results, manuscripts and evidence. | Acceptance and publication are separate. Working entries stay outside confirmed totals. An owner confirmation identifies the source of a claim. |
| Academics and Career | Review grades, degree plans, application stages, interviews and CV sources. | A single unambiguous confirmed transcript can appear on Overview. Otherwise the course average uses compatible graded credits. |
| Finance | Enter transactions, transfers, budgets, subscriptions and goals. | Monthly net excludes transfers and voids. Choose the appropriate currency. |
| Notes, Documents and Ask LifeOS | Link sources, preview supported formats, compare file versions and summarize selected records. | Check the underlying sources before acting on a generated draft. Browser model availability varies. |
| Notifications and Integrations | Review reminders, import dated snapshots and export calendar alarms. | In-app alerts need an open workspace. Imported snapshots do not update themselves. |
| Settings and Users | Check administrator identity, organize widgets, manage backup files and review account status. | Supabase is the sole persistent workspace database. The public tour never reads private records. |

## Verification and remaining work

- Run `node --test tests/*.mjs` for calculations, record validation, access checks and regression coverage. Run `python tests/browser.py` with Chromium for the simulated end-to-end workflows. The browser suite checks 15 sections at desktop, phone and narrow phone widths.
- Verify the production site and public access controls after each release. The browser suite uses synthetic identities. A passing simulation cannot establish the current contents of the administrator's workspace.
- For the next private acceptance test, check recovery email delivery and session renewal. Exercise concurrent updates, transaction conflicts and a restore drill with isolated test records. Keep personal backups, passphrases, SQL and service credentials out of source control.
- Use a unique backup passphrase and store it separately. Exports validate restore compatibility and check for intervening changes. They do not lock the database across devices. Restore adds missing records and preserves existing records.
- A background delivery service or a two-way connector would require a separate decision about credentials, schedules and data access. Current integrations remain read-only.
