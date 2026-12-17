# LifeOS · design and delivery brief

The only initial branch was main at 4d625e4. Its sole commit added the title in README.md. There was no runnable stack, CI, dependency manifest or test suite.

## Direction board
Midnight paper, sea-green ink, small orbital mark, hairline rules and a quiet editorial rhythm. A narrow rail leads into a wide reading surface. Use a thin progress dial, a dated agenda and a daily checklist in place of a wall of counts. Avoid ambient glows and oversized headings.

## Public reference audit
Public page and help excerpts inform this benchmark. The second column records evidence. The third is our proposed treatment, including responsive behavior, not a claim about private product screens.

| Reference | Observed | LifeOS adaptation |
|---|---|---|
| [Linear](https://linear.app/) | Project overview, activity and issue contexts | Compact type, charcoal layers and persistent navigation. Fold the rail on phones. |
| [Raycast](https://www.raycast.com/) | Keyboard-first issue search and actions | Single command dialog with grouped results and visible shortcut. Short transitions. |
| [Notion](https://www.notion.com/help/views-filters-and-sorts) | Multiple filtered views | Share records across calendar, table and board. Stack columns on mobile. |
| [Vercel](https://vercel.com/design) | Type-led design presentation with precise measurements | Use a spacing grid and one-pixel rules between rows instead of cards per item. |
| [Stripe](https://docs.stripe.com/dashboard/basics) | Transaction search and pinned navigation | Tabular amounts, labeled charts, explicit transfer forms and traceable reports. |
| [Superhuman](https://help.superhuman.com/hc/en-us) | Search leads the help interface | Surface search in the shell. Give immediate save feedback and keep motion optional. |

## Tokens and component contract
System sans 12/14/16/20/30px, tabular figures. Spacing 4/8/12/16/24/32, radius 8/14. Canvas #101316, rail #14181c, panel #191e23, text #f0f4f6, secondary #a7b1ba, accent #75debf. Light canvas #f5f7f8 with white panels and #086851 actions. Focus 2px accent. Elevate dialogs only. 140ms hover with reduced motion override. Buttons, labeled fields, native modal with Escape, list rows, inline errors and explicit empty actions are shared.

## Screen plans
Overview greets above a two-column task queue and schedule. Tasks switch between a triage list and status lanes. Calendar aligns date cells above agenda details. Research pairs a searchable title list with a metadata editor. Finance starts with monthly totals then account movements. Notes open into a readable editor with links. Settings groups identity, appearance and data controls. At phone widths use a single column and a dismissible rail.

## Architecture and acceptance
Serve native browser modules from public with no client build dependency. Keep a replaceable persistence layer for local use and authenticated Postgres with ownership policies. Use one record per item, stable IDs and explicit links. Ship shell, capture and retrieval first, then domain calculations, attachments and opt-in intelligence. Each flow must survive refresh, respect ownership and show truthful empty and failure states. Verify arithmetic and date boundaries independently. Review both themes at desktop and phone widths before release.
