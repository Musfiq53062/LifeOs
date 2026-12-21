# Coverage

| Area | Implemented | Evidence and remaining work |
|---|---|---|
| Overview and settings | Widgets, global search, quick creation, themes, JSON download | Live desktop dashboard inspected. Verify mobile and export contents |
| Tasks and projects | List, board, focus, dependencies, recurrence, project links and progress | Browser task save, complete and reload. Node tests. Bulk actions remain |
| Calendar | Day, week, month and agenda, overlap checks | Node date and overlap tests. No external sync |
| Academics | Courses, assessments, configurable point maxima and weighted CGPA | Arithmetic tests. Scholarship rules pending |
| Research | Paper metadata, single-entry BibTeX, datasets and experiments | Round-trip test. Manual DOI verification |
| Career | Application status, interviews, follow-ups and profile items | Interview draft test. No CV generation |
| Finance | Accounts, transfers, budgets, goals, reports, manual recurring entries | Arithmetic and duplicate tests. No server-side audit enforcement |
| Notes and documents | Markdown subset, autosave, links, versions, text and image preview | Local note reload verified. Per-version lazy loading and direct document navigation tested. Office and PDF require download. Cloud upload flow unverified |
| Analytics and notifications | Record-based totals and in-app deadlines | Navigation smoke test. No push or scheduled delivery |
| Cloud | Auth client, password recovery UI, database migration, ownership policies and revisions | SQL isolation passed. Recovery parsing and API contract tests added. Live email, registration, session refresh and recovery remain unverified |
| Assistant | Keyword selection, optional on-device inference, source review and task drafts | Retrieval test only. No vector search, external providers or verified generation |

